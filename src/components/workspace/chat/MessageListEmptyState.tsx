import { motion } from 'motion/react';
import { BookOpen, Code2 } from 'lucide-react';
import { CanvasArtifact, WorkspaceSession } from '../../../types/gateway';
import { EayLogo } from '../../ui/EayLogo';
import { AgentCharacterAvatar } from '../../agents/AgentCharacterAvatar';
import { MODE_STARTERS } from '../../../lib/workspace/messageListStartersData';

export interface MessageListEmptyStateProps {
  session: WorkspaceSession;
  isTerminal: boolean;
  isCompactPane: boolean;
  isMediumPane: boolean;
  onPickStarter: (prompt: string) => void;
  onOpenArtifact: (art: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onRunLocalDemo: () => void;
}

/** Empty-session hero: mode headline, starter prompts and quick canvas launchers. */
export function MessageListEmptyState({
  session,
  isTerminal,
  isCompactPane,
  isMediumPane,
  onPickStarter,
  onOpenArtifact: handleOpenArtifact,
  onRunLocalDemo: handleRunLocalCanvasDemo,
}: MessageListEmptyStateProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className={
        isCompactPane
          ? 'pt-2 pb-3 space-y-4'
          : isMediumPane
            ? 'pt-5 pb-4 space-y-5'
            : 'pt-10 pb-6 space-y-8'
      }
    >
      <div className={isCompactPane ? 'space-y-2' : 'space-y-3'}>
        <div className="flex items-center gap-2.5 min-w-0">
          {session.model.toLowerCase().startsWith('agent/') ? (
            <AgentCharacterAvatar
              agentName={session.model}
              mood="idle"
              variant="stage"
              size={isCompactPane ? 32 : isMediumPane ? 40 : 48}
              isTerminal={isTerminal}
            />
          ) : (
            <EayLogo
              size={isCompactPane ? 32 : isMediumPane ? 40 : 48}
              terminal={isTerminal}
              ambient
              className="shrink-0 cursor-pointer transition-transform duration-200 hover:scale-105"
            />
          )}
          <div
            className={`${
              isCompactPane ? 'text-[11px] truncate' : 'text-xs'
            } font-mono text-[var(--text-muted)] min-w-0`}
          >
            {isTerminal
              ? `eay-shell · ${session.mode} · ${session.model}`
              : session.mode === 'vibe'
                ? 'Vibe Coding · Code & Live Preview'
                : session.mode === 'research'
                  ? 'Research Studio · Deep Reasoning & Synthesis'
                  : session.mode === 'writing'
                    ? 'Writing Desk · Structured Markdown'
                    : 'General Workspace · Multi-Model Routing'}
          </div>
        </div>
        <h1
          className={`${
            isCompactPane
              ? 'text-base leading-snug'
              : isMediumPane
                ? 'text-xl leading-tight'
                : 'text-2xl sm:text-3xl'
          } font-semibold tracking-tight text-[var(--text-primary)] m-0 [text-wrap:balance]`}
        >
          {session.mode === 'vibe'
            ? 'Build, iterate, and preview without IDE bloat.'
            : session.mode === 'research'
              ? 'Investigate deeply with transparent reasoning traces.'
              : session.mode === 'writing'
                ? 'Draft specs, briefs, and technical docs with clarity.'
                : 'One fast workspace across every model in eay-gateway.'}
        </h1>
        <p
          className={`${
            isCompactPane ? 'text-xs' : 'text-sm'
          } text-[var(--text-secondary)] max-w-xl m-0 leading-relaxed break-words`}
        >
          Routing through{' '}
          <code className="font-mono text-xs text-[var(--text-primary)]">
            {session.model}
          </code>
          {session.projectId ? ` · project ${session.projectId}` : ''}
          {session.teamId ? ` · team ${session.teamId}` : ''}
          {session.reasoningEffort !== 'off'
            ? ` · reasoning ${session.reasoningEffort}`
            : ''}
          .
        </p>
      </div>

      {/* Starters: one-line chips in split panes, cards otherwise */}
      {isCompactPane || isMediumPane ? (
        <div className="flex flex-wrap gap-1.5">
          {MODE_STARTERS[session.mode].map((item, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onPickStarter(item.prompt)}
              title={item.prompt}
              className="max-w-full truncate px-2.5 py-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              {item.title}
            </button>
          ))}
        </div>
      ) : (
        <div
          className={
            isCompactPane || isMediumPane
              ? 'grid grid-cols-1 gap-2'
              : 'grid grid-cols-1 sm:grid-cols-3 gap-3'
          }
        >
          {MODE_STARTERS[session.mode].map((item, i) => (
            <motion.button
              key={i}
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.99 }}
              transition={{ duration: 0.14 }}
              onClick={() => onPickStarter(item.prompt)}
              className={`text-left ${
                isCompactPane
                  ? 'p-2.5 gap-1.5'
                  : isMediumPane
                    ? 'p-3 gap-2'
                    : 'p-4 gap-3'
              } rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] transition-colors flex flex-col justify-between cursor-pointer`}
            >
              <div className="min-w-0">
                <div
                  className={`${
                    isCompactPane ? 'text-xs' : 'text-sm'
                  } font-medium text-[var(--text-primary)] leading-snug`}
                >
                  {item.title}
                </div>
                <p
                  className={`mt-1 ${
                    isCompactPane ? 'text-[11px] line-clamp-1' : 'text-xs line-clamp-2'
                  } text-[var(--text-muted)] m-0 leading-relaxed`}
                >
                  {item.prompt}
                </p>
              </div>
              {!isCompactPane && (
                <div className="text-[11px] font-mono text-[var(--text-muted)]">
                  {item.meta}
                </div>
              )}
            </motion.button>
          ))}
        </div>
      )}

      {/* Quick canvas launcher */}
      <div
        className={`flex flex-wrap items-center ${
          isCompactPane ? 'gap-1.5 pt-1 text-[11px]' : 'gap-3 pt-2 text-xs'
        } text-[var(--text-muted)]`}
      >
        <button
          type="button"
          onClick={handleRunLocalCanvasDemo}
          className={`inline-flex items-center gap-1.5 ${
            isCompactPane ? 'px-2.5 py-1' : 'px-3 py-1.5'
          } rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer`}
        >
          <Code2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Open Sample HTML Canvas</span>
        </button>
        <button
          type="button"
          onClick={() => {
            handleOpenArtifact({
              title: 'research-brief.md',
              language: 'markdown',
              kind: 'markdown',
              content:
                '# Research Brief\n\n## Hypothesis\n\n## Evidence & Findings\n- \n\n## Next Steps\n',
            });
          }}
          className={`inline-flex items-center gap-1.5 ${
            isCompactPane ? 'px-2.5 py-1' : 'px-3 py-1.5'
          } rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer`}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Open Research Scratchpad</span>
        </button>
      </div>
    </motion.div>
  );
}
