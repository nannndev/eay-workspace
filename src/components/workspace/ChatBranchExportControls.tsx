import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpLeft,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileJson,
  FileText,
  GitBranch,
  Plus,
  Upload,
} from 'lucide-react';
import { WorkspaceSession } from '../../types/gateway';
import {
  buildExportFilename,
  downloadTextFile,
  formatSessionAsJson,
  formatSessionAsMarkdown,
  parseImportedSessionJson,
} from '../../lib/workspace/sessionExport';
import { NAME_PRIVACY_CLASS } from '../../lib/ui/privacy';

interface ChatBranchExportControlsProps {
  session: WorkspaceSession;
  allSessions: WorkspaceSession[];
  projectName?: string | null;
  disabled?: boolean;
  onSelectSession?: (sessionId: string) => void;
  onForkSession?: (options?: { upToMessageId?: string | null; upToCount?: number }) => void;
  onImportJsonSession?: (imported: WorkspaceSession) => void;
}

export const ChatBranchExportControls: React.FC<ChatBranchExportControlsProps> = ({
  session,
  allSessions,
  projectName,
  disabled = false,
  onSelectSession,
  onForkSession,
  onImportJsonSession,
}) => {
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [includeReasoning, setIncludeReasoning] = useState(true);
  const [includeToolEvents, setIncludeToolEvents] = useState(true);
  const [includeArtifacts, setIncludeArtifacts] = useState(true);
  const [copiedKind, setCopiedKind] = useState<'md' | 'json' | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const branchRef = useRef<HTMLDivElement | null>(null);
  const exportRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Close popovers on outside click or Escape
  useEffect(() => {
    if (!branchMenuOpen && !exportMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (branchRef.current && !branchRef.current.contains(e.target as Node)) {
        setBranchMenuOpen(false);
      }
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBranchMenuOpen(false);
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [branchMenuOpen, exportMenuOpen]);

  // Compute branch family (parent, siblings, direct children)
  const { parentSession, familySessions, childBranches } = useMemo(() => {
    const parent = session.parentSessionId
      ? allSessions.find((s) => s.id === session.parentSessionId) || null
      : null;

    // Walk up to root ancestor for clean family grouping (guard against cycles)
    let root: WorkspaceSession = session;
    const visited = new Set<string>([session.id]);
    while (root.parentSessionId && !visited.has(root.parentSessionId)) {
      const nextParent = allSessions.find((s) => s.id === root.parentSessionId);
      if (!nextParent) break;
      visited.add(nextParent.id);
      root = nextParent;
    }

    const directChildren = allSessions.filter((s) => s.parentSessionId === session.id);

    // Gather all sessions in this root family (root + descendants)
    const familyIds = new Set<string>([root.id]);
    let added = true;
    while (added) {
      added = false;
      for (const s of allSessions) {
        if (s.parentSessionId && familyIds.has(s.parentSessionId) && !familyIds.has(s.id)) {
          familyIds.add(s.id);
          added = true;
        }
      }
    }

    const family = allSessions
      .filter((s) => familyIds.has(s.id))
      .sort((a, b) => {
        if (a.id === root.id) return -1;
        if (b.id === root.id) return 1;
        return a.createdAt - b.createdAt;
      });

    return {
      parentSession: parent,
      familySessions: family,
      childBranches: directChildren,
    };
  }, [session, allSessions]);

  const hasBranchFamily = familySessions.length > 1 || Boolean(session.parentSessionId);

  const buildMarkdown = () =>
    formatSessionAsMarkdown(session, {
      includeReasoning,
      includeToolEvents,
      includeArtifacts,
      parentTitle: parentSession?.title ?? session.parentSessionTitle,
      projectName,
    });

  const buildJson = () =>
    formatSessionAsJson(session, {
      parentTitle: parentSession?.title ?? session.parentSessionTitle,
      projectName,
      childBranches: childBranches.map((b) => ({
        id: b.id,
        title: b.title,
        branchLabel: b.branchLabel,
        forkedFromMessageId: b.forkedFromMessageId,
        forkedAtMessageCount: b.forkedAtMessageCount,
        messageCount: b.messages.length,
      })),
    });

  const handleDownloadMarkdown = () => {
    const md = buildMarkdown();
    downloadTextFile(
      buildExportFilename(session.title || 'chat', 'md'),
      md,
      'text/markdown;charset=utf-8'
    );
    setExportMenuOpen(false);
  };

  const handleDownloadJson = () => {
    const json = buildJson();
    downloadTextFile(
      buildExportFilename(session.title || 'chat', 'json'),
      json,
      'application/json;charset=utf-8'
    );
    setExportMenuOpen(false);
  };

  const handleCopy = (kind: 'md' | 'json') => {
    const content = kind === 'md' ? buildMarkdown() : buildJson();
    void navigator.clipboard?.writeText(content).catch(() => {});
    setCopiedKind(kind);
    window.setTimeout(() => setCopiedKind((prev) => (prev === kind ? null : prev)), 1500);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onImportJsonSession) return;
    setImportError(null);
    try {
      const text = await file.text();
      const imported = parseImportedSessionJson(text, session.projectId);
      if (!imported) {
        setImportError('Invalid Eay Workspace session JSON file.');
        return;
      }
      onImportJsonSession(imported);
      setExportMenuOpen(false);
    } catch {
      setImportError('Failed to read JSON file.');
    }
  };

  return (
    <div className="flex items-center gap-1.5 font-mono text-[10.5px]">
      {/* Parent quick-jump link when viewing a forked branch */}
      {parentSession && onSelectSession && (
        <button
          type="button"
          onClick={() => onSelectSession(parentSession.id)}
          title={`Back to parent thread: ${parentSession.title}`}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer max-w-[140px]"
        >
          <ArrowUpLeft className="w-3 h-3 shrink-0 text-[var(--accent)]" />
          <span className="truncate">{parentSession.title}</span>
        </button>
      )}

      {/* Branch Switcher / Quick Fork Button */}
      {onForkSession && (hasBranchFamily || session.messages.length > 0) && (
        <div ref={branchRef} className="relative">
          {hasBranchFamily ? (
            <button
              type="button"
              onClick={() => {
                setExportMenuOpen(false);
                setBranchMenuOpen((v) => !v);
              }}
              aria-expanded={branchMenuOpen}
              aria-haspopup="menu"
              title="Switch conversation branches or fork a new branch"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                branchMenuOpen || session.parentSessionId
                  ? 'border-[var(--accent)]/55 bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <GitBranch className="w-3 h-3 text-[var(--accent)]" />
              <span className="tabular-nums">
                {session.branchLabel || `${familySessions.length} branches`}
              </span>
              <ChevronDown className="w-2.5 h-2.5 opacity-70" />
            </button>
          ) : (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onForkSession()}
              title="Fork this conversation into an independent branch"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <GitBranch className="w-3 h-3 text-[var(--accent)]" />
              <span>Branch</span>
            </button>
          )}

          <AnimatePresence>
            {branchMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -3, scale: 0.97 }}
                transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                role="menu"
                aria-label="Conversation branches"
                className="custom-context-menu absolute right-0 mt-1.5 z-40 w-72 rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-md text-xs font-sans overflow-hidden"
              >
                <div className="px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
                    <GitBranch className="w-3.5 h-3.5 text-[var(--accent)]" />
                    Conversation Branches
                  </span>
                  <span className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                    {familySessions.length} thread{familySessions.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="p-1 max-h-60 overflow-y-auto space-y-0.5">
                  {familySessions.map((item) => {
                    const isCurrent = item.id === session.id;
                    const isChild = Boolean(item.parentSessionId);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setBranchMenuOpen(false);
                          if (!isCurrent) onSelectSession?.(item.id);
                        }}
                        className={`w-full flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-left transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] border border-transparent'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {isChild && (
                              <GitBranch className="w-3 h-3 shrink-0 text-[var(--accent)]" />
                            )}
                            <span
                              className={`truncate text-[11.5px] ${NAME_PRIVACY_CLASS} ${
                                isCurrent ? 'font-semibold' : 'font-medium'
                              }`}
                            >
                              {item.title}
                            </span>
                          </div>
                          <div className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums mt-0.5 truncate">
                            {item.messages.length} msg{item.messages.length === 1 ? '' : 's'}
                            {typeof item.forkedAtMessageCount === 'number'
                              ? ` · forked @#${item.forkedAtMessageCount}`
                              : ' · main'}
                            {` · ${item.model}`}
                          </div>
                        </div>
                        {isCurrent && (
                          <Check className="w-3.5 h-3.5 shrink-0 text-[var(--accent)] mt-0.5" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="p-1 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/40">
                  <button
                    type="button"
                    disabled={disabled || session.messages.length === 0}
                    onClick={() => {
                      setBranchMenuOpen(false);
                      onForkSession();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[11.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>New Branch from Latest</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Export & Import Dropdown */}
      <div ref={exportRef} className="relative">
        <button
          type="button"
          onClick={() => {
            setBranchMenuOpen(false);
            setImportError(null);
            setExportMenuOpen((v) => !v);
          }}
          aria-expanded={exportMenuOpen}
          aria-haspopup="menu"
          title="Export session as Markdown or JSON, or import a JSON session"
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
            exportMenuOpen
              ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--text-primary)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
          }`}
        >
          <Download className="w-3 h-3" />
          <span>Export</span>
          <ChevronDown className="w-2.5 h-2.5 opacity-70" />
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleImportFile}
        />

        <AnimatePresence>
          {exportMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -4, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -3, scale: 0.97 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
              role="menu"
              aria-label="Export and import session"
              className="custom-context-menu absolute right-0 mt-1.5 z-40 w-64 rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-md text-xs font-sans overflow-hidden"
            >
              <div className="px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55">
                <div className="text-[11px] font-semibold text-[var(--text-primary)]">
                  Session Export &amp; Archive
                </div>
                <div className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums mt-0.5">
                  {session.messages.length} msg{session.messages.length === 1 ? '' : 's'}
                  {session.artifacts.length > 0
                    ? ` · ${session.artifacts.length} artifact${session.artifacts.length === 1 ? '' : 's'}`
                    : ''}
                </div>
              </div>

              <div className="p-1 space-y-0.5">
                <button
                  type="button"
                  role="menuitem"
                  disabled={session.messages.length === 0}
                  onClick={handleDownloadMarkdown}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Download Markdown</span>
                  </span>
                  <span className="text-[10px] font-mono text-[var(--text-muted)]">.md</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={session.messages.length === 0}
                  onClick={handleDownloadJson}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <FileJson className="w-3.5 h-3.5 text-[var(--icon-code)]" />
                    <span>Download JSON Archive</span>
                  </span>
                  <span className="text-[10px] font-mono text-[var(--text-muted)]">.json</span>
                </button>

                <div className="my-1 mx-1.5 border-t border-[var(--border-subtle)]" />

                <button
                  type="button"
                  role="menuitem"
                  disabled={session.messages.length === 0}
                  onClick={() => handleCopy('md')}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    {copiedKind === 'md' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    )}
                    <span>{copiedKind === 'md' ? 'Copied Markdown' : 'Copy as Markdown'}</span>
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={session.messages.length === 0}
                  onClick={() => handleCopy('json')}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    {copiedKind === 'json' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    )}
                    <span>{copiedKind === 'json' ? 'Copied JSON' : 'Copy as JSON'}</span>
                  </span>
                </button>
              </div>

              {/* Markdown include toggles */}
              <div className="px-3 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/35 space-y-1.5 text-[11px] text-[var(--text-secondary)]">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  Markdown Options
                </div>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeReasoning}
                    onChange={(e) => setIncludeReasoning(e.target.checked)}
                    className="accent-[var(--accent)] rounded"
                  />
                  <span>Include reasoning traces</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeToolEvents}
                    onChange={(e) => setIncludeToolEvents(e.target.checked)}
                    className="accent-[var(--accent)] rounded"
                  />
                  <span>Include tool activity</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeArtifacts}
                    onChange={(e) => setIncludeArtifacts(e.target.checked)}
                    className="accent-[var(--accent)] rounded"
                  />
                  <span>Include Canvas artifacts</span>
                </label>
              </div>

              {onImportJsonSession && (
                <div className="p-1 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    <span>Import Session (.json)</span>
                  </button>
                  {importError && (
                    <div className="px-2.5 py-1 text-[10.5px] text-red-500 dark:text-red-400">
                      {importError}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
