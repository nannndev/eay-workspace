import { useEffect, useRef } from 'react';
import { WorkspaceMessage } from '../../types/gateway';
import { AgentSoundStyle } from '../../types/theme';
import { playAgentClick, playAgentPing } from '../../lib/audio/soundEffects';

interface UseChatSoundEffectsOptions {
  sessionId: string;
  messages: WorkspaceMessage[];
  enabled: boolean;
  soundStyle: AgentSoundStyle;
}

function hasAssistantResponse(msg: WorkspaceMessage): boolean {
  return (
    msg.role === 'assistant' &&
    (msg.content.trim().length > 0 ||
      msg.durationMs !== undefined ||
      Boolean(msg.error))
  );
}

/**
 * Plays subtle audio cues when new chat messages are sent (click) or when
 * an agent response first appears in the active chat thread (ping / click),
 * staying silent on initial session mount, thread switches, and subsequent stream tokens.
 */
export function useChatSoundEffects({
  sessionId,
  messages,
  enabled,
  soundStyle,
}: UseChatSoundEffectsOptions): void {
  const activeSessionRef = useRef<string | null>(null);
  const seenUserIdsRef = useRef<Set<string>>(new Set());
  const seenAssistantResponseIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (activeSessionRef.current !== sessionId) {
      activeSessionRef.current = sessionId;
      seenUserIdsRef.current = new Set(
        messages.filter((m) => m.role === 'user').map((m) => m.id)
      );
      seenAssistantResponseIdsRef.current = new Set(
        messages.filter(hasAssistantResponse).map((m) => m.id)
      );
      return;
    }

    let hasNewAssistantResponse = false;
    let hasNewUserMessage = false;

    for (const msg of messages) {
      if (msg.role === 'user' && !seenUserIdsRef.current.has(msg.id)) {
        seenUserIdsRef.current.add(msg.id);
        hasNewUserMessage = true;
      } else if (hasAssistantResponse(msg) && !seenAssistantResponseIdsRef.current.has(msg.id)) {
        seenAssistantResponseIdsRef.current.add(msg.id);
        hasNewAssistantResponse = true;
      }
    }

    if (!enabled) return;

    if (hasNewAssistantResponse) {
      if (soundStyle === 'click') {
        playAgentClick();
      } else {
        playAgentPing();
      }
    } else if (hasNewUserMessage) {
      playAgentClick();
    }
  }, [sessionId, messages, enabled, soundStyle]);
}
