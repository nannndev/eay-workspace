import { describe, expect, it } from 'vitest';
import { c, f, s } from './agentCharactersFrame';

describe('agentCharactersFrame', () => {
  it('pads short rows and truncates long rows to the exact width', () => {
    expect(f(4, ['ab', 'abcdef'])).toEqual(['ab  ', 'abcd']);
  });

  it('builds 13-col stage frames and 9-col compact frames', () => {
    expect(s(['x']).map((row) => row.length)).toEqual([13]);
    expect(c(['x', '0123456789']).map((row) => row.length)).toEqual([9, 9]);
  });
});
