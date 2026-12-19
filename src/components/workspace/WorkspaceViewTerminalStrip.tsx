import React, { Suspense, lazy } from 'react';
import { Terminal } from 'lucide-react';
import { GatewayConfig, WorkspaceSession } from '../../types/gateway';
import { ProjectWorkspaceFilesController } from '../../hooks/files/useProjectWorkspaceFiles';

const IntegratedTerminalDrawer = lazy(() =>
  import('./terminal/IntegratedTerminalDrawer').then((m) => ({
    default: m.IntegratedTerminalDrawer,
  }))
);

interface WorkspaceViewTerminalStripProps {
  session: WorkspaceSession;
  config: GatewayConfig;
  workspaceFiles?: ProjectWorkspaceFilesController;
  terminalOpen: boolean;
  setTerminalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  focusChatTabForPrompt: () => void;
  setLocalPendingPrompt: React.Dispatch<
    React.SetStateAction<{ id: number; prompt: string } | null>
  >;
}

export const WorkspaceViewTerminalStrip: React.FC<WorkspaceViewTerminalStripProps> = ({
  session,
  config,
  workspaceFiles,
  terminalOpen,
  setTerminalOpen,
  focusChatTabForPrompt,
  setLocalPendingPrompt,
}) => (
  <>
    {/* Bottom Integrated Terminal Toggle Strip & Drawer */}
    {session.projectId && (
      <>
        {!terminalOpen ? (
          <div className="shrink-0 h-7 px-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={() => setTerminalOpen(true)}
              title="Open Integrated Terminal (Ctrl+`)"
              className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-mono transition-colors cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5 text-emerald-500" />
              <span>Terminal</span>
              <kbd className="px-1 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[9.5px] text-[var(--text-muted)]">
                Ctrl+`
              </kbd>
            </button>
            {workspaceFiles?.gitMeta?.branch && (
              <span className="font-mono text-[10.5px] text-[var(--text-muted)] truncate">
                {workspaceFiles.gitMeta.branch}
                {workspaceFiles.mergedChanges.length > 0
                  ? ` · ${workspaceFiles.mergedChanges.length} change${
                      workspaceFiles.mergedChanges.length === 1 ? '' : 's'
                    }`
                  : ' · clean'}
              </span>
            )}
          </div>
        ) : (
          <Suspense
            fallback={
              <div className="h-[260px] shrink-0 border-t border-[var(--border-strong)] bg-[var(--bg-code)] flex items-center justify-center text-xs font-mono text-[var(--text-muted)]">
                Loading Terminal…
              </div>
            }
          >
            <IntegratedTerminalDrawer
              config={config}
              projectId={session.projectId}
              projectName={workspaceFiles?.displayTitle}
              hasGatewayRoot={workspaceFiles?.hasGatewayRoot}
              onClose={() => setTerminalOpen(false)}
              onSendToChat={(prompt) => {
                focusChatTabForPrompt();
                setLocalPendingPrompt({ id: Date.now(), prompt });
              }}
              onCommandComplete={() => {
                workspaceFiles?.refreshAll();
              }}
            />
          </Suspense>
        )}
      </>
    )}
  </>
);
