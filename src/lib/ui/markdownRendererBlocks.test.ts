import { describe, expect, it } from 'vitest';
import { Block, areBlocksEqual, parseMarkdownBlocks } from './markdownRendererBlocks';

describe('parseMarkdownBlocks', () => {
  it('parses fenced code with language and hint, normalizing CRLF', () => {
    expect(parseMarkdownBlocks('```TS file.ts\r\nconst a = 1;\r\n\r\nb();\r\n```\r\nafter')).toEqual([
      { type: 'code', lang: 'ts', hint: 'file.ts', code: 'const a = 1;\n\nb();' },
      { type: 'paragraph', text: 'after' },
    ]);
  });

  it('defaults the code language and tolerates an unclosed fence', () => {
    expect(parseMarkdownBlocks('```\nx\ny')).toEqual([{ type: 'code', lang: 'text', hint: '', code: 'x\ny' }]);
  });

  it('parses headings up to level 4 and horizontal rules', () => {
    expect(parseMarkdownBlocks('# One\n#### Four\n##### Five\n\n***\n___')).toEqual([
      { type: 'heading', level: 1, text: 'One' },
      { type: 'heading', level: 4, text: 'Four' },
      { type: 'paragraph', text: '##### Five' },
      { type: 'hr' },
      { type: 'hr' },
    ]);
  });

  it('parses tables only when followed by a separator row', () => {
    expect(parseMarkdownBlocks('| a | b |\n|---|:-:|\n| 1 | 2 |\n3 | 4\n\nx | y')).toEqual([
      { type: 'table', headers: ['a', 'b'], rows: [['1', '2'], ['3', '4']] },
      { type: 'paragraph', text: 'x | y' },
    ]);
  });

  it('groups blockquote lines', () => {
    expect(parseMarkdownBlocks('> one\n  >two\nplain')).toEqual([
      { type: 'blockquote', lines: ['one', 'two'] },
      { type: 'paragraph', text: 'plain' },
    ]);
  });

  it('splits unordered and ordered lists', () => {
    expect(parseMarkdownBlocks('- a\n* b\n1. c\n2. d')).toEqual([
      { type: 'list', ordered: false, items: ['a', 'b'] },
      { type: 'list', ordered: true, items: ['c', 'd'] },
    ]);
  });

  it('joins paragraph lines until a block starter', () => {
    expect(parseMarkdownBlocks('line one\nline two\n- item')).toEqual([
      { type: 'paragraph', text: 'line one\nline two' },
      { type: 'list', ordered: false, items: ['item'] },
    ]);
  });

  it('returns no blocks for blank input', () => {
    expect(parseMarkdownBlocks('\n  \n')).toEqual([]);
  });
});

describe('areBlocksEqual', () => {
  const samples: Block[] = [
    { type: 'hr' },
    { type: 'paragraph', text: 'p' },
    { type: 'heading', level: 2, text: 'h' },
    { type: 'code', lang: 'ts', hint: '', code: 'x' },
    { type: 'blockquote', lines: ['q'] },
    { type: 'list', ordered: false, items: ['i'] },
    { type: 'table', headers: ['h'], rows: [['c']] },
  ];

  it('treats structurally identical blocks as equal', () => {
    for (const b of samples) expect(areBlocksEqual(b, structuredClone(b))).toBe(true);
  });

  it('detects differing types and fields', () => {
    expect(areBlocksEqual(samples[0], samples[1])).toBe(false);
    expect(areBlocksEqual(samples[1], { type: 'paragraph', text: 'q' })).toBe(false);
    expect(areBlocksEqual(samples[2], { type: 'heading', level: 3, text: 'h' })).toBe(false);
    expect(areBlocksEqual(samples[3], { type: 'code', lang: 'ts', hint: 'f', code: 'x' })).toBe(false);
    expect(areBlocksEqual(samples[4], { type: 'blockquote', lines: ['q', 'r'] })).toBe(false);
    expect(areBlocksEqual(samples[5], { type: 'list', ordered: true, items: ['i'] })).toBe(false);
    expect(areBlocksEqual(samples[6], { type: 'table', headers: ['h'], rows: [['d']] })).toBe(false);
    expect(areBlocksEqual(samples[6], { type: 'table', headers: ['h'], rows: [['c', 'e']] })).toBe(false);
  });
});
