import React, { Suspense, lazy } from 'react';
import { GatewayConfig, GatewayHealth } from '../../../types/gateway';
import { useChatSessionPaneState } from '../../../hooks/workspace/useChatSessionPaneState';
import { useChatSessionPaneRunState } from '../../../hooks/workspace/useChatSessionPaneRunState';

const RequestInspectorModal = lazy(() =>
  import('./RequestInspectorModal').then((m) => ({ default: m.RequestInspectorModal }))
);
const MediaStudioModal = lazy(() =>
  import('../MediaStudioModal').then((m) => ({ default: m.MediaStudioModal }))
);

type ChatSessionPaneState = ReturnType<typeof useChatSessionPaneState>;

interface ChatSessionPaneModalsProps {
  inspectOpen: boolean;
  setInspectOpen: ChatSessionPaneState['setInspectOpen'];
  requestPreview: ReturnType<typeof useChatSessionPaneRunState>['requestPreview'];
  mediaStudio: ChatSessionPaneState['mediaStudio'];
  setMediaStudio: ChatSessionPaneState['setMediaStudio'];
  config: GatewayConfig;
  health: GatewayHealth;
  setInput: ChatSessionPaneState['setInput'];
  textareaRef: ChatSessionPaneState['textareaRef'];
}

/** Lazily loaded Request Inspector and Media Studio modals of a chat pane. */
export const ChatSessionPaneModals: React.FC<ChatSessionPaneModalsProps> = ({
  inspectOpen,
  setInspectOpen,
  requestPreview,
  mediaStudio,
  setMediaStudio,
  config,
  health,
  setInput,
  textareaRef,
}) => (
  <>
    {/* Request Inspector Modal */}
    {inspectOpen && requestPreview && (
      <Suspense fallback={null}>
        <RequestInspectorModal
          isOpen={inspectOpen}
          onClose={() => setInspectOpen(false)}
          requestPreview={requestPreview}
        />
      </Suspense>
    )}

    {/* Media & Multi-Protocol Studio Modal */}
    {mediaStudio.open && (
      <Suspense fallback={null}>
        <MediaStudioModal
          isOpen={mediaStudio.open}
          initialTab={mediaStudio.tab}
          initialText={mediaStudio.text}
          config={config}
          isConnected={health.status === 'ok'}
          onClose={() => setMediaStudio((prev) => ({ ...prev, open: false }))}
          onInsertText={(text) => {
            setInput((prev) => (prev ? `${prev}\n${text}` : text));
            textareaRef.current?.focus();
          }}
        />
      </Suspense>
    )}
  </>
);
