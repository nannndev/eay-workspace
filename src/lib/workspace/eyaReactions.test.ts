import { describe, expect, it } from 'vitest';
import {
  analyzeChatSentiment,
  detectChatGesture,
  detectStreamEventReaction,
  reactionForSentiment,
} from './eyaReactions';

describe('detectChatGesture', () => {
  it('maps chat keywords to context-sensitive gestures like idea lightbulb and cool sunglasses', () => {
    expect(detectChatGesture('I have a bright idea for this panel')).toBe('idea');
    expect(detectChatGesture('Whoa that animation looks super cool!')).toBe('cool');
    expect(detectChatGesture('Thank you so much, love how cozy this feels')).toBe('love');
    expect(detectChatGesture('Put on some chill lofi music')).toBe('music');
    expect(detectChatGesture('Time for a quick latte coffee break')).toBe('coffee');
    expect(detectChatGesture('Pure wizard magic!')).toBe('spark');
    expect(detectChatGesture('Just checking the files in src')).toBeNull();
  });

  it('picks the latest matched keyword when multiple gestures appear in a streaming reply', () => {
    expect(detectChatGesture('That is a great idea, and it looks really cool!')).toBe('cool');
    expect(detectChatGesture('Very cool setup — here is another idea to try.')).toBe('idea');
  });
});

describe('analyzeChatSentiment & reactionForSentiment', () => {
  it('detects error and warning chat sentiment and maps to wince', () => {
    expect(analyzeChatSentiment('Error: unable to connect to gateway')).toBe('error');
    expect(reactionForSentiment('error')).toBe('wince');

    expect(analyzeChatSentiment('Sorry, that setting is deprecated.')).toBe('warning');
    expect(reactionForSentiment('warning')).toBe('wince');
  });

  it('detects approval/confirmation sentiment and maps to nod', () => {
    expect(analyzeChatSentiment('Approved and switched to Paper Studio theme.')).toBe('approval');
    expect(reactionForSentiment('approval')).toBe('nod');
  });

  it('detects celebratory success sentiment and maps to celebrate', () => {
    expect(analyzeChatSentiment('All set! Everything passed cleanly.')).toBe('positive');
    expect(reactionForSentiment('positive')).toBe('celebrate');
  });

  it('detects clarifying questions and maps to curious', () => {
    expect(analyzeChatSentiment('Which project would you like me to inspect?')).toBe('curious');
    expect(reactionForSentiment('curious')).toBe('curious');
  });

  it('returns neutral / null for plain informational text', () => {
    expect(analyzeChatSentiment('There are 3 projects configured.')).toBe('neutral');
    expect(reactionForSentiment('neutral')).toBeNull();
  });
});

describe('detectStreamEventReaction', () => {
  it('returns wince on tool/stream error events', () => {
    expect(
      detectStreamEventReaction({
        id: 'e1',
        phase: 'calling_tool',
        meta: { output_preview: 'MCP error: permission denied' },
      })
    ).toBe('wince');
    expect(detectStreamEventReaction({ id: 'e2', phase: 'tool_error' })).toBe('wince');
    expect(detectStreamEventReaction({ id: 'e3', phase: 'approval_denied' })).toBe('wince');
  });

  it('returns nod on ui_action or approved events', () => {
    expect(detectStreamEventReaction({ id: 'e4', phase: 'ui_action' })).toBe('nod');
    expect(detectStreamEventReaction({ id: 'e5', phase: 'approval_granted' })).toBe('nod');
  });

  it('returns curious on approval_required events', () => {
    expect(detectStreamEventReaction({ id: 'e6', phase: 'waiting_approval' })).toBe('curious');
  });
});
