import { describe, expect, it } from 'vitest';
import { tokenizeLine } from './codeHighlighterTokenize';

describe('tokenizeLine', () => {
  it('splits TypeScript into keyword, function, string and comment tokens', () => {
    expect(tokenizeLine("const x = load('a'); // done", 'typescript')).toEqual([
      { type: 'keyword', value: 'const' },
      { type: 'plain', value: ' ' },
      { type: 'plain', value: 'x' },
      { type: 'plain', value: ' = ' },
      { type: 'function', value: 'load' },
      { type: 'plain', value: '(' },
      { type: 'string', value: "'a'" },
      { type: 'plain', value: '); ' },
      { type: 'comment', value: '// done' },
    ]);
  });

  it('colors diff lines by prefix and returns plain text untouched', () => {
    expect(tokenizeLine('+added', 'diff')).toEqual([{ type: 'string', value: '+added' }]);
    expect(tokenizeLine('hello', 'text')).toEqual([{ type: 'plain', value: 'hello' }]);
    expect(tokenizeLine('', 'typescript')).toEqual([]);
  });
});
