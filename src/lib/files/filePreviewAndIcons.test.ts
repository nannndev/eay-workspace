import { describe, expect, it } from 'vitest';
import { csvToJson, csvToMarkdownTable, parseCsv } from './csvParser';
import { detectLanguage } from './codeHighlighter';
import {
  getFileExtensionAccent,
  getFileIconMeta,
  getFileMimeType,
  isBinaryPreviewFile,
  isImageFile,
} from './fileIcons';

describe('parseCsv', () => {
  it('parses RFC-4180 CSV with quoted commas and escaped quotes', () => {
    const csv = `name,role,notes\n"Alice, A.",Engineer,"Says ""hello"""\nBob,Designer,Simple`;
    const parsed = parseCsv(csv, undefined, 'team.csv');
    expect(parsed.delimiter).toBe(',');
    expect(parsed.headers).toEqual(['name', 'role', 'notes']);
    expect(parsed.totalRows).toBe(2);
    expect(parsed.totalCols).toBe(3);
    expect(parsed.rows[0]).toEqual(['Alice, A.', 'Engineer', 'Says "hello"']);
    expect(parsed.rows[1]).toEqual(['Bob', 'Designer', 'Simple']);
  });

  it('auto-detects TSV tab delimiter and semicolon CSV delimiter', () => {
    const tsv = `id\tscore\n1\t98.5\n2\t87.0`;
    const parsedTsv = parseCsv(tsv, undefined, 'scores.tsv');
    expect(parsedTsv.delimiter).toBe('\t');
    expect(parsedTsv.headers).toEqual(['id', 'score']);
    expect(parsedTsv.rows[0]).toEqual(['1', '98.5']);

    const semi = `city;pop\nJakarta;10560000\nBandung;2440000`;
    const parsedSemi = parseCsv(semi);
    expect(parsedSemi.delimiter).toBe(';');
    expect(parsedSemi.rows[1]).toEqual(['Bandung', '2440000']);
  });

  it('exports parsed CSV cleanly to Markdown table and JSON', () => {
    const parsed = parseCsv(`k,v\na,1\nb,2`);
    expect(csvToMarkdownTable(parsed)).toBe('| k | v |\n| --- | --- |\n| a | 1 |\n| b | 2 |');
    expect(JSON.parse(csvToJson(parsed))).toEqual([
      { k: 'a', v: '1' },
      { k: 'b', v: '2' },
    ]);
  });
});

describe('brand file icons & preview kinds', () => {
  it('maps programming languages, frameworks, tools, and media to distinct brand icons', () => {
    expect(getFileIconMeta('src/App.tsx').id).toBe('react-ts');
    expect(getFileIconMeta('src/lib/main.ts').id).toBe('ts');
    expect(getFileIconMeta('src/main.rs').id).toBe('rust');
    expect(getFileIconMeta('scripts/train.py').id).toBe('python');
    expect(getFileIconMeta('cmd/server.go').id).toBe('go');
    expect(getFileIconMeta('vite.config.ts').id).toBe('vite');
    expect(getFileIconMeta('vitest.config.ts').id).toBe('vitest');
    expect(getFileIconMeta('package.json').id).toBe('npm');
    expect(getFileIconMeta('Dockerfile').id).toBe('docker');
    expect(getFileIconMeta('.gitignore').id).toBe('git');
    expect(getFileIconMeta('assets/logo.svg').id).toBe('svg');
    expect(getFileIconMeta('data/metrics.csv').id).toBe('csv');
    expect(getFileIconMeta('public/banner.png').id).toBe('image');
    expect(getFileIconMeta('docs/spec.pdf').id).toBe('pdf');
  });

  it('detects rich previewKind and binary media flags accurately', () => {
    expect(detectLanguage('diagram.svg').previewKind).toBe('svg');
    expect(detectLanguage('report.csv').previewKind).toBe('csv');
    expect(detectLanguage('table.tsv').previewKind).toBe('csv');
    expect(detectLanguage('hero.webp').previewKind).toBe('image');
    expect(detectLanguage('whitepaper.pdf').previewKind).toBe('pdf');
    expect(detectLanguage('index.html').previewKind).toBe('html');
    expect(detectLanguage('README.md').previewKind).toBe('markdown');
    expect(detectLanguage('package.json').previewKind).toBe('json');

    expect(isImageFile('hero.webp')).toBe(true);
    expect(isImageFile('diagram.svg')).toBe(false);
    expect(isBinaryPreviewFile('hero.png')).toBe(true);
    expect(isBinaryPreviewFile('manual.pdf')).toBe(true);
    expect(isBinaryPreviewFile('diagram.svg')).toBe(false);
    expect(getFileMimeType('hero.webp')).toBe('image/webp');
  });

  it('assigns distinct subtle extension accents (.ts green, .tsx blue, .rs orange, etc.)', () => {
    expect(getFileExtensionAccent('src/utils/helper.ts').tone).toBe('green');
    expect(getFileExtensionAccent('src/components/App.tsx').tone).toBe('blue');
    expect(getFileExtensionAccent('src-tauri/src/main.rs').tone).toBe('orange');
    expect(getFileExtensionAccent('package.json').tone).toBe('red');
    expect(getFileExtensionAccent('styles/main.css').tone).toBe('indigo');
    expect(getFileExtensionAccent('README.md').tone).toBe('sky');
    expect(getFileExtensionAccent('unknownfile').tone).toBe('neutral');
  });
});
