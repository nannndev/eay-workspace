import { useMemo, useRef } from 'react';
import { WorkspaceSession } from '../../types/gateway';
import { useProjectTasks } from '../tasks/useProjectTasks';

/** Project tasks linked to a chat session (direct run match or @KEY / [KEY] mentions), max 6. */
export function useChatSessionPaneLinkedTasks({
  session,
  isStreaming,
}: {
  session: WorkspaceSession;
  isStreaming: boolean;
}) {
  const { tasks: projectTasks } = useProjectTasks(session.projectId);

  // Freeze task-reference full-thread scan while streaming tokens; refreshes when turn count changes or stream finishes
  const linkedTasksCacheRef = useRef<typeof projectTasks>([]);
  const linkedTasks = useMemo(() => {
    if (!session.projectId || projectTasks.length === 0) {
      linkedTasksCacheRef.current = [];
      return [];
    }
    if (isStreaming && linkedTasksCacheRef.current.length > 0) {
      return linkedTasksCacheRef.current;
    }
    const seen = new Set<string>();
    const result: typeof projectTasks = [];
    // 1. Direct task run session match
    for (const t of projectTasks) {
      if (t.session_id === session.id) {
        seen.add(t.id);
        result.push(t);
      }
    }
    // 2. Tasks mentioned in session title or completed messages (@KEY or [KEY])
    const scanMessages = isStreaming ? session.messages.slice(0, -1) : session.messages;
    const haystack = [
      session.title || '',
      ...scanMessages.map((m) => m.content || ''),
    ].join('\n');
    for (const t of projectTasks) {
      if (seen.has(t.id)) continue;
      if (haystack.includes(`@${t.key}`) || haystack.includes(`[${t.key}]`)) {
        seen.add(t.id);
        result.push(t);
      }
    }
    const sliced = result.slice(0, 6);
    linkedTasksCacheRef.current = sliced;
    return sliced;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id, session.projectId, session.title, session.messages.length, isStreaming, projectTasks]);

  return linkedTasks;
}
