import { describe, expect, it } from 'vitest';
import { buildAssistantMessages, latestAssistantThread, newAssistantThread, uiContextMessage } from './assistantThread';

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
    expect(latestAssistantThread([{ id: 'c', messages: [] }])).toBeNull();
  });
});
