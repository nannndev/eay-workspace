use super::*;

const OK_HEADERS: &str = "HTTP/1.1 200 OK\r\nAccess-Control-Allow-Origin: tauri://localhost";

fn health(version: &str) -> String {
    format!("{OK_HEADERS}\r\n\r\n{{\"status\":\"ok\",\"version\":\"{version}\"}}")
}

/// Answers every connection with `response`.
fn serve(response: String) -> u16 {
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    std::thread::spawn(move || {
        for mut stream in listener.incoming().flatten() {
            let _ = stream.read(&mut [0; 1024]);
            let _ = stream.write_all(response.as_bytes());
        }
    });
    port
}

/// Below the range that `serve` gets its ports from, so a parallel test cannot take it. Never listens
/// on it to check: a process that another test starts at that moment would keep the port open.
fn free_port() -> u16 {
    static NEXT: std::sync::atomic::AtomicU16 = std::sync::atomic::AtomicU16::new(21000);
    loop {
        let port = NEXT.fetch_add(1, Ordering::Relaxed);
        if TcpStream::connect(("127.0.0.1", port)).is_err() {
            return port;
        }
    }
}

fn host(home: &Path, port: u16) -> Host {
    Host {
        port,
        home: home.into(),
        brew_dirs: vec![home.join("brew/bin")],
        path_dirs: vec![home.join("path")],
        args: vec![],
    }
}

fn installed(source: Source, version: Option<&str>) -> Installed {
    Installed {
        path: "eay-gateway".into(),
        source,
        version: version.map(String::from),
    }
}

/// A stand-in for eay-gateway that reports `version` and otherwise runs `script`.
#[cfg(unix)]
fn fake_core(path: &Path, version: &str, script: &str) {
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(
        path,
        format!(
            "#!/bin/sh\n[ \"$1\" = --version ] && echo 'eay-gateway {version}' && exit\n{script}\n"
        ),
    )
    .unwrap();
    std::fs::set_permissions(path, std::os::unix::fs::PermissionsExt::from_mode(0o755)).unwrap();
}

#[test]
fn decides_what_to_do_at_start() {
    let good = installed(Source::Shared, Some("0.19.0"));
    let old = Probe::Outdated(Some("0.10.0".into()));
    // Running: connect, whatever is installed.
    assert_eq!(
        decide(&Probe::Compatible("0.19.0".into()), None),
        Some(State::Running)
    );
    // Stopped: start it.
    assert_eq!(decide(&Probe::Free, Some(&good)), None);
    // Missing, also when an app's own older copy is running or the file does not run.
    assert_eq!(decide(&Probe::Free, None), Some(State::Install));
    assert_eq!(decide(&old, None), Some(State::Install));
    assert_eq!(
        decide(&Probe::Free, Some(&installed(Source::Shared, None))),
        Some(State::Install)
    );
    // Too old: the way to update depends on where it came from.
    for probe in [&Probe::Free, &old] {
        assert_eq!(
            decide(probe, Some(&installed(Source::Shared, Some("0.18.1")))),
            Some(State::Update)
        );
        assert_eq!(
            decide(probe, Some(&installed(Source::Homebrew, Some("0.18.1")))),
            Some(State::Brew)
        );
        assert_eq!(
            decide(probe, Some(&installed(Source::Path, Some("0.18.1")))),
            Some(State::Install)
        );
    }
    // An old one is running next to a good install: ask before stopping it.
    assert_eq!(decide(&old, Some(&good)), Some(State::Switch));
    // Another program has the port.
    assert_eq!(decide(&Probe::Other, Some(&good)), Some(State::PortInUse));
}

#[test]
fn tells_cores_and_other_programs_apart() {
    assert_eq!(probe(free_port()), Probe::Free);
    assert_eq!(
        probe(serve(health("0.19.0"))),
        Probe::Compatible("0.19.0".into())
    );
    assert_eq!(
        probe(serve(health("0.18.1"))),
        Probe::Outdated(Some("0.18.1".into()))
    );
    assert_eq!(
        probe(serve("HTTP/1.1 200 OK\r\n\r\n<html>".into())),
        Probe::Other
    );
    assert_eq!(
        probe(serve(
            "HTTP/1.1 404 Not Found\r\n\r\n{\"version\":\"9.0.0\"}".into()
        )),
        Probe::Other
    );
    // It answers, but the app's window may not talk to it.
    let no_cors = "HTTP/1.1 200 OK\r\n\r\n{\"status\":\"ok\",\"version\":\"0.19.0\"}".to_string();
    assert_eq!(
        probe(serve(no_cors)),
        Probe::Outdated(Some("0.19.0".into()))
    );
    let refused =
        "HTTP/1.1 403 Forbidden\r\n\r\n{\"detail\":\"start the gateway with --console-origin\"}"
            .to_string();
    assert_eq!(probe(serve(refused)), Probe::Outdated(None));
}

#[test]
fn another_program_on_the_port_is_reported_and_left_alone() {
    let home = tempfile::tempdir().unwrap();
    let port = serve("HTTP/1.1 200 OK\r\n\r\nhello".into());
    let host = host(home.path(), port);
    assert_eq!(ensure(&host).state, State::PortInUse);
    // Nothing good is installed, so a restart must not stop what runs there.
    assert_eq!(restart(&host).unwrap().state, State::PortInUse);
    assert!(stop(port).is_err(), "this test process is not an eay-core");
    assert_eq!(probe(port), Probe::Other);
}

#[test]
fn says_where_to_stop_a_core_that_is_not_a_program_here() {
    let names = |n: &[&str]| n.iter().map(|s| s.to_string()).collect::<Vec<_>>();
    for owners in [&[][..], &["wslrelay"], &["com.docker.backend", "wslrelay"]] {
        let message = cannot_stop(20129, &names(owners));
        assert!(
            message.contains("in Docker, in WSL"),
            "{owners:?}: {message}"
        );
    }
    for owners in [&["eay-gateway"][..], &["wslrelay", "eay-gateway"]] {
        let message = cannot_stop(20129, &names(owners));
        assert!(message.contains("Quit the app"), "{owners:?}: {message}");
    }
}

#[test]
fn a_port_without_a_listener_can_still_be_taken() {
    // The client side of a connection has a port and does not listen on it. Windows still lets
    // others bind that port, so it cannot stand in for one that WSL keeps.
    #[cfg(target_os = "linux")]
    {
        let client = TcpStream::connect(("127.0.0.1", serve(String::new()))).unwrap();
        assert!(is_reserved(client.local_addr().unwrap().port()));
    }
    assert!(!is_reserved(free_port()), "a program can have it");
    assert!(!is_reserved(serve(health("0.19.0"))), "a program answers");
}

#[test]
fn without_a_core_it_offers_the_install_and_mentions_old_separate_data() {
    let home = tempfile::tempdir().unwrap();
    let core = ensure(&host(home.path(), free_port()));
    assert_eq!((core.state, core.old_data_dir), (State::Install, None));
    let old = home.path().join(".eay-gateway-workspace");
    std::fs::create_dir(&old).unwrap();
    assert_eq!(
        ensure(&host(home.path(), free_port())).old_data_dir,
        Some(old.clone())
    );
    assert!(old.is_dir());
}

#[cfg(unix)]
#[test]
fn prefers_homebrew_then_the_shared_location_then_path() {
    let home = tempfile::tempdir().unwrap();
    let host = host(home.path(), 1);
    assert!(find(&host).is_none());
    fake_core(&home.path().join("path/eay-gateway"), "0.17.0", "");
    assert_eq!(find(&host).unwrap().source, Source::Path);
    fake_core(&shared_path(home.path()), "0.20.0", "");
    let shared = find(&host).unwrap();
    assert_eq!(
        (shared.source, shared.version.as_deref()),
        (Source::Shared, Some("0.20.0"))
    );
    fake_core(
        &home
            .path()
            .join("brew/Cellar/eay-gateway/0.19.0/bin/eay-gateway"),
        "0.19.0",
        "",
    );
    std::fs::create_dir_all(home.path().join("brew/bin")).unwrap();
    std::os::unix::fs::symlink(
        "../Cellar/eay-gateway/0.19.0/bin/eay-gateway",
        home.path().join("brew/bin/eay-gateway"),
    )
    .unwrap();
    assert_eq!(find(&host).unwrap().source, Source::Homebrew);
}

#[cfg(unix)]
#[test]
fn offers_only_releases_newer_than_the_installed_core() {
    let home = tempfile::tempdir().unwrap();
    let host = host(home.path(), 1);
    assert_eq!(newer(&host, "9.9.9".into()), None, "nothing is installed");
    fake_core(&shared_path(home.path()), "0.20.9", "");
    assert_eq!(newer(&host, "0.20.9".into()), None);
    assert_eq!(newer(&host, "0.19.10".into()), None);
    let update = newer(&host, "0.20.10".into()).unwrap();
    assert_eq!(
        (update.version.as_str(), update.homebrew),
        ("0.20.10", false)
    );
}

#[cfg(unix)]
#[test]
fn a_core_that_stops_right_away_is_reported() {
    let home = tempfile::tempdir().unwrap();
    fake_core(&shared_path(home.path()), "0.19.0", "exit 1");
    let core = ensure(&host(home.path(), free_port()));
    assert_eq!(core.state, State::Failed);
    assert!(core.error.unwrap().contains("stopped right away"));
}

#[cfg(unix)]
#[test]
fn an_update_shows_the_reason_when_the_core_refuses() {
    let home = tempfile::tempdir().unwrap();
    fake_core(
        &shared_path(home.path()),
        "0.18.0",
        "echo 'error: no network' >&2; exit 1",
    );
    assert_eq!(
        update(&host(home.path(), free_port())).unwrap_err(),
        "no network"
    );
}

#[cfg(unix)]
#[test]
fn the_login_item_gets_the_address_the_app_uses() {
    let home = tempfile::tempdir().unwrap();
    let bin = shared_path(home.path());
    let log = home.path().join("log");
    fake_core(
        &bin,
        "0.20.0",
        &format!("echo \"$@\" >> '{}'\necho Installed", log.display()),
    );
    let host = host(home.path(), 20129);
    assert_eq!(start_at_login(&host, Some(true)), Ok(Some(true)));
    start_at_login(&host, Some(false)).unwrap();
    assert_eq!(
        std::fs::read_to_string(log).unwrap(),
        "service install --host 127.0.0.1 --port 20129\nservice status\nservice uninstall\nservice status\n"
    );
}

/// Runs a real eay-gateway: `EAY_CORE_BIN=/path/to/eay-gateway cargo test -- --ignored`.
#[cfg(unix)]
#[test]
#[ignore = "needs EAY_CORE_BIN"]
fn starts_a_real_core_connects_to_it_and_restarts_it() {
    let home = tempfile::tempdir().unwrap();
    let bin = shared_path(home.path());
    std::fs::create_dir_all(bin.parent().unwrap()).unwrap();
    std::fs::copy(std::env::var("EAY_CORE_BIN").unwrap(), &bin).unwrap();
    let mut host = host(home.path(), free_port());
    let data = home.path().join("data").display().to_string();
    host.args = [
        "--port",
        &host.port.to_string(),
        "--data-dir",
        &data,
        "--idle-exit",
        "30",
    ]
    .map(String::from)
    .to_vec();
    let pid = || {
        Command::new("lsof")
            .args(["-ti", &format!("tcp:{}", host.port), "-sTCP:LISTEN"])
            .output()
            .unwrap()
            .stdout
    };

    let started = ensure(&host);
    assert_eq!(started.state, State::Running, "{started:?}");
    let first = pid();
    assert_eq!(ensure(&host).state, State::Running);
    assert_eq!(pid(), first, "a running core is used, not replaced");
    assert_eq!(restart(&host).unwrap().state, State::Running);
    assert_ne!(pid(), first);
    stop(host.port).unwrap();
    assert_eq!(probe(host.port), Probe::Free);
}
