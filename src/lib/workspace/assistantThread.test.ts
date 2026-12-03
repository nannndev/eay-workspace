import { describe, expect, it } from 'vitest';
import {
  buildAssistantMessages,
  buildAssistantQuickPrompts,
  deriveAssistantTitle,
  extractAssistantRunSteps,
  latestAssistantThread,
  newAssistantThread,
  sortAssistantThreads,
  uiContextMessage,
} from './assistantThread';

const ctx = {
  page: 'skills',
  projectId: 'prj_1',
  projectName: 'Alpha',
  theme: 'deep-obsidian',
  themes: [
    { id: 'deep-obsidian', name: 'Deep Obsidian' },
    { id: 'custom-ocean', name: 'Ocean' },
  ],
};

describe('assistantThread', () => {
  it('describes the UI so the assistant can pick valid themes and projects', () => {
    const text = uiContextMessage(ctx);
    expect(text).toContain('Page: skills');
    expect(text).toContain('Alpha (prj_1)');
    expect(text).toContain('custom-ocean (Ocean)');
    expect(uiContextMessage({ ...ctx, projectId: null })).toContain('Active project: none');
  });

  it('sends the context first and only the recent turns', () => {
    const thread = newAssistantThread(1);
    thread.messages = Array.from({ length: 40 }, (_, i) => ({ id: String(i), role: i % 2 ? 'assistant' : 'user', content: `m${i}`, createdAt: i }));
    const msgs = buildAssistantMessages(thread, ctx, 30);
    expect(msgs[0].role).toBe('system');
    expect(msgs).toHaveLength(31);
    expect(msgs[1].content).toBe('m10');
  });

  it('picks the newest stored assistant thread and ignores normal sessions', () => {
    const sessions = [
      { id: 'a', kind: 'assistant', messages: [], updatedAt: 1 },
      { id: 'b', kind: 'assistant', messages: [], updatedAt: 5 },
      { id: 'c', messages: [], updatedAt: 9 },
    ];
    expect(latestAssistantThread(sessions)?.id).toBe('b');
    expect(sortAssistantThreads(sessions).map((t) => t.id)).toEqual(['b', 'a']);
    expect(latestAssistantThread([{ id: 'c', messages: [] }])).toBeNull();
  });

  it('derives clean titles and context-aware quick prompts', () => {
    expect(deriveAssistantTitle('  switch   theme to paper  ')).toBe('switch theme to paper');
    expect(deriveAssistantTitle('x'.repeat(80)).endsWith('…')).toBe(true);

    const prompts = buildAssistantQuickPrompts(ctx);
    expect(prompts).toHaveLength(4);
    expect(prompts[0].label).toContain('Alpha');
    expect(prompts.some((p) => p.label.includes('Ocean'))).toBe(true);
  });

  it('extracts chronological tool calls and ui_action steps for an active run', () => {
    const steps = extractAssistantRunSteps(
      [
        { id: 'e3', run_id: 'run-1', phase: 'ui_action', meta: { ui: { kind: 'set_theme', theme: 'paper-studio' } } },
        { id: 'e2', run_id: 'run-1', phase: 'tool_done', tool: 'mcp__eay_control__set_theme', message: 'Applied' },
        { id: 'e1', run_id: 'run-1', phase: 'tool_start', tool: 'mcp__eay_control__set_theme' },
        { id: 'e0', run_id: 'other-run', phase: 'tool_start', tool: 'mcp__eay_control__ignored' },
      ],
      'run-1'
    );
    expect(steps).toHaveLength(2);
    expect(steps[0]).toMatchObject({ label: 'set theme', status: 'done', kind: 'tool' });
    expect(steps[1]).toMatchObject({ label: 'set theme', detail: 'paper-studio', kind: 'ui_action' });
  });
});
