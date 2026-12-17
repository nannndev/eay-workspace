import { describe, expect, it } from 'vitest';
import { buildFinalSummaryPrompt } from './finalSummary';

describe('buildFinalSummaryPrompt', () => {
  it('includes the end of a long reasoning trace and the tools already called', () => {
    const reasoning = `${'a'.repeat(7000)}CONCLUSION`;
    const prompt = buildFinalSummaryPrompt({
      reasoning,
      toolEvents: [
        { phase: 'calling_tool', tool: 'bash' },
        { phase: 'failover', message: 'trying next' },
      ],
    });
    expect(prompt).toContain('Do not spend this reply on more reasoning.');
    expect(prompt).toContain('Tools already called: bash.');
    expect(prompt).toContain('CONCLUSION');
    expect(prompt).not.toContain('a'.repeat(7000));
    expect(prompt.length).toBeLessThan(7000);
  });
});
