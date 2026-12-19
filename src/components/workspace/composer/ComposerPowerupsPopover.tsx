import React, { useState } from 'react';
import { CheckSquare, FileCode, GitCompare, Plus, Slash, Sparkles, Trash2, X } from 'lucide-react';
import { PromptTemplate } from '../../../lib/workspace/promptLibrary';

export interface MentionItem {
  id: string;
  kind: 'file' | 'git-diff' | 'skill' | 'task';
  label: string;
  sublabel?: string;
  path?: string;
  skillName?: string;
  taskId?: string;
  taskKey?: string;
}

interface MentionPopoverProps {
  items: MentionItem[];
  activeIndex: number;
  onSelect: (item: MentionItem) => void;
  onClose: () => void;
}

export const MentionPopover: React.FC<MentionPopoverProps> = ({
  items,
  activeIndex,
  onSelect,
  onClose,
}) => {
  if (items.length === 0) return null;
  return (
    <div
      role="listbox"
      aria-label="Context mentions"
      className="absolute bottom-full left-3 right-3 mb-1.5 z-40 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl overflow-hidden"
    >
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[10.5px] font-mono text-[var(--text-muted)]">
        <span>@ Mention Task, Skill, or Attach Project File</span>
        <button
          type="button"
          onClick={onClose}
          className="hover:text-[var(--text-primary)] cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
      <div className="max-h-52 overflow-y-auto py-1">
        {items.map((item, idx) => {
          const active = idx === activeIndex;
          return (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={active}
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(item);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {item.kind === 'git-diff' ? (
                  <GitCompare className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                ) : item.kind === 'task' ? (
                  <CheckSquare className="w-3.5 h-3.5 text-[var(--accent-secondary)] shrink-0" />
                ) : item.kind === 'skill' ? (
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                ) : (
                  <FileCode className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                )}
                <span className="font-mono truncate">{item.label}</span>
              </div>
              {item.sublabel && (
                <span className="text-[10px] font-mono text-[var(--text-muted)] truncate max-w-[48%] shrink-0">
                  {item.sublabel}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface PromptLibraryPopoverProps {
  templates: PromptTemplate[];
  activeIndex: number;
  allowCreate?: boolean;
  onSelect: (template: PromptTemplate) => void;
  onCreate: (input: { command: string; title: string; description?: string; body: string }) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export const PromptLibraryPopover: React.FC<PromptLibraryPopoverProps> = ({
  templates,
  activeIndex,
  allowCreate = true,
  onSelect,
  onCreate,
  onDelete,
  onClose,
}) => {
  const [creating, setCreating] = useState(false);
  const [cmd, setCmd] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmd.trim() || !body.trim()) return;
    onCreate({ command: cmd, title: title || cmd, body });
    setCmd('');
    setTitle('');
    setBody('');
    setCreating(false);
  };

  return (
    <div
      role="listbox"
      aria-label="Slash prompt templates"
      className="absolute bottom-full left-3 right-3 mb-1.5 z-40 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl overflow-hidden"
    >
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[10.5px] font-mono text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1">
          <Slash className="w-3 h-3 text-[var(--accent)]" />
          Prompt Library
        </span>
        <div className="flex items-center gap-1.5">
          {allowCreate && (
            <button
              type="button"
              onClick={() => setCreating((v) => !v)}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer text-[10px]"
            >
              <Plus className="w-2.5 h-2.5" />
              {creating ? 'Cancel' : 'New'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {creating ? (
        <form onSubmit={handleSave} className="p-3 space-y-2 text-xs">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={cmd}
              onChange={(e) => setCmd(e.target.value)}
              placeholder="/my-prompt"
              className="w-36 px-2 py-1 font-mono text-[11px] rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              autoFocus
            />
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Short title (optional)"
              className="flex-1 px-2 py-1 text-[11px] rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
          </div>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
            placeholder="Reusable prompt instructions..."
            className="w-full px-2 py-1.5 text-[11.5px] rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)] resize-none"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!cmd.trim() || !body.trim()}
              className="px-3 py-1 rounded bg-[var(--accent)] text-[var(--accent-fg)] font-medium text-[11px] disabled:opacity-40 cursor-pointer"
            >
              Save Template
            </button>
          </div>
        </form>
      ) : (
        <div className="max-h-56 overflow-y-auto py-1">
          {templates.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
              No matching slash prompts. Click <strong>New</strong> to save one.
            </div>
          ) : (
            templates.map((tpl, idx) => {
              const active = idx === activeIndex;
              return (
                <div
                  key={tpl.id}
                  role="option"
                  aria-selected={active}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onSelect(tpl);
                  }}
                  className={`group flex items-center justify-between gap-2 px-3 py-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-[var(--accent)] shrink-0">
                        {tpl.command}
                      </span>
                      <span className="font-medium truncate">{tpl.title}</span>
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)] truncate">
                      {tpl.description}
                    </div>
                  </div>
                  {!tpl.builtin && (
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onDelete(tpl.id);
                      }}
                      title="Delete custom template"
                      className="p-1 rounded text-[var(--text-muted)] hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
