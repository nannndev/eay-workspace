import React from 'react';
import { Check, Clock, Eye, GitBranch, MessageSquare, Pencil, Plus, Send, Tag, X } from 'lucide-react';
import { CustomSelect, SelectOption } from '../../ui/CustomSelect';
import { MarkdownRenderer } from '../../ui/MarkdownRenderer';
import { GatewaySkill } from '../../../types/gateway';
import {
  ProjectTaskDetail,
  ProjectTaskRecord,
  TaskCommentRecord,
  UpdateTaskPatch,
} from '../../../types/tasks';
import { formatRelativeTaskTime } from '../../../hooks/tasks/useProjectTasks';
import { TaskChecklistBar } from '../TaskPrimitives';
import { TaskDetailSkillsSection } from './TaskDetailSkillsSection';
import { TaskDetailDependencies } from './TaskDetailDependencies';

interface TaskDetailDetailsTabProps {
  task: ProjectTaskDetail | ProjectTaskRecord;
  repoNames: string[];
  comments: TaskCommentRecord[];
  busyAction: string | null;
  title: string;
  setTitle: React.Dispatch<React.SetStateAction<string>>;
  saveTitleIfChanged: () => void;
  assigneeValue: string;
  assigneeOptions: SelectOption[];
  handleAssigneeChange: (val: string) => void;
  repoOptions: SelectOption[];
  labelInput: string;
  setLabelInput: React.Dispatch<React.SetStateAction<string>>;
  suggestedLabels: string[];
  addLabel: (raw?: string) => void;
  removeLabel: (lbl: string) => void;
  enabledSkills: GatewaySkill[];
  filteredSkills: GatewaySkill[];
  skillsPickerOpen: boolean;
  setSkillsPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  skillQuery: string;
  setSkillQuery: React.Dispatch<React.SetStateAction<string>>;
  description: string;
  setDescription: React.Dispatch<React.SetStateAction<string>>;
  saveDescIfChanged: () => void;
  previewDesc: boolean;
  setPreviewDesc: React.Dispatch<React.SetStateAction<boolean>>;
  acDoneCount: number;
  acTotalCount: number;
  toggleAc: (acId: string) => void;
  toggleAllAc: () => void;
  removeAc: (acId: string) => void;
  newAcText: string;
  setNewAcText: React.Dispatch<React.SetStateAction<string>>;
  addAc: () => void;
  depError: string | null;
  taskById: Map<string, ProjectTaskRecord>;
  availableBlockers: ProjectTaskRecord[];
  blockerOptions: SelectOption[];
  handleAddBlocker: (blockerId: string) => Promise<void>;
  commentBody: string;
  setCommentBody: React.Dispatch<React.SetStateAction<string>>;
  handlePostComment: () => Promise<void>;
  onUpdate: (patch: UpdateTaskPatch) => Promise<void>;
  onRemoveDependency: (blockerId: string) => Promise<void>;
  onSelectTask?: (taskId: string) => void;
}

/** "Details" tab body of TaskDetailDrawer. */
export const TaskDetailDetailsTab: React.FC<TaskDetailDetailsTabProps> = ({
  task,
  repoNames,
  comments,
  busyAction,
  title,
  setTitle,
  saveTitleIfChanged,
  assigneeValue,
  assigneeOptions,
  handleAssigneeChange,
  repoOptions,
  labelInput,
  setLabelInput,
  suggestedLabels,
  addLabel,
  removeLabel,
  enabledSkills,
  filteredSkills,
  skillsPickerOpen,
  setSkillsPickerOpen,
  skillQuery,
  setSkillQuery,
  description,
  setDescription,
  saveDescIfChanged,
  previewDesc,
  setPreviewDesc,
  acDoneCount,
  acTotalCount,
  toggleAc,
  toggleAllAc,
  removeAc,
  newAcText,
  setNewAcText,
  addAc,
  depError,
  taskById,
  availableBlockers,
  blockerOptions,
  handleAddBlocker,
  commentBody,
  setCommentBody,
  handlePostComment,
  onUpdate,
  onRemoveDependency,
  onSelectTask,
}) => {
  return (
    <>
      {/* Editable Title */}
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={saveTitleIfChanged}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
        aria-label="Task title"
        className="w-full text-[17px] font-semibold tracking-[-0.015em] bg-transparent text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--border-strong)] rounded-[6px] px-1 -mx-1"
      />

      {/* Metadata Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-[10px] bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)] text-[12px]">
        <div className="flex flex-col gap-1">
          <span className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Assignee
          </span>
          <CustomSelect
            value={assigneeValue}
            onChange={handleAssigneeChange}
            options={assigneeOptions}
            size="sm"
            ariaLabel="Assignee"
          />
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Target Repo
          </span>
          {repoNames.length > 0 ? (
            <CustomSelect
              value={task.target_repo || ''}
              onChange={(v) => onUpdate({ target_repo: v || null })}
              options={repoOptions}
              size="sm"
              ariaLabel="Target Repo"
            />
          ) : (
            <input
              value={task.target_repo || ''}
              onChange={(e) => onUpdate({ target_repo: e.target.value || null })}
              placeholder="Optional subfolder repo"
              className="px-2.5 py-1.5 rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
            />
          )}
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Git Branch
          </span>
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
            <GitBranch className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            <input
              defaultValue={task.branch_name || ''}
              key={`${task.id}-${task.branch_name || ''}`}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v !== (task.branch_name || '')) {
                  onUpdate({ branch_name: v || null });
                }
              }}
              placeholder="feat/ticket-branch"
              className="w-full bg-transparent text-[12px] font-mono text-[var(--text-primary)] focus:outline-none"
            />
          </div>
        </label>

        <div className="flex flex-col gap-1">
          <span className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Activity
          </span>
          <div className="flex items-center gap-2 h-[32px] px-2.5 rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[11.5px] font-mono tabular-nums text-[var(--text-secondary)]">
            <Clock className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
            <span className="truncate">
              Updated {formatRelativeTaskTime(task.updated_at) || '—'}
            </span>
          </div>
        </div>
      </div>

      {/* Labels Editor */}
      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          <Tag className="w-3 h-3" />
          Labels
        </span>
        <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus-within:border-[var(--accent-secondary)]">
          {task.labels.map((lbl) => (
            <span
              key={lbl}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] bg-[var(--bg-elevated)] text-[11px] font-mono text-[var(--text-secondary)]"
            >
              #{lbl}
              <button
                type="button"
                onClick={() => removeLabel(lbl)}
                className="text-[var(--text-muted)] hover:text-[var(--status-err)]"
                aria-label={`Remove label ${lbl}`}
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}
          <input
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault();
                addLabel();
              } else if (e.key === 'Backspace' && !labelInput && task.labels.length > 0) {
                removeLabel(task.labels[task.labels.length - 1]);
              }
            }}
            onBlur={() => {
              if (labelInput.trim()) addLabel();
            }}
            placeholder={
              task.labels.length === 0 ? 'Add label (Enter or comma)…' : 'Add label…'
            }
            className="flex-1 min-w-[110px] bg-transparent text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
        </div>
        {suggestedLabels.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="text-[10.5px] text-[var(--text-muted)]">Quick add:</span>
            {suggestedLabels.map((lbl) => (
              <button
                key={lbl}
                type="button"
                onClick={() => addLabel(lbl)}
                className="text-[10.5px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
              >
                +#{lbl}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Attached Skills — full searchable Gateway Skills picker */}
      {enabledSkills.length > 0 && (
        <TaskDetailSkillsSection
          task={task}
          onUpdate={onUpdate}
          enabledSkills={enabledSkills}
          filteredSkills={filteredSkills}
          skillsPickerOpen={skillsPickerOpen}
          setSkillsPickerOpen={setSkillsPickerOpen}
          skillQuery={skillQuery}
          setSkillQuery={setSkillQuery}
        />
      )}

      {/* Description with Markdown Preview Toggle */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Description (Markdown)
          </span>
          {description.trim().length > 0 && (
            <button
              type="button"
              onClick={() => {
                saveDescIfChanged();
                setPreviewDesc((v) => !v);
              }}
              className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              {previewDesc ? (
                <>
                  <Pencil className="w-3 h-3" />
                  Edit
                </>
              ) : (
                <>
                  <Eye className="w-3 h-3" />
                  Preview
                </>
              )}
            </button>
          )}
        </div>
        {previewDesc && description.trim() ? (
          <div
            onDoubleClick={() => setPreviewDesc(false)}
            className="px-3.5 py-2.5 rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12.5px] leading-relaxed"
            title="Double-click to edit"
          >
            <MarkdownRenderer content={description} />
          </div>
        ) : (
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={saveDescIfChanged}
            placeholder="Context, architecture notes, edge cases…"
            className="w-full px-3 py-2.5 text-[12.5px] leading-relaxed rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
          />
        )}
      </div>

      {/* Acceptance Criteria */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Acceptance Criteria
          </span>
          <div className="flex items-center gap-2.5">
            {acTotalCount > 0 && (
              <>
                <TaskChecklistBar done={acDoneCount} total={acTotalCount} />
                <button
                  type="button"
                  onClick={toggleAllAc}
                  className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                >
                  {acDoneCount === acTotalCount ? 'Uncheck all' : 'Check all'}
                </button>
              </>
            )}
          </div>
        </div>
        <div className="space-y-1.5">
          {task.acceptance_criteria.map((ac) => (
            <div
              key={ac.id}
              className="group flex items-center gap-2.5 px-2.5 py-1.5 rounded-[8px] bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)]"
            >
              <button
                type="button"
                onClick={() => toggleAc(ac.id)}
                aria-label={`Toggle criterion ${ac.text}`}
                className={`w-4 h-4 rounded-[4px] flex items-center justify-center border transition-colors shrink-0 ${
                  ac.done
                    ? 'bg-[var(--status-ok)] border-[var(--status-ok)] text-[#052e16]'
                    : 'border-[var(--border-strong)] bg-[var(--bg-canvas)]'
                }`}
              >
                {ac.done && <Check className="w-3 h-3 stroke-[2.5]" />}
              </button>
              <span
                className={`flex-1 text-[12.5px] ${
                  ac.done
                    ? 'line-through text-[var(--text-muted)]'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                {ac.text}
              </span>
              <button
                type="button"
                onClick={() => removeAc(ac.id)}
                className="opacity-0 group-hover:opacity-100 p-1 text-[var(--text-muted)] hover:text-[var(--status-err)]"
                aria-label="Remove criterion"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
          <div className="flex items-center gap-2">
            <input
              value={newAcText}
              onChange={(e) => setNewAcText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') addAc();
              }}
              placeholder="Add acceptance criterion…"
              className="flex-1 px-2.5 py-1.5 text-[12px] rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
            />
            <button
              type="button"
              disabled={!newAcText.trim()}
              onClick={addAc}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[7px] text-[11.5px] font-medium bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)] disabled:opacity-40"
            >
              <Plus className="w-3 h-3" />
              Add
            </button>
          </div>
        </div>
      </div>

      {/* Dependencies (Upstream Blockers & Downstream Blocks) */}
      <TaskDetailDependencies
        task={task}
        taskById={taskById}
        availableBlockers={availableBlockers}
        blockerOptions={blockerOptions}
        depError={depError}
        handleAddBlocker={handleAddBlocker}
        onRemoveDependency={onRemoveDependency}
        onSelectTask={onSelectTask}
      />

      {/* Comments */}
      <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
        <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          <MessageSquare className="w-3.5 h-3.5" />
          Comments ({comments.length})
        </div>
        <div className="space-y-2">
          {comments.map((c) => (
            <div
              key={c.id}
              className="p-3 rounded-[9px] bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)]"
            >
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="font-semibold text-[var(--text-primary)]">
                  {c.author_name}
                </span>
                <span className="font-mono tabular-nums text-[var(--text-muted)]">
                  {formatRelativeTaskTime(c.created_at) ||
                    new Date(c.created_at * 1000).toLocaleString()}
                </span>
              </div>
              <p className="text-[12.5px] text-[var(--text-secondary)] whitespace-pre-wrap">
                {c.body}
              </p>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input
            value={commentBody}
            onChange={(e) => setCommentBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handlePostComment();
              }
            }}
            placeholder="Leave a note or instruction for the agent…"
            className="flex-1 px-3 py-2 text-[12.5px] rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
          />
          <button
            type="button"
            disabled={!commentBody.trim() || busyAction === 'comment'}
            onClick={handlePostComment}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] text-[12px] font-medium bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)] disabled:opacity-40"
          >
            <Send className="w-3.5 h-3.5" />
            Post
          </button>
        </div>
      </div>
    </>
  );
};
