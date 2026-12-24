//! First install of eay-core into the location every EAY app shares. Nothing downloaded touches the
//! disk or runs before its checksum and signature are verified. Later updates are done by
//! `eay-gateway update`, so this is the only download code the app needs.

use minisign_verify::{PublicKey, Signature};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::time::Duration;

pub const RELEASES: &str = "https://github.com/Eay-Core/eay-core/releases";
/// The key eay-core's release workflow signs with. Setup: "Signing key" in eay-core's docs/development.md.
pub const RELEASE_KEY: &str = include_str!("../core-release-key.pub");

/// `~/.eay-gateway/bin/eay-gateway`, the same on every OS; see "Shared location" in eay-core's docs/configuration.md.
pub fn shared_path(home: &Path) -> PathBuf {
    home.join(".eay-gateway")
        .join("bin")
        .join(format!("eay-gateway{}", std::env::consts::EXE_SUFFIX))
}

/// The release file for this computer.
fn asset() -> Result<String, String> {
    let arch = std::env::consts::ARCH;
    Ok(match std::env::consts::OS {
        "macos" => format!("eay-gateway-{arch}-apple-darwin"),
        "linux" => format!("eay-gateway-{arch}-unknown-linux-musl"),
        "windows" => format!("eay-gateway-{arch}-pc-windows-msvc.exe"),
        other => return Err(format!("eay-core has no download for {other}.")),
    })
}

/// Downloads the latest release and puts it at `target`. `progress` gets 0 to 100.
pub async fn install(
    target: &Path,
    releases: &str,
    key: &str,
    progress: impl Fn(u8),
) -> Result<(), String> {
    let key = PublicKey::decode(key)
        .map_err(|_| "This build of EAY Workspace has no eay-core signing key, so it cannot verify the download. Install eay-core another way.")?;
    let asset = asset()?;
    // Known before 60 MB are downloaded rather than after.
    let dir = target.parent().ok_or("There is no folder to install to.")?;
    let temp = dir.join(format!(
        ".eay-gateway-{}{}",
        std::process::id(),
        std::env::consts::EXE_SUFFIX
    ));
    std::fs::create_dir_all(dir)
        .and_then(|()| std::fs::write(&temp, ""))
        .map_err(|e| cannot_write(dir, &e))?;

    let result = download(&asset, releases, &key, progress)
        .await
        .and_then(|(binary, version)| {
            write_executable(&temp, &binary).map_err(|e| cannot_write(dir, &e))?;
            // The signature does not say which version it covers; the binary itself does.
            if crate::local_core::version_of(&temp).as_deref() != Some(version.as_str()) {
                return Err(format!(
                    "The download is not a working eay-core {version}. Nothing was installed."
                ));
            }
            // Windows cannot overwrite a program that is running, but it can rename it.
            #[cfg(windows)]
            {
                let old = target.with_extension("old");
                let _ = std::fs::remove_file(&old);
                let _ = std::fs::rename(target, &old);
            }
            std::fs::rename(&temp, target).map_err(|e| cannot_write(dir, &e))
        });
    if result.is_err() {
        let _ = std::fs::remove_file(&temp);
    }
    result
}

fn client() -> Result<reqwest::Client, String> {
    // reqwest has no TLS provider of its own here; the updater plugin sets the same one.
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        let _ = rustls::crypto::ring::default_provider().install_default();
    }
    reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| e.to_string())
}

/// The version of the latest release, without the `v`.
pub async fn latest_version(releases: &str) -> Result<String, String> {
    let tag = latest_tag(&client()?, releases).await?;
    Ok(tag.trim_start_matches('v').to_string())
}

async fn latest_tag(client: &reqwest::Client, releases: &str) -> Result<String, String> {
    // `latest` redirects to `tag/<version>`; unlike the GitHub API it has no hourly limit.
    let latest = get(client, &format!("{releases}/latest")).await?;
    let tag = latest
        .url()
        .path_segments()
        .and_then(|mut s| s.next_back())
        .unwrap_or_default()
        .to_string();
    if crate::local_core::parse_version(&tag).is_none() {
        return Err("Could not find the latest eay-core release.".into());
    }
    Ok(tag)
}

/// The verified binary and its version.
async fn download(
    asset: &str,
    releases: &str,
    key: &PublicKey,
    progress: impl Fn(u8),
) -> Result<(Vec<u8>, String), String> {
    let client = client()?;
    let tag = latest_tag(&client, releases).await?;
    let version = tag.trim_start_matches('v').to_string();
    let file = |name: &str| format!("{releases}/download/{tag}/{name}");
    let sums = get(&client, &file("SHA256SUMS.txt"))
        .await?
        .text()
        .await
        .map_err(offline)?;
    let signature = get(&client, &file(&format!("{asset}.minisig")))
        .await?
        .text()
        .await
        .map_err(offline)?;

    let mut resp = get(&client, &file(asset)).await?;
    let total = resp.content_length().unwrap_or(0);
    let mut binary = Vec::new();
    while let Some(chunk) = resp.chunk().await.map_err(offline)? {
        binary.extend_from_slice(&chunk);
        if let Some(percent) = (binary.len() as u64 * 100).checked_div(total) {
            progress(percent.min(100) as u8);
        }
    }
    verify(&binary, asset, &sums, &signature, key)?;
    Ok((binary, version))
}

fn offline(_: reqwest::Error) -> String {
    "Could not reach GitHub. Check your internet connection, then try again.".into()
}

async fn get(client: &reqwest::Client, url: &str) -> Result<reqwest::Response, String> {
    let resp = client.get(url).send().await.map_err(offline)?;
    if !resp.status().is_success() {
        return Err(format!(
            "The download failed: GitHub answered {} for {url}",
            resp.status()
        ));
    }
    Ok(resp)
}

fn verify(
    binary: &[u8],
    asset: &str,
    sums: &str,
    signature: &str,
    key: &PublicKey,
) -> Result<(), String> {
    let expected = sums.lines().find_map(|line| {
        let mut words = line.split_whitespace();
        let hash = words.next()?;
        (words.next()?.trim_start_matches('*') == asset).then_some(hash)
    });
    let actual: String = Sha256::digest(binary)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    if expected != Some(actual.as_str()) {
        return Err(
            "The download is damaged: its checksum does not match. Nothing was installed.".into(),
        );
    }
    Signature::decode(signature)
        .and_then(|s| key.verify(binary, &s, false))
        .map_err(|_| {
            "The download is not signed by EAY Core, so it was discarded. Nothing was installed."
                .into()
        })
}

fn cannot_write(dir: &Path, e: &std::io::Error) -> String {
    if e.kind() == std::io::ErrorKind::PermissionDenied {
        return format!(
            "No permission to write to {}. Change the folder's permissions, then try again.",
            dir.display()
        );
    }
    format!("Could not write to {}: {e}", dir.display())
}

fn write_executable(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    std::fs::write(path, bytes)?;
    #[cfg(unix)]
    std::fs::set_permissions(path, std::os::unix::fs::PermissionsExt::from_mode(0o755))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};

    // minisign's published example: the key, and its signature over the four bytes `test`.
    const KEY: &str = "untrusted comment: minisign public key\nRWQf6LRCGA9i53mlYecO4IzT51TGPpvWucNSCh1CBM0QTaLn73Y7GFO3";
    const SIGNED: &[u8] = b"test";
    const SIGNATURE: &str = "untrusted comment: signature from minisign secret key
RUQf6LRCGA9i559r3g7V1qNyJDApGip8MfqcadIgT9CuhV3EMhHoN1mGTkUidF/z7SrlQgXdy8ofjb7bNJJylDOocrCo8KLzZwo=
trusted comment: timestamp:1633700835\tfile:test\tprehashed
wLMDjy9FLAuxZ3q4NlEvkgtyhrr0gtTu6KC4KBJdITbbOeAi1zBIYo0v4iTgt8jJpIidRJnp94ABQkJAgAooBQ==";

    fn sums(bytes: &[u8]) -> String {
        let hash: String = Sha256::digest(bytes)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect();
        format!("{hash}  {}\n", asset().unwrap())
    }

    /// A release server whose latest version is 9.9.9.
    fn release(binary: &[u8], sums: String, signature: &str) -> String {
        let (binary, signature) = (binary.to_vec(), signature.to_string());
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        std::thread::spawn(move || {
            for mut stream in listener.incoming().flatten() {
                let mut buf = [0; 4096];
                let n = stream.read(&mut buf).unwrap_or(0);
                let request = String::from_utf8_lossy(&buf[..n]).into_owned();
                let path = request.split(' ').nth(1).unwrap_or("");
                let (status, body): (&str, &[u8]) = match path {
                    "/latest" => ("302 Found\r\nLocation: /tag/v9.9.9", b""),
                    "/tag/v9.9.9" => ("200 OK", b""),
                    p if p.ends_with("/SHA256SUMS.txt") => ("200 OK", sums.as_bytes()),
                    p if p.ends_with(".minisig") => ("200 OK", signature.as_bytes()),
                    p if p.ends_with(&asset().unwrap()) => ("200 OK", &binary),
                    _ => ("404 Not Found", b""),
                };
                let head = format!(
                    "HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    body.len()
                );
                let _ = stream
                    .write_all(head.as_bytes())
                    .and_then(|()| stream.write_all(body));
            }
        });
        url
    }

    fn try_install(target: &Path, releases: &str, key: &str) -> String {
        tauri::async_runtime::block_on(install(target, releases, key, |_| {})).unwrap_err()
    }

    #[test]
    fn the_built_in_release_key_is_usable() {
        assert!(PublicKey::decode(RELEASE_KEY).is_ok());
    }

    #[test]
    fn accepts_only_the_signed_bytes_with_the_right_checksum() {
        let asset = asset().unwrap();
        let check = |binary: &[u8], sums: &str, sig: &str| {
            verify(binary, &asset, sums, sig, &PublicKey::decode(KEY).unwrap())
        };
        assert_eq!(check(SIGNED, &sums(SIGNED), SIGNATURE), Ok(()));
        assert!(
            check(b"Test", &sums(b"Test"), SIGNATURE)
                .unwrap_err()
                .contains("not signed")
        );
        assert!(
            check(SIGNED, &sums(b"Test"), SIGNATURE)
                .unwrap_err()
                .contains("checksum")
        );
        assert!(
            check(SIGNED, "", SIGNATURE)
                .unwrap_err()
                .contains("checksum")
        );
        assert!(
            check(SIGNED, &sums(SIGNED), "")
                .unwrap_err()
                .contains("not signed")
        );
    }

    #[cfg(unix)]
    #[test]
    fn a_download_with_a_bad_signature_or_checksum_never_runs() {
        let home = tempfile::tempdir().unwrap();
        let target = shared_path(home.path());
        let ran = home.path().join("ran");
        let evil = format!(
            "#!/bin/sh\ntouch '{}'\necho eay-gateway 9.9.9\n",
            ran.display()
        );
        for (sums, reason) in [
            (sums(evil.as_bytes()), "not signed"),
            (sums(SIGNED), "checksum"),
        ] {
            let err = try_install(&target, &release(evil.as_bytes(), sums, SIGNATURE), KEY);
            assert!(err.contains(reason), "{err}");
        }
        assert!(!ran.exists());
        assert_eq!(
            std::fs::read_dir(target.parent().unwrap()).unwrap().count(),
            0,
            "nothing is left behind"
        );
    }

    #[test]
    fn a_signed_file_that_is_not_the_promised_version_is_not_installed() {
        let home = tempfile::tempdir().unwrap();
        let target = shared_path(home.path());
        let err = try_install(&target, &release(SIGNED, sums(SIGNED), SIGNATURE), KEY);
        assert!(err.contains("not a working eay-core 9.9.9"), "{err}");
        assert!(!target.exists());
    }

    #[test]
    fn finds_the_latest_version_without_downloading_it() {
        let latest = |url: &str| tauri::async_runtime::block_on(latest_version(url));
        assert_eq!(latest(&release(b"", String::new(), "")), Ok("9.9.9".into()));
        assert!(latest("http://127.0.0.1:9").is_err());
    }

    #[test]
    fn says_when_it_is_offline_or_has_no_key() {
        let home = tempfile::tempdir().unwrap();
        let target = shared_path(home.path());
        assert!(try_install(&target, "http://127.0.0.1:9", KEY).contains("internet connection"));
        assert!(try_install(&target, "http://127.0.0.1:9", "REPLACE_ME").contains("signing key"));
    }

    #[cfg(unix)]
    #[test]
    fn says_when_the_folder_is_read_only_before_downloading() {
        use std::os::unix::fs::PermissionsExt;
        let home = tempfile::tempdir().unwrap();
        std::fs::set_permissions(home.path(), PermissionsExt::from_mode(0o555)).unwrap();
        let err = try_install(&shared_path(home.path()), "http://127.0.0.1:9", KEY);
        std::fs::set_permissions(home.path(), PermissionsExt::from_mode(0o755)).unwrap();
        assert!(err.contains("No permission to write"), "{err}");
    }
}
