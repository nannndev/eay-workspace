#!/usr/bin/env node
/**
 * Prepares the bundled `eay-core` Tauri sidecar binary at:
 *   src-tauri/binaries/eay-core-<target-triple>[.exe]
 *
 * Resolution order:
 *   1. EAY_CORE_BIN env var (explicit path to compiled binary)
 *   2. Sibling repo ../eay-core/target/<triple>/release/{eay-core,eay-gateway}
 *   3. Sibling repo ../eay-core/target/release/{eay-core,eay-gateway}
 *   4. Existing sidecar already present in src-tauri/binaries/
 */
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const BIN_DIR = path.join(ROOT, 'src-tauri', 'binaries');

function detectTargetTriple() {
  if (process.env.TAURI_TARGET_TRIPLE) return process.env.TAURI_TARGET_TRIPLE;
  try {
    const out = execSync('rustc -vV', { encoding: 'utf8' });
    const match = out.match(/^host:\s*(\S+)/m);
    if (match) return match[1];
  } catch {
    // Fallback below
  }
  const archMap = { arm64: 'aarch64', x64: 'x86_64' };
  const arch = archMap[process.arch] || process.arch;
  if (process.platform === 'darwin') return `${arch}-apple-darwin`;
  if (process.platform === 'win32') return `${arch}-pc-windows-msvc`;
  return `${arch}-unknown-linux-gnu`;
}

const triple = detectTargetTriple();
const ext = triple.includes('windows') ? '.exe' : '';
const destPath = path.join(BIN_DIR, `eay-core-${triple}${ext}`);

fs.mkdirSync(BIN_DIR, { recursive: true });

const candidates = [
  process.env.EAY_CORE_BIN,
  path.resolve(ROOT, '..', 'eay-core', 'target', triple, 'release', `eay-core${ext}`),
  path.resolve(ROOT, '..', 'eay-core', 'target', triple, 'release', `eay-gateway${ext}`),
  path.resolve(ROOT, '..', 'eay-core', 'target', 'release', `eay-core${ext}`),
  path.resolve(ROOT, '..', 'eay-core', 'target', 'release', `eay-gateway${ext}`),
].filter(Boolean);

const source = candidates.find((p) => fs.existsSync(p));

if (source) {
  fs.copyFileSync(source, destPath);
  if (!ext) fs.chmodSync(destPath, 0o755);
  console.log(`[prepare-sidecar] bundled eay-core from ${source} -> ${destPath}`);
  process.exit(0);
}

if (fs.existsSync(destPath)) {
  console.log(`[prepare-sidecar] using existing sidecar at ${destPath}`);
  process.exit(0);
}

console.error(
  `[prepare-sidecar] Could not find compiled eay-core binary for ${triple}.\n` +
    `Build eay-core first (cd ../eay-core && cargo build --release) or set EAY_CORE_BIN=/path/to/eay-core.`
);
process.exit(1);
