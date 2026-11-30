import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildManifest } = require('./latest-json.cjs');

const ROOT = path.resolve(__dirname, '..');
const BUNDLES = [
  'EAY.Workspace_9.9.9_aarch64.app.tar.gz',
  'EAY.Workspace_9.9.9_x64.app.tar.gz',
  'EAY.Workspace_9.9.9_x64-setup.exe',
  'EAY.Workspace_9.9.9_amd64.AppImage',
];

/** Real minisign keys via the Tauri CLI, so key-id matching is tested against actual signatures. */
function signedFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'latest-json-'));
  const tauri = (args: string[]) =>
    execFileSync('npx', ['tauri', 'signer', ...args], {
      cwd: ROOT,
      env: { ...process.env, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '' },
      stdio: 'ignore',
    });
  for (const k of ['good', 'other']) tauri(['generate', '-w', path.join(dir, `${k}.key`), '-p', '', '--ci']);
  for (const name of BUNDLES) {
    fs.writeFileSync(path.join(dir, name), name);
    tauri(['sign', '-f', path.join(dir, 'good.key'), path.join(dir, name)]);
  }
  const release = {
    tagName: 'v9.9.9',
    body: '## Notes',
    assets: [...BUNDLES, 'EAY.Workspace_9.9.9_aarch64.dmg'].map((name) => ({
      name,
      url: `https://github.com/o/r/releases/download/v9.9.9/${name}`,
    })),
  };
  const pub = (k: string) => fs.readFileSync(path.join(dir, `${k}.key.pub`), 'utf8');
  return { dir, release, goodPub: pub('good'), otherPub: pub('other') };
}

describe('latest-json', () => {
  const fx = signedFixture();

  it('maps every platform to its update bundle and signature', () => {
    const m = buildManifest(fx.release, fx.dir, fx.goodPub);
    expect(m.version).toBe('9.9.9');
    expect(m.notes).toBe('## Notes');
    expect(Object.keys(m.platforms).sort()).toEqual([
      'darwin-aarch64',
      'darwin-x86_64',
      'linux-x86_64',
      'windows-x86_64',
    ]);
    expect(m.platforms['windows-x86_64'].url).toMatch(/_x64-setup\.exe$/);
    expect(m.platforms['darwin-aarch64'].signature).toBe(
      fs.readFileSync(path.join(fx.dir, `${BUNDLES[0]}.sig`), 'utf8').trim()
    );
  });

  it('rejects signatures made with a key other than the configured pubkey', () => {
    expect(() => buildManifest(fx.release, fx.dir, fx.otherPub)).toThrow(/signed with key/);
  });

  it('fails when a platform bundle is missing', () => {
    const release = { ...fx.release, assets: fx.release.assets.filter((a: { name: string }) => !a.name.endsWith('.AppImage')) };
    expect(() => buildManifest(release, fx.dir, fx.goodPub)).toThrow(/linux-x86_64/);
  });
});
