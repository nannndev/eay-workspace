#!/usr/bin/env node
/**
 * Builds the Tauri updater manifest (latest.json) from a published GitHub Release.
 *
 * Usage:
 *   gh release view vX.Y.Z --json tagName,body,assets > release.json
 *   gh release download vX.Y.Z --pattern '*.sig' --dir sigs
 *   node scripts/latest-json.cjs release.json sigs > latest.json
 *
 * Fails if a platform is missing or a signature was made with a key that does not match
 * the updater pubkey in tauri.conf.json (otherwise every client would reject the update).
 */
const fs = require('node:fs');
const path = require('node:path');

/** Updater platform key -> regex matching the uploaded update bundle (GitHub turns spaces into dots). */
const PLATFORMS = {
  'darwin-aarch64': /_aarch64\.app\.tar\.gz$/,
  'darwin-x86_64': /_x64\.app\.tar\.gz$/,
  'windows-x86_64': /_x64-setup\.exe$/,
  'linux-x86_64': /_amd64\.AppImage$/,
};

/** minisign key id: bytes 2..10 of the decoded key/signature line. */
function keyId(base64Line) {
  return Buffer.from(base64Line.trim(), 'base64').subarray(2, 10).toString('hex');
}

/** Tauri pubkey / .sig files are base64 of a minisign text file; line 2 holds the key or signature. */
function minisignLine(tauriBase64) {
  return Buffer.from(tauriBase64.trim(), 'base64').toString('utf8').split('\n')[1] || '';
}

function buildManifest(release, sigDir, pubkey) {
  const expectedKey = keyId(minisignLine(pubkey));
  const platforms = {};
  for (const [platform, pattern] of Object.entries(PLATFORMS)) {
    const asset = release.assets.find((a) => pattern.test(a.name));
    if (!asset) throw new Error(`No update bundle for ${platform} in release ${release.tagName}`);
    const sigPath = path.join(sigDir, `${asset.name}.sig`);
    if (!fs.existsSync(sigPath)) throw new Error(`Missing signature ${asset.name}.sig`);
    const signature = fs.readFileSync(sigPath, 'utf8').trim();
    const sigKey = keyId(minisignLine(signature));
    if (sigKey !== expectedKey) {
      throw new Error(`${asset.name}.sig signed with key ${sigKey}, but tauri.conf.json pubkey is ${expectedKey}`);
    }
    platforms[platform] = { signature, url: asset.url };
  }
  return {
    version: release.tagName.replace(/^v/i, ''),
    notes: release.body || '',
    pub_date: new Date().toISOString(),
    platforms,
  };
}

module.exports = { buildManifest, keyId, minisignLine };

if (require.main === module) {
  const [releaseJson, sigDir] = process.argv.slice(2);
  if (!releaseJson || !sigDir) {
    console.error('usage: latest-json.cjs <release.json> <sig-dir>');
    process.exit(2);
  }
  const conf = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src-tauri', 'tauri.conf.json'), 'utf8'));
  const release = JSON.parse(fs.readFileSync(releaseJson, 'utf8'));
  process.stdout.write(JSON.stringify(buildManifest(release, sigDir, conf.plugins.updater.pubkey), null, 2) + '\n');
}
