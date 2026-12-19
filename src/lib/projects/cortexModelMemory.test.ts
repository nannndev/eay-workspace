import { describe, expect, it } from 'vitest';
import { estimateTokens, parseMemoryMarkdownSections } from './cortexModelMemory';

describe('cortexModelMemory', () => {
  it('parses tagged markdown sections into memories', () => {
    const [mem] = parseMemoryMarkdownSections('# Doc\n## Use pnpm [convention] [pinned]\nAlways pnpm. #tooling');
    expect(mem).toMatchObject({ kind: 'convention', title: 'Use pnpm', pinned: true, tags: ['tooling'] });
  });

  it('estimates tokens with a floor', () => {
    expect(estimateTokens('  ')).toBe(0);
    expect(estimateTokens('hi')).toBe(8);
  });
});
