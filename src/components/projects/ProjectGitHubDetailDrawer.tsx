import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDot,
  ExternalLink,
  FileCode2,
  GitBranch,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  Loader2,
  MessageSquare,
  Send,
  X,
} from 'lucide-react';
import { GatewayConfig } from '../../types/gateway';
import {
  addProjectGitHubComment,
  getProjectGitHubIssueDetail,
  getProjectGitHubPRDetail,
  ProjectGitHubComment,
  ProjectGitHubLabel,
} from '../../lib/gateway';
import { gwKey } from '../../hooks/gateway/gatewayQueries';
import { openExternalUrl } from '../../lib/tauri';
import { MarkdownRenderer } from '../ui/MarkdownRenderer';

export type GitHubDetailSelection =
  | { kind: 'pr'; number: number }
  | { kind: 'issue'; number: number };

interface ProjectGitHubDetailDrawerProps {
  config: GatewayConfig;
  projectId: string;
  repoFullName?: string;
  connected: boolean;
  selection: GitHubDetailSelection | null;
  onClose: () => void;
}

export function formatRelativeTime(iso?: string | null): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 86400 * 30) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export const GitHubLabelChip: React.FC<{ label: ProjectGitHubLabel | string }> = ({ label }) => {
  const name = typeof label === 'string' ? label : label.name;
  const color = typeof label === 'string' ? '' : label.color;
  const hex = /^[0-9a-fA-F]{6}$/.test(color) ? `#${color}` : null;
  return (
    <span
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
      style={
        hex
          ? {
              borderColor: `${hex}55`,
              backgroundColor: `${hex}1A`,
              color: 'var(--text-primary)',
            }
          : undefined
      }
    >
      {hex && <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: hex }} />}
      <span>{name}</span>
    </span>
  );
};

const DiffPatchBlock: React.FC<{ patch: string }> = ({ patch }) => {
  if (!patch) {
    return (
      <div className="px-3 py-2 text-[11px] font-mono text-[var(--text-muted)] italic">
        Binary file or diff omitted by GitHub.
      </div>
    );
  }
  const lines = patch.split('\n');
  return (
    <pre className="m-0 p-0 text-[11px] font-mono leading-relaxed overflow-x-auto bg-[var(--bg-code)]">
      {lines.map((line, i) => {
        const isAdd = line.startsWith('+') && !line.startsWith('+++');
        const isDel = line.startsWith('-') && !line.startsWith('---');
        const isHunk = line.startsWith('@@');
        const cls = isAdd
          ? 'bg-emerald-500/12 text-emerald-400'
          : isDel
            ? 'bg-rose-500/12 text-rose-400'
            : isHunk
              ? 'bg-[var(--accent)]/10 text-[var(--accent)]'
              : 'text-[var(--text-secondary)]';
        return (
          <div key={i} className={`px-3 whitespace-pre ${cls}`}>
            {line || ' '}
          </div>
        );
      })}
    </pre>
  );
};

export const ProjectGitHubDetailDrawer: React.FC<ProjectGitHubDetailDrawerProps> = ({
  config,
  projectId,
  repoFullName,
  connected,
  selection,
  onClose,
}) => {
  const queryClient = useQueryClient();
  const [prTab, setPrTab] = useState<'conversation' | 'files'>('conversation');
  const [expandedFiles, setExpandedFiles] = useState<Record<string, boolean>>({});
  const [commentDraft, setCommentDraft] = useState('');
  const [commentError, setCommentError] = useState('');

  useEffect(() => {
    setPrTab('conversation');
    setExpandedFiles({});
    setCommentDraft('');
    setCommentError('');
  }, [selection?.kind, selection?.number, repoFullName]);

  useEffect(() => {
    if (!selection) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selection, onClose]);

  const prQuery = useQuery({
    queryKey: [...gwKey(config, 'projectGitHubPR'), projectId, repoFullName ?? '', selection?.number ?? 0] as const,
    queryFn: () => getProjectGitHubPRDetail(config, projectId, selection!.number, repoFullName),
    enabled: selection?.kind === 'pr',
    staleTime: 20_000,
    refetchOnWindowFocus: false,
  });

  const issueQuery = useQuery({
    queryKey: [...gwKey(config, 'projectGitHubIssue'), projectId, repoFullName ?? '', selection?.number ?? 0] as const,
    queryFn: () => getProjectGitHubIssueDetail(config, projectId, selection!.number, repoFullName),
    enabled: selection?.kind === 'issue',
    staleTime: 20_000,
    refetchOnWindowFocus: false,
  });

  const commentMutation = useMutation({
    mutationFn: (body: string) =>
      addProjectGitHubComment(config, projectId, selection!.number, body, repoFullName),
    onSuccess: () => {
      setCommentDraft('');
      setCommentError('');
      if (selection?.kind === 'pr') {
        void queryClient.invalidateQueries({
          queryKey: [...gwKey(config, 'projectGitHubPR'), projectId, repoFullName ?? '', selection.number],
        });
      } else if (selection?.kind === 'issue') {
        void queryClient.invalidateQueries({
          queryKey: [...gwKey(config, 'projectGitHubIssue'), projectId, repoFullName ?? '', selection.number],
        });
      }
      void queryClient.invalidateQueries({ queryKey: [...gwKey(config, 'projectGitHub'), projectId] });
    },
    onError: (err) => {
      setCommentError(err instanceof Error ? err.message : 'Failed to post comment');
    },
  });

  if (!selection) return null;

  const isPr = selection.kind === 'pr';
  const loading = isPr ? prQuery.isLoading : issueQuery.isLoading;
  const error = isPr ? prQuery.error : issueQuery.error;
  const pr = prQuery.data;
  const issue = issueQuery.data;

  const title = isPr ? pr?.title : issue?.title;
  const htmlUrl = isPr ? pr?.html_url : issue?.html_url;
  const user = isPr ? pr?.user : issue?.user;
  const userAvatar = isPr ? pr?.user_avatar : issue?.user_avatar;
  const body = isPr ? pr?.body : issue?.body;
  const createdAt = isPr ? pr?.created_at : issue?.created_at;
  const labels = (isPr ? pr?.label_details : issue?.label_details) ?? [];
  const comments: ProjectGitHubComment[] = (isPr ? pr?.comments : issue?.comments) ?? [];

  const renderStateBadge = () => {
    if (isPr && pr) {
      if (pr.merged) {
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-violet-500/15 text-violet-400 border border-violet-500/30">
            <GitMerge className="w-3 h-3" /> Merged
          </span>
        );
      }
      if (pr.state === 'closed') {
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-500/15 text-rose-400 border border-rose-500/30">
            <GitPullRequestClosed className="w-3 h-3" /> Closed
          </span>
        );
      }
      if (pr.draft) {
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)]">
            <GitPullRequest className="w-3 h-3" /> Draft
          </span>
        );
      }
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
          <GitPullRequest className="w-3 h-3" /> Open
        </span>
      );
    }
    if (!isPr && issue) {
      if (issue.state === 'closed') {
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-violet-500/15 text-violet-400 border border-violet-500/30">
            <CheckCircle2 className="w-3 h-3" /> Closed
          </span>
        );
      }
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
          <CircleDot className="w-3 h-3" /> Open
        </span>
      );
    }
    return null;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-2xl h-full bg-[var(--bg-surface)] border-l border-[var(--border-strong)] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {renderStateBadge()}
              <span className="text-xs font-mono text-[var(--text-muted)]">
                {isPr ? 'PR' : 'Issue'} #{selection.number}
              </span>
              {repoFullName && (
                <span className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                  {repoFullName}
                </span>
              )}
            </div>
            <h3 className="m-0 text-sm font-semibold text-[var(--text-primary)] leading-snug">
              {title || `Loading #${selection.number}…`}
            </h3>
            {user && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5 font-mono text-[var(--text-secondary)]">
                  {userAvatar && (
                    <img src={userAvatar} alt={user} className="w-4 h-4 rounded-full" />
                  )}
                  @{user}
                </span>
                {createdAt && <span>opened {formatRelativeTime(createdAt)}</span>}
                {isPr && pr && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] font-mono text-[10.5px] text-[var(--text-secondary)]">
                    <GitBranch className="w-3 h-3" />
                    {pr.head_ref} → {pr.base_ref}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {htmlUrl && (
              <button
                type="button"
                onClick={() => void openExternalUrl(htmlUrl)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <span>GitHub</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close detail"
              className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* PR sub-tabs + diff summary */}
        {isPr && pr && (
          <div className="px-5 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPrTab('conversation')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] cursor-pointer ${
                  prTab === 'conversation'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Conversation ({comments.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setPrTab('files')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] cursor-pointer ${
                  prTab === 'files'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <FileCode2 className="w-3.5 h-3.5" />
                <span>Files changed ({pr.changed_files})</span>
              </button>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono">
              <span className="text-[var(--text-muted)]">{pr.commits} commits</span>
              <span className="text-emerald-500">+{pr.additions}</span>
              <span className="text-rose-500">-{pr.deletions}</span>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {loading ? (
            <div className="flex items-center gap-2 py-12 justify-center text-xs font-mono text-[var(--text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
              Fetching details from GitHub…
            </div>
          ) : error ? (
            <div className="rounded-[var(--radius-md)] border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-400">
              {error instanceof Error ? error.message : 'Failed to load GitHub details.'}
            </div>
          ) : isPr && pr && prTab === 'files' ? (
            <div className="space-y-2.5">
              {pr.files.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] m-0">No file changes returned.</p>
              ) : (
                pr.files.map((file) => {
                  const isOpen = expandedFiles[file.filename] ?? pr.files.length <= 4;
                  return (
                    <div
                      key={file.filename}
                      className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] overflow-hidden bg-[var(--bg-canvas)]"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedFiles((prev) => ({ ...prev, [file.filename]: !isOpen }))
                        }
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isOpen ? (
                            <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                          )}
                          <span className="text-xs font-mono text-[var(--text-primary)] truncate">
                            {file.filename}
                          </span>
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[var(--bg-elevated)] text-[var(--text-muted)] shrink-0">
                            {file.status}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-mono shrink-0">
                          <span className="text-emerald-500">+{file.additions}</span>
                          <span className="text-rose-500">-{file.deletions}</span>
                        </div>
                      </button>
                      {isOpen && (
                        <div className="border-t border-[var(--border-subtle)]">
                          <DiffPatchBlock patch={file.patch} />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <>
              {/* Labels & assignees/reviewers */}
              {(labels.length > 0 || (issue?.assignees?.length ?? 0) > 0 || (pr?.reviewers?.length ?? 0) > 0) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {labels.map((l) => (
                    <GitHubLabelChip key={l.name} label={l} />
                  ))}
                  {issue?.assignees?.map((a) => (
                    <span
                      key={a}
                      className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-muted)]"
                    >
                      assignee: @{a}
                    </span>
                  ))}
                  {pr?.reviewers?.map((r) => (
                    <span
                      key={r}
                      className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-muted)]"
                    >
                      reviewer: @{r}
                    </span>
                  ))}
                </div>
              )}

              {/* Main description */}
              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                {body && body.trim() ? (
                  <div className="text-xs text-[var(--text-primary)] leading-relaxed">
                    <MarkdownRenderer content={body} />
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-muted)] italic m-0">No description provided.</p>
                )}
              </div>

              {/* Comments thread */}
              <div className="space-y-2.5">
                <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  Comments ({comments.length})
                </div>
                {comments.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] m-0">No comments yet.</p>
                ) : (
                  comments.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden"
                    >
                      <div className="px-3.5 py-2 border-b border-[var(--border-subtle)]/70 bg-[var(--bg-surface)]/70 flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[var(--text-primary)]">
                          {c.user_avatar && (
                            <img src={c.user_avatar} alt={c.user} className="w-4 h-4 rounded-full" />
                          )}
                          @{c.user}
                        </span>
                        <span className="text-[var(--text-muted)] font-mono">
                          {formatRelativeTime(c.created_at)}
                        </span>
                      </div>
                      <div className="px-3.5 py-3 text-xs text-[var(--text-primary)] leading-relaxed">
                        <MarkdownRenderer content={c.body} />
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Reply box */}
              {connected && (
                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-2">
                  <textarea
                    value={commentDraft}
                    onChange={(e) => setCommentDraft(e.target.value)}
                    placeholder={`Add a comment on #${selection.number}…`}
                    rows={3}
                    className="w-full resize-y rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  {commentError && <div className="text-[11px] text-rose-400">{commentError}</div>}
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={!commentDraft.trim() || commentMutation.isPending}
                      onClick={() => commentMutation.mutate(commentDraft.trim())}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 cursor-pointer"
                    >
                      {commentMutation.isPending ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>Comment</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
