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
        { id: 'run-1', run_id: 'run-1', phase: 'calling_tool', tool: 'mcp__eay_control__toggle_skill', ts: 5, meta: { duration_ms: 3, output_preview: 'Error: `name` is required' } },
        { id: 'run-1', run_id: 'run-1', phase: 'calling_tool', tool: 'mcp__eay_control__toggle_skill', ts: 4 },
        { id: 'run-1', run_id: 'run-1', phase: 'ui_action', ts: 3, meta: { ui: { kind: 'set_theme', theme: 'paper-studio' } } },
        { id: 'run-1', run_id: 'run-1', phase: 'calling_tool', tool: 'mcp__eay_control__set_theme', ts: 2, message: 'Applied', meta: { duration_ms: 4, output_preview: '{"ok":true}' } },
        { id: 'run-1', run_id: 'run-1', phase: 'calling_tool', tool: 'mcp__eay_control__set_theme', ts: 1 },
        { id: 'other-run', run_id: 'other-run', phase: 'calling_tool', tool: 'mcp__eay_control__ignored', ts: 0 },
      ],
      'run-1'
    );
    expect(steps).toHaveLength(3);
    expect(steps[0]).toMatchObject({ label: 'set theme', status: 'done', kind: 'tool', detail: 'Applied' });
    expect(steps[1]).toMatchObject({ label: 'set theme', detail: 'paper-studio', kind: 'ui_action' });
    expect(steps[2]).toMatchObject({ label: 'toggle skill', status: 'error', kind: 'tool' });
  });

  it('keeps eay_skills tool calls with a clean label', () => {
    const steps = extractAssistantRunSteps(
      [
        { id: 'run-1', run_id: 'run-1', phase: 'ui_action', ts: 3, meta: { ui: { kind: 'reload_data', what: 'skills' } } },
        { id: 'run-1', run_id: 'run-1', phase: 'calling_tool', tool: 'mcp__eay_skills__install_skill', ts: 2, meta: { duration_ms: 3, output_preview: '{"ok":true}' } },
        { id: 'run-1', run_id: 'run-1', phase: 'calling_tool', tool: 'mcp__eay_skills__install_skill', ts: 1 },
      ],
      'run-1'
    );
    expect(steps).toHaveLength(2);
    expect(steps[0]).toMatchObject({ label: 'install skill', status: 'done', kind: 'tool' });
    expect(steps[1]).toMatchObject({ label: 'reload data', kind: 'ui_action' });
  });
});
