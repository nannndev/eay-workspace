import React from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  Link2,
  Pin,
  PinOff,
  Tag,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import { CORTEX_KIND_META, CortexCustomMemory, CortexGraphNode } from '../../../lib/projects/cortexModel';
import { EDITABLE_KINDS } from '../../../lib/projects/projectCortexViewKinds';

interface ProjectCortexViewInspectorProps {
  selectedNode: CortexGraphNode;
  setSelectedNodeId: React.Dispatch<React.SetStateAction<string | null>>;
  savingMeta: boolean;
  handleTogglePin: (node: CortexGraphNode) => Promise<void>;
  editTitle: string;
  setEditTitle: React.Dispatch<React.SetStateAction<string>>;
  editContent: string;
  setEditContent: React.Dispatch<React.SetStateAction<string>>;
  editTagInput: string;
  setEditTagInput: React.Dispatch<React.SetStateAction<string>>;
  handleSaveNodeEdits: () => Promise<void>;
  handleChangeNodeKind: (kind: CortexCustomMemory['kind']) => Promise<void>;
  handleChangeNodeStrength: (strength: number) => Promise<void>;
  handleAddTag: () => Promise<void>;
  handleRemoveTag: (tag: string) => Promise<void>;
  onOpenLocalSession: (sessionId: string) => void;
  onSelectTab: (tab: string) => void;
  selectedConnections: Array<{ node: CortexGraphNode; edgeKind: string; label?: string; manual: boolean }>;
  setLinkSourceId: React.Dispatch<React.SetStateAction<string | null>>;
  handleRemoveManualLink: (aId: string, bId: string) => Promise<void>;
  handleCopyText: (text: string, key: string, label: string) => Promise<void>;
  copiedKey: string | null;
  confirmPrune: boolean;
  setConfirmPrune: React.Dispatch<React.SetStateAction<boolean>>;
  handlePruneNode: (node: CortexGraphNode) => Promise<void>;
}

/** Contextual node inspector drawer: edit title/type/payload/priority/tags, jump links, synaptic links. */
export const ProjectCortexViewInspector: React.FC<ProjectCortexViewInspectorProps> = ({
  selectedNode,
  setSelectedNodeId,
  savingMeta,
  handleTogglePin,
  editTitle,
  setEditTitle,
  editContent,
  setEditContent,
  editTagInput,
  setEditTagInput,
  handleSaveNodeEdits,
  handleChangeNodeKind,
  handleChangeNodeStrength,
  handleAddTag,
  handleRemoveTag,
  onOpenLocalSession,
  onSelectTab,
  selectedConnections,
  setLinkSourceId,
  handleRemoveManualLink,
  handleCopyText,
  copiedKey,
  confirmPrune,
  setConfirmPrune,
  handlePruneNode,
}) => {
  return (
    <aside
      aria-label="Cortex node inspector"
      className="w-full sm:w-[360px] shrink-0 h-full flex flex-col border-l border-[var(--border-strong)] bg-[var(--bg-surface)] z-30 shadow-2xl absolute sm:static right-0 top-0"
    >
      {/* Inspector Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ background: CORTEX_KIND_META[selectedNode.kind].color }}
          />
          <span className="text-[12px] font-semibold text-[var(--text-primary)] truncate">
            {CORTEX_KIND_META[selectedNode.kind].label}
          </span>
          <span className="text-[10.5px] font-mono text-[var(--text-muted)] truncate">
            · {selectedNode.sourceLabel}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {selectedNode.kind !== 'nucleus' && (
            <button
              type="button"
              disabled={savingMeta}
              onClick={() => handleTogglePin(selectedNode)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium transition-colors cursor-pointer ${
                selectedNode.pinned
                  ? 'bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
              title={
                selectedNode.pinned
                  ? 'Pinned to inner orbit (always injected)'
                  : 'Pin to inner orbit'
              }
            >
              {selectedNode.pinned ? (
                <>
                  <PinOff className="w-3 h-3" />
                  Pinned
                </>
              ) : (
                <>
                  <Pin className="w-3 h-3" />
                  Pin
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setSelectedNodeId(null)}
            className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            aria-label="Close inspector"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Inspector Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Title */}
        {selectedNode.editable ? (
          <input
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            onBlur={handleSaveNodeEdits}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            aria-label="Memory title"
            className="w-full text-[15px] font-semibold bg-transparent text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--border-strong)] rounded-[6px] px-1 -mx-1"
          />
        ) : (
          <h3 className="text-[15px] font-semibold text-[var(--text-primary)] leading-snug">
            {selectedNode.title}
          </h3>
        )}

        {/* Orbit & Token Metadata Line */}
        <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
          <span className="uppercase">{selectedNode.orbit} orbit</span>
          <span>·</span>
          <span>~{selectedNode.tokens} tokens</span>
          <span>·</span>
          <span>{Math.round(selectedNode.strength * 100)}% activation</span>
        </div>

        {/* Editable Category Selector */}
        {selectedNode.editable && (
          <div className="space-y-1.5">
            <span className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Memory Type
            </span>
            <div className="grid grid-cols-4 gap-1">
              {EDITABLE_KINDS.map((k) => {
                const active = selectedNode.kind === k;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => handleChangeNodeKind(k)}
                    className={`px-1.5 py-1 rounded-[6px] text-[11px] font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {CORTEX_KIND_META[k].shortLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Content Body */}
        <div className="space-y-1.5">
          <span className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Context Payload
          </span>
          {selectedNode.editable ? (
            <textarea
              rows={5}
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              onBlur={handleSaveNodeEdits}
              placeholder="Write concise facts, decisions, or rules for agents…"
              className="w-full px-3 py-2 text-[12.5px] leading-relaxed rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
            />
          ) : (
            <p className="px-3 py-2.5 text-[12.5px] leading-relaxed rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)] whitespace-pre-wrap">
              {selectedNode.content}
            </p>
          )}
        </div>

        {/* Activation Weight Slider (Editable Memories) */}
        {selectedNode.editable && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Recall Priority
              </span>
              <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                {Math.round(selectedNode.strength * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={30}
              max={100}
              step={5}
              value={Math.round(selectedNode.strength * 100)}
              onChange={(e) => handleChangeNodeStrength(Number(e.target.value) / 100)}
              aria-label="Recall priority"
              className="w-full accent-[var(--accent-secondary)] cursor-pointer"
            />
          </div>
        )}

        {/* Semantic Tags */}
        {(selectedNode.editable || selectedNode.tags.length > 0) && (
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1 text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              <Tag className="w-3 h-3" />
              Semantic Tags
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {selectedNode.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-secondary)]"
                >
                  #{tag}
                  {selectedNode.editable && (
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      className="text-[var(--text-muted)] hover:text-[var(--status-err)]"
                      aria-label={`Remove tag ${tag}`}
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            {selectedNode.editable && (
              <div className="flex items-center gap-1.5 pt-1">
                <input
                  value={editTagInput}
                  onChange={(e) => setEditTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  placeholder="Add #tag to auto-link related nodes…"
                  className="flex-1 px-2.5 py-1 text-[11.5px] rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
                />
                <button
                  type="button"
                  disabled={!editTagInput.trim()}
                  onClick={handleAddTag}
                  className="px-2 py-1 rounded-[7px] text-[11px] font-medium border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] disabled:opacity-40"
                >
                  Add
                </button>
              </div>
            )}
          </div>
        )}

        {/* Contextual Jump Buttons */}
        {(selectedNode.sessionId || selectedNode.taskId || selectedNode.kind === 'rule') && (
          <div className="flex flex-wrap gap-2">
            {selectedNode.sessionId && (
              <button
                type="button"
                onClick={() => onOpenLocalSession(selectedNode.sessionId!)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-[11.5px] font-medium border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
                Open Chat Session
              </button>
            )}
            {selectedNode.taskId && (
              <button
                type="button"
                onClick={() => onSelectTab('tasks')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-[11.5px] font-medium border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
                Open in Tasks
              </button>
            )}
            {selectedNode.kind === 'rule' && (
              <button
                type="button"
                onClick={() => onSelectTab('instructions')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-[11.5px] font-medium border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <FileText className="w-3 h-3" />
                Edit Instructions
              </button>
            )}
          </div>
        )}

        {/* Synaptic Connections */}
        <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Synaptic Links ({selectedConnections.length})
            </span>
            {selectedNode.kind !== 'nucleus' && (
              <button
                type="button"
                onClick={() =>
                  setLinkSourceId((curr) =>
                    curr === selectedNode.id ? null : selectedNode.id
                  )
                }
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-secondary)] hover:underline cursor-pointer"
              >
                <Link2 className="w-3 h-3" />
                Link node
              </button>
            )}
          </div>
          {selectedConnections.length === 0 ? (
            <p className="text-[11.5px] text-[var(--text-muted)]">
              No cross-links yet. Add shared #tags or click &ldquo;Link node&rdquo; to wire
              related context.
            </p>
          ) : (
            <div className="space-y-1">
              {selectedConnections.map(({ node, label, manual }) => (
                <div
                  key={node.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[7px] bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)] text-[12px]"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedNodeId(node.id)}
                    className="flex items-center gap-2 min-w-0 text-left hover:underline cursor-pointer"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ background: CORTEX_KIND_META[node.kind].color }}
                    />
                    <span className="truncate text-[var(--text-primary)]">{node.title}</span>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {label && (
                      <span className="text-[10px] font-mono text-[var(--text-muted)]">
                        {label}
                      </span>
                    )}
                    {manual && (
                      <button
                        type="button"
                        onClick={() => handleRemoveManualLink(selectedNode.id, node.id)}
                        className="text-[var(--text-muted)] hover:text-[var(--status-err)]"
                        title="Remove manual link"
                        aria-label={`Unlink ${node.title}`}
                      >
                        <Unlink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Inspector Footer Actions */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50">
        <button
          type="button"
          onClick={() =>
            handleCopyText(
              `## ${selectedNode.title}\n${selectedNode.content}`,
              selectedNode.id,
              'Copied memory snippet.'
            )
          }
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
        >
          {copiedKey === selectedNode.id ? (
            <Check className="w-3 h-3 text-[var(--status-ok)]" />
          ) : (
            <Copy className="w-3 h-3" />
          )}
          Copy snippet
        </button>

        {selectedNode.kind !== 'nucleus' && (
          confirmPrune ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handlePruneNode(selectedNode)}
                className="px-2 py-1 rounded-[6px] text-[11px] font-semibold bg-[rgba(239,68,68,0.14)] text-[var(--status-err)] cursor-pointer"
              >
                Confirm Forget
              </button>
              <button
                type="button"
                onClick={() => setConfirmPrune(false)}
                className="px-1.5 py-1 text-[11px] text-[var(--text-muted)] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmPrune(true)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[7px] text-[11.5px] font-medium text-[var(--status-err)] hover:bg-[rgba(239,68,68,0.1)] cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Forget
            </button>
          )
        )}
      </div>
    </aside>
  );
};
