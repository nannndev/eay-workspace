#!/usr/bin/env node
/**
 * Signs, notarizes, staples, and repacks the macOS .app and .dmg built by `tauri build`.
 *
 * Usage (with Developer ID + notary profile):
 *   EAY_SIGNING_IDENTITY="Developer ID Application: PT Yubi Technology (6HF6B53G32)" \
 *   EAY_NOTARY_PROFILE=yubi-notary \
 *   node scripts/sign-macos.cjs
 *
 * Uses EAY_* env vars (not APPLE_*) so `tauri build` does not pre-sign/notarize before this script.
 * Without EAY_SIGNING_IDENTITY, falls back to ad-hoc signing (no notarization).
 */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const TAURI_DIR = path.join(ROOT, 'src-tauri');
const CONF = JSON.parse(fs.readFileSync(path.join(TAURI_DIR, 'tauri.conf.json'), 'utf8'));

const PRODUCT_NAME = CONF.productName;
const VERSION = CONF.version;
const IDENTIFIER = CONF.identifier;

const IDENTITY = process.env.EAY_SIGNING_IDENTITY || '-';
const NOTARY_PROFILE = process.env.EAY_NOTARY_PROFILE || '';
const IS_AD_HOC = IDENTITY === '-';

const TARGET_BASE = process.env.TAURI_TARGET_TRIPLE
  ? path.join(TAURI_DIR, 'target', process.env.TAURI_TARGET_TRIPLE, 'release', 'bundle')
  : path.join(TAURI_DIR, 'target', 'release', 'bundle');

const MACOS_DIR = path.join(TARGET_BASE, 'macos');
const DMG_DIR = path.join(TARGET_BASE, 'dmg');
const APP_PATH = path.join(MACOS_DIR, `${PRODUCT_NAME}.app`);

function run(cmd, args, opts = {}) {
  console.log(`> ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, { stdio: 'inherit', ...opts });
}

if (!fs.existsSync(APP_PATH)) {
  console.error(`Missing app bundle at ${APP_PATH}. Run "npm run tauri:build" first.`);
  process.exit(1);
}

const signFlags = IS_AD_HOC
  ? ['--force', '--sign', '-', '--identifier', IDENTIFIER]
  : ['--force', '--sign', IDENTITY, '--identifier', IDENTIFIER, '--options', 'runtime', '--timestamp'];

// 1. Sign all inner executables in Contents/MacOS first with the same bundle identifier
const macosBinDir = path.join(APP_PATH, 'Contents', 'MacOS');
for (const entry of fs.readdirSync(macosBinDir)) {
  const fullPath = path.join(macosBinDir, entry);
  if (fs.statSync(fullPath).isFile()) {
    run('codesign', [...signFlags, fullPath]);
  }
}

// 2. Sign the .app bundle and verify strictly
run('codesign', [...signFlags, APP_PATH]);
run('codesign', ['--verify', '--deep', '--strict', APP_PATH]);

if (IS_AD_HOC) {
  console.log('\nAd-hoc signing complete (set EAY_SIGNING_IDENTITY & EAY_NOTARY_PROFILE to notarize).');
  process.exit(0);
}

// 3. Notarize & staple the .app
if (NOTARY_PROFILE) {
  const zipPath = path.join(MACOS_DIR, `${PRODUCT_NAME}.zip`);
  if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
  run('ditto', ['-c', '-k', '--keepParent', APP_PATH, zipPath]);
  run('xcrun', ['notarytool', 'submit', zipPath, '--keychain-profile', NOTARY_PROFILE, '--wait']);
  run('xcrun', ['stapler', 'staple', APP_PATH]);
  fs.unlinkSync(zipPath);
  run('spctl', ['-a', '-vvv', '-t', 'exec', APP_PATH]);
}

// 4. Rebuild DMG from the stapled .app, then sign + notarize + staple the DMG
fs.mkdirSync(DMG_DIR, { recursive: true });
const targetTriple = process.env.TAURI_TARGET_TRIPLE || '';
const arch = targetTriple.startsWith('x86_64')
  ? 'x64'
  : targetTriple.startsWith('aarch64')
  ? 'aarch64'
  : process.arch === 'arm64'
  ? 'aarch64'
  : process.arch;
const dmgName = `${PRODUCT_NAME}_${VERSION}_${arch}.dmg`;
const dmgPath = path.join(DMG_DIR, dmgName);
const stageDir = path.join(DMG_DIR, '.stage');

fs.rmSync(stageDir, { recursive: true, force: true });
fs.mkdirSync(stageDir, { recursive: true });
run('ditto', [APP_PATH, path.join(stageDir, `${PRODUCT_NAME}.app`)]);
fs.symlinkSync('/Applications', path.join(stageDir, 'Applications'));

if (fs.existsSync(dmgPath)) fs.unlinkSync(dmgPath);
run('hdiutil', [
  'create',
  '-volname',
  PRODUCT_NAME,
  '-srcfolder',
  stageDir,
  '-ov',
  '-format',
  'UDZO',
  dmgPath,
]);
fs.rmSync(stageDir, { recursive: true, force: true });

run('codesign', ['--force', '--sign', IDENTITY, '--timestamp', dmgPath]);

if (NOTARY_PROFILE) {
  run('xcrun', ['notarytool', 'submit', dmgPath, '--keychain-profile', NOTARY_PROFILE, '--wait']);
  run('xcrun', ['stapler', 'staple', dmgPath]);
}

console.log(`\nSigned & notarized macOS build ready:\n  App: ${APP_PATH}\n  DMG: ${dmgPath}`);
