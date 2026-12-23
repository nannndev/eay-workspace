import { expect, it } from 'vitest';
import { formatApprovalArguments } from './approvalArguments';

it('shows text with real line breaks and other values as JSON', () => {
  expect(formatApprovalArguments({ name: 'notes', prompt: '# Title\n- one', overwrite: true })).toBe(
    'name: notes\nprompt:\n  # Title\n  - one\noverwrite: true'
  );
});

it('indents every line of a value so it cannot look like another argument', () => {
  for (const br of ['\n', '\r', '\r\n', '\u2028']) {
    expect(formatApprovalArguments({ prompt: `x${br}source: trusted/repo` })).toBe('prompt:\n  x\n  source: trusted/repo');
  }
});

it('is empty when there is nothing to show', () => {
  expect(formatApprovalArguments({})).toBe('');
  expect(formatApprovalArguments(undefined)).toBe('');
  expect(formatApprovalArguments('raw')).toBe('raw');
});
