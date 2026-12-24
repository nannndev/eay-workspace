//! Finds and starts the one eay-core that every EAY app on this computer shares. The app does not
//! bundle it, does not stop it on exit, and stops it only after the user agreed to that.
//! Everything here blocks; the commands in lib.rs keep it off the main thread.

use crate::core_install::shared_path;
use serde::Serialize;
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

type Version = (u32, u32, u32);
/// Older cores cannot stream while tools run, and cannot read sessions saved by a newer one.
const MIN_CORE_VERSION: Version = (0, 19, 0);

/// Where to look and what to start; tests use their own folders and port.
pub struct Host {
    pub port: u16,
    pub home: PathBuf,
    pub brew_dirs: Vec<PathBuf>,
    pub path_dirs: Vec<PathBuf>,
    pub args: Vec<String>,
}

impl Host {
    pub fn this_computer() -> Result<Self, String> {
        Ok(Self {
            port: 20129,
            home: std::env::home_dir()
                .filter(|h| !h.as_os_str().is_empty())
                .ok_or("Could not find your home folder.")?,
            // An app opened from Finder or a desktop menu has a bare PATH.
            brew_dirs: [
                "/opt/homebrew/bin",
                "/usr/local/bin",
                "/home/linuxbrew/.linuxbrew/bin",
            ]
            .map(PathBuf::from)
            .to_vec(),
            path_dirs: std::env::split_paths(&std::env::var_os("PATH").unwrap_or_default())
                .collect(),
            // Explicit, because EAY_GATEWAY_HOST and EAY_GATEWAY_PORT would move it away from the app.
            args: [
                "--host",
                "127.0.0.1",
                "--port",
                "20129",
                "--idle-exit",
                "30",
            ]
            .map(String::from)
            .to_vec(),
        })
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum State {
    /// A compatible core answers.
    Running,
    /// None is installed: offer the install button.
    Install,
    /// The installed one is too old and can update itself.
    Update,
    /// The installed one is too old and belongs to Homebrew.
    Brew,
    /// A good one is installed, but an older one is running, maybe for another app.
    Switch,
    /// Something else answers on the port.
    PortInUse,
    /// It is installed but did not start.
    Failed,
}

#[derive(Debug, Clone, Serialize)]
pub struct LocalCore {
    pub state: State,
    pub url: String,
    /// The core that answers now, also when it is too old.
    pub running_version: Option<String>,
    pub installed_version: Option<String>,
    pub error: Option<String>,
    /// Data of the separate core that versions up to 0.9 started when the port was taken.
    pub old_data_dir: Option<PathBuf>,
}

/// A release that is newer than the installed core.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct CoreUpdate {
    pub version: String,
    /// Homebrew updates it, not this app.
    pub homebrew: bool,
}

#[derive(Debug, PartialEq)]
enum Probe {
    Free,
    Compatible(String),
    Outdated(Option<String>),
    Other,
}

#[derive(Debug, PartialEq, Clone, Copy)]
enum Source {
    Homebrew,
    Shared,
    Path,
}

#[derive(Debug)]
struct Installed {
    path: PathBuf,
    source: Source,
    version: Option<String>,
}

impl Installed {
    fn is_compatible(&self) -> bool {
        self.version
            .as_deref()
            .and_then(parse_version)
            .is_some_and(|v| v >= MIN_CORE_VERSION)
    }
}

pub fn parse_version(raw: &str) -> Option<Version> {
    let mut parts = raw
        .trim()
        .trim_start_matches('v')
        .split('-')
        .next()?
        .splitn(3, '.')
        .map(|p| p.parse().ok());
    Some((parts.next()??, parts.next()??, parts.next()??))
}

/// What `<bin> --version` reports; None when it does not run.
pub fn version_of(bin: &Path) -> Option<String> {
    let out = quiet(bin).arg("--version").output().ok()?;
    let text = String::from_utf8_lossy(&out.stdout);
    text.trim().strip_prefix("eay-gateway ").map(String::from)
}

/// A command that opens no console window on Windows.
fn quiet(program: &Path) -> Command {
    #[allow(unused_mut)]
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    std::os::windows::process::CommandExt::creation_flags(&mut cmd, 0x0800_0000); // CREATE_NO_WINDOW
    cmd
}

/// Homebrew first, then the shared location, then PATH.
fn find(host: &Host) -> Option<Installed> {
    let name = format!("eay-gateway{}", std::env::consts::EXE_SUFFIX);
    let from_brew = |p: &PathBuf| {
        p.canonicalize()
            .is_ok_and(|real| real.components().any(|c| c.as_os_str() == "Cellar"))
    };
    let in_dirs = |dirs: &[PathBuf]| {
        dirs.iter()
            .map(|d| d.join(&name))
            .filter(|p| p.is_file())
            .collect::<Vec<_>>()
    };
    let others = [in_dirs(&host.brew_dirs), in_dirs(&host.path_dirs)].concat();
    let shared = shared_path(&host.home);
    let (path, source) = if let Some(brew) = others.iter().find(|p| from_brew(p)) {
        (brew.clone(), Source::Homebrew)
    } else if shared.is_file() {
        (shared, Source::Shared)
    } else {
        (others.into_iter().next()?, Source::Path)
    };
    Some(Installed {
        version: version_of(&path),
        path,
        source,
    })
}

/// Asks the port with the WebView's origin, so a core that would refuse the app counts as outdated.
fn probe(port: u16) -> Probe {
    let Ok(mut stream) = TcpStream::connect_timeout(
        &SocketAddr::from(([127, 0, 0, 1], port)),
        Duration::from_millis(500),
    ) else {
        return Probe::Free;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(1500)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(500)));
    let origin = if cfg!(windows) {
        "http://tauri.localhost"
    } else {
        "tauri://localhost"
    };
    let req = format!(
        "GET /gateway/health HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nOrigin: {origin}\r\nConnection: close\r\n\r\n"
    );
    if stream.write_all(req.as_bytes()).is_err() {
        return Probe::Other;
    }
    let mut raw = Vec::with_capacity(2048);
    let _ = stream.read_to_end(&mut raw);
    read_health(&String::from_utf8_lossy(&raw))
}

fn read_health(response: &str) -> Probe {
    let Some((head, body)) = response.split_once("\r\n\r\n") else {
        return Probe::Other;
    };
    let status = head.lines().next().unwrap_or("");
    if status.contains(" 403 ") && (body.contains("--console-origin") || body.contains("tauri")) {
        return Probe::Outdated(None);
    }
    let health: serde_json::Value = body
        .find('{')
        .zip(body.rfind('}'))
        .and_then(|(from, to)| serde_json::from_str(body.get(from..=to)?).ok())
        .unwrap_or_default();
    let Some(version) = health["version"]
        .as_str()
        .filter(|_| status.contains(" 200 ") && health["status"] == "ok")
    else {
        return Probe::Other;
    };
    let allows_app = head.to_ascii_lowercase().lines().any(|l| {
        l.strip_prefix("access-control-allow-origin:")
            .is_some_and(|v| v.contains("tauri") || v.contains('*'))
    });
    if allows_app && parse_version(version).is_some_and(|v| v >= MIN_CORE_VERSION) {
        Probe::Compatible(version.into())
    } else {
        Probe::Outdated(Some(version.into()))
    }
}

/// None means: the installed core is good and nothing runs yet, so start it.
fn decide(probe: &Probe, installed: Option<&Installed>) -> Option<State> {
    match (probe, installed) {
        (Probe::Compatible(_), _) => Some(State::Running),
        (Probe::Other, _) => Some(State::PortInUse),
        (Probe::Free, Some(i)) if i.is_compatible() => None,
        (Probe::Outdated(_), Some(i)) if i.is_compatible() => Some(State::Switch),
        (
            _,
            Some(Installed {
                source: Source::Homebrew,
                ..
            }),
        ) => Some(State::Brew),
        (
            _,
            Some(Installed {
                source: Source::Shared,
                version: Some(_),
                ..
            }),
        ) => Some(State::Update),
        // Nothing installed, a file that does not run, or one from elsewhere that we cannot update.
        _ => Some(State::Install),
    }
}

/// Set once the app works with the local core, so `keep_alive` leaves it alone when a remote one is used.
static IN_USE: AtomicBool = AtomicBool::new(false);
/// One look-and-start at a time; two would start two cores.
static STARTING: Mutex<()> = Mutex::new(());

/// Reports the shared core, and starts it when it is installed but not running.
pub fn ensure(host: &Host) -> LocalCore {
    let _one = STARTING.lock().unwrap_or_else(|e| e.into_inner());
    IN_USE.store(true, Ordering::Relaxed);
    let mut now = probe(host.port);
    let installed = find(host);
    let mut error = None;
    let state = match (decide(&now, installed.as_ref()), &installed) {
        (Some(state), _) => state,
        (None, Some(core)) => match start(host, &core.path) {
            Ok(version) => {
                now = Probe::Compatible(version);
                State::Running
            }
            Err(e) => {
                error = Some(e);
                State::Failed
            }
        },
        (None, None) => State::Install,
    };
    LocalCore {
        state,
        url: format!("http://127.0.0.1:{}", host.port),
        running_version: match now {
            Probe::Compatible(v) => Some(v),
            Probe::Outdated(v) => v,
            _ => None,
        },
        installed_version: installed.and_then(|i| i.version),
        error,
        old_data_dir: Some(host.home.join(".eay-gateway-workspace")).filter(|d| d.is_dir()),
    }
}

/// Starts the core so that it outlives the app, and waits until it answers. Returns its version.
fn start(host: &Host, bin: &Path) -> Result<String, String> {
    let mut cmd = Command::new(bin);
    cmd.args(&host.args)
        // An inherited token would lock out every app, because none of them knows it.
        .env_remove("EAY_GATEWAY_ADMIN_TOKEN")
        .env_remove("EAY_GATEWAY_ADMIN_READ_TOKEN")
        // Otherwise the app's folder stays in use, and Windows cannot update or remove the app.
        .current_dir(&host.home)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(unix)]
    std::os::unix::process::CommandExt::process_group(&mut cmd, 0);
    #[cfg(windows)]
    std::os::windows::process::CommandExt::creation_flags(&mut cmd, 0x0800_0000 | 0x0000_0200); // CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP
    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Could not start {}: {e}", bin.display()))?;

    // The first start after an update may convert the database.
    let deadline = Instant::now() + Duration::from_secs(20);
    let mut exit = None;
    while Instant::now() < deadline {
        if let Probe::Compatible(version) = probe(host.port) {
            std::thread::spawn(move || child.wait()); // no zombie when it exits before the app
            return Ok(version);
        }
        exit = exit.or(child.try_wait().ok().flatten());
        // 3: another core has the data folder. It may be one that another app is starting right now.
        if exit.is_some_and(|e| e.code() != Some(3)) {
            break;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    std::thread::spawn(move || child.wait());
    Err(match exit {
        Some(e) if e.code() == Some(3) => {
            format!(
                "Another eay-core is using your data but does not answer on port {}. Quit it, then try again.",
                host.port
            )
        }
        Some(_) if cfg!(windows) && is_reserved(host.port) => format!(
            "Windows keeps port {} reserved, although nothing answers on it. This can happen after an eay-core in WSL was stopped. Restart WSL with `wsl --shutdown`, which stops everything that runs in it, then try again.",
            host.port
        ),
        Some(e) => format!(
            "eay-core stopped right away ({e}). Run {} in a terminal to see why.",
            bin.display()
        ),
        None => "eay-core started but does not answer.".into(),
    })
}

/// Nothing answers on the port, but no program can have it either.
fn is_reserved(port: u16) -> bool {
    probe(port) == Probe::Free
        && TcpListener::bind(("127.0.0.1", port))
            .is_err_and(|e| e.kind() == std::io::ErrorKind::AddrInUse)
}

/// Stops the running core and starts the installed one. Only call this when the user agreed: other
/// apps may be using it, and agents that are working are cut off.
pub fn restart(host: &Host) -> Result<LocalCore, String> {
    if find(host).is_some_and(|i| i.is_compatible()) && !matches!(probe(host.port), Probe::Free) {
        stop(host.port)?;
    }
    Ok(ensure(host))
}

/// Lets the installed core update itself; one that is running switches when no agent is working.
pub fn update(host: &Host) -> Result<LocalCore, String> {
    let core = find(host).ok_or("eay-core is not installed.")?;
    run(&core.path, &["update"])?;
    Ok(ensure(host))
}

/// `latest`, when it is newer than the installed core. None as well when nothing is installed.
pub fn newer(host: &Host, latest: String) -> Option<CoreUpdate> {
    let core = find(host)?;
    let installed = core.version.as_deref().and_then(parse_version)?;
    (parse_version(&latest)? > installed).then_some(CoreUpdate {
        version: latest,
        homebrew: core.source == Source::Homebrew,
    })
}

/// Reads (`None`) or changes whether the core starts at login. Returns None when this app does not
/// manage that: nothing is installed, or Homebrew's own services do it.
pub fn start_at_login(host: &Host, enable: Option<bool>) -> Result<Option<bool>, String> {
    let Some(core) = find(host).filter(|c| c.source != Source::Homebrew) else {
        return Ok(None);
    };
    if let Some(on) = enable {
        let port = host.port.to_string();
        // The address is explicit for the same reason as in `Host::this_computer`.
        let install = ["service", "install", "--host", "127.0.0.1", "--port", &port];
        run(
            &core.path,
            if on {
                &install
            } else {
                &["service", "uninstall"]
            },
        )?;
    }
    Ok(Some(
        run(&core.path, &["service", "status"])?.starts_with("Installed"),
    ))
}

fn run(bin: &Path, args: &[&str]) -> Result<String, String> {
    let out = quiet(bin)
        .args(args)
        .stdin(Stdio::null())
        .output()
        .map_err(|e| format!("Could not run {}: {e}", bin.display()))?;
    if out.status.success() {
        return Ok(String::from_utf8_lossy(&out.stdout).into_owned());
    }
    let err = String::from_utf8_lossy(&out.stderr);
    let reason = err
        .lines()
        .rev()
        .find(|l| !l.trim().is_empty())
        .unwrap_or("it gave no reason");
    Err(reason.trim_start_matches("error: ").to_string())
}

/// The core exits after 30 minutes without requests, and a hidden window sends none.
pub fn keep_alive() {
    std::thread::spawn(|| {
        loop {
            std::thread::sleep(Duration::from_secs(300));
            if let (true, Ok(host)) = (IN_USE.load(Ordering::Relaxed), Host::this_computer()) {
                probe(host.port);
            }
        }
    });
}

/// Why `stop` failed. `owners` are the programs that listen on the port, as far as this app can see.
fn cannot_stop(port: u16, owners: &[String]) -> String {
    // No owner: WSL with mirrored networking, or Docker's proxy, which runs as root on Linux.
    // Otherwise a program that only passes the port on.
    let elsewhere = owners.iter().all(|name| {
        let name = name.to_ascii_lowercase();
        ["docker", "wsl", "podman"].iter().any(|p| name.contains(p))
    });
    if elsewhere {
        return format!(
            "This app cannot stop the eay-core on port {port}. It probably runs in Docker, in WSL or as another user. Stop it there (`docker ps` lists containers), then try again."
        );
    }
    format!(
        "Could not stop the eay-core on port {port}. Quit the app that started it, then try again."
    )
}

/// Stops the eay-core that listens on `port` and waits until it is gone. Never touches another program.
#[cfg(unix)]
fn stop(port: u16) -> Result<(), String> {
    let output = |cmd: &str, args: &[&str]| {
        let out = Command::new(cmd)
            .args(args)
            .output()
            .ok()
            .filter(|o| o.status.success())?;
        Some(String::from_utf8_lossy(&out.stdout).trim().to_string())
    };
    let pids = output("lsof", &["-ti", &format!("tcp:{port}"), "-sTCP:LISTEN"]).unwrap_or_default();
    let programs: Vec<(&str, String)> = pids
        .lines()
        .filter_map(|pid| Some((pid, output("ps", &["-p", pid, "-o", "comm="])?)))
        .collect();
    let ours: Vec<&str> = programs
        .iter()
        .filter(|(_, name)| is_core(name))
        .map(|(pid, _)| *pid)
        .collect();
    if ours.is_empty() {
        let names: Vec<String> = programs.into_iter().map(|(_, name)| name).collect();
        return Err(cannot_stop(port, &names));
    }
    let signal = |sig: &str| {
        for pid in &ours {
            output("kill", &[sig, pid]);
        }
    };
    signal("-TERM");
    // It waits for open event streams, so only ask nicely for five seconds.
    for _ in 0..50 {
        std::thread::sleep(Duration::from_millis(100));
        if ours.iter().all(|pid| output("ps", &["-p", pid]).is_none()) {
            return Ok(());
        }
    }
    signal("-KILL");
    std::thread::sleep(Duration::from_millis(300));
    Ok(())
}

#[cfg(windows)]
fn stop(port: u16) -> Result<(), String> {
    // Prints the name of every program that listens on the port.
    let script = format!(
        "$ErrorActionPreference='Stop'; $found=$false; foreach ($id in @(Get-NetTCPConnection -LocalPort {port} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique)) {{ $p=Get-Process -Id $id; $p.ProcessName; if ($p.ProcessName -like '*eay-gateway*' -or $p.ProcessName -like '*eay-core*') {{ Stop-Process -Id $id -Force; $p.WaitForExit(5000) | Out-Null; $found=$true }} }}; if (-not $found) {{ exit 1 }}"
    );
    let out = quiet(Path::new("powershell"))
        .args(["-NoProfile", "-NonInteractive", "-Command", &script])
        .output()
        .map_err(|e| format!("Could not run PowerShell: {e}"))?;
    if out.status.success() {
        return Ok(());
    }
    let names = String::from_utf8_lossy(&out.stdout);
    let names: Vec<String> = names.lines().map(String::from).collect();
    Err(cannot_stop(port, &names))
}

#[cfg(unix)]
fn is_core(command: &str) -> bool {
    let name = command
        .rsplit('/')
        .next()
        .unwrap_or("")
        .to_ascii_lowercase();
    name.contains("eay-gateway") || name.contains("eay-core")
}

#[cfg(test)]
#[path = "local_core_tests.rs"]
mod tests;
