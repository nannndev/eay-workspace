import { describe, expect, it } from 'vitest';
import {
  flattenSubagents,
  humanizeToolName,
  phaseLabel,
  summarizeMessage,
} from './liveRunActivityPanelText';

describe('liveRunActivityPanelText', () => {
  it('humanizes MCP tool ids', () => {
    expect(humanizeToolName('mcp__project__run_command')).toBe('Running command');
    expect(humanizeToolName('mcp__srv__do_thing')).toBe('Do thing');
  });

  it('labels phases and falls back to spaced text', () => {
    expect(phaseLabel('calling_tool')).toBe('Running tool');
    expect(phaseLabel('some_new_phase')).toBe('some new phase');
  });

  it('summarizes events by meta, tool, then message', () => {
    expect(summarizeMessage({ phase: 'calling_tool', meta: { action: 'Edited', file: 'a.ts' } })).toBe(
      'Edited a.ts'
    );
    expect(summarizeMessage({ phase: 'calling_tool', tool: 'read_file' })).toBe('Reading file');
    expect(summarizeMessage({ phase: 'thinking', message: 'Calling tool `web_search` now' })).toBe(
      'Searching web'
    );
    expect(summarizeMessage({ phase: 'routing', model: 'gpt' })).toBe('Routing · gpt');
  });

  it('flattens nested subagents with depth', () => {
    const flat = flattenSubagents([{ id: 'a', children: [{ id: 'b' }] }, { id: 'c' }]);
    expect(flat.map(({ run, depth }) => `${run.id}:${depth}`)).toEqual(['a:0', 'b:1', 'c:0']);
  });
});
