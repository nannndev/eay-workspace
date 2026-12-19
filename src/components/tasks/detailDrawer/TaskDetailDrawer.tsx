import React, { useEffect, useState } from 'react';
import { Activity, CheckSquare, ExternalLink, FileDiff } from 'lucide-react';
import { GatewayAgent, GatewaySkill, GatewayTeam } from '../../../types/gateway';
import { ProjectTaskDetail, ProjectTaskRecord, UpdateTaskPatch } from '../../../types/tasks';
import { useGateway } from '../../../hooks/gateway/useGatewayConnection';
import { useTaskDetailDrawerQueries } from '../../../hooks/tasks/useTaskDetailDrawerQueries';
import { useTaskDetailDrawerOptions } from './useTaskDetailDrawerOptions';
import { buildTaskDetailDrawerActions } from '../../../hooks/tasks/buildTaskDetailDrawerActions';
import { DrawerTab } from '../../../lib/tasks/taskDetailDrawerTypes';
import { TaskDetailHeader } from './TaskDetailHeader';
import { TaskDetailReviewGate } from './TaskDetailReviewGate';
import { TaskDetailDetailsTab } from './TaskDetailDetailsTab';
import { TaskDetailRunTab } from './TaskDetailRunTab';
import { TaskDetailReviewTab } from './TaskDetailReviewTab';

interface TaskDetailDrawerProps {
  projectId: string;
  projectRoot?: string | null;
  task: ProjectTaskDetail | ProjectTaskRecord;
  allTasks: ProjectTaskRecord[];
  agents: GatewayAgent[];
  teams: GatewayTeam[];
  skills: GatewaySkill[];
  repoNames: string[];
  existingLabels?: string[];
  prevTaskId?: string | null;
  nextTaskId?: string | null;
  positionLabel?: string;
  onSelectTask?: (taskId: string) => void;
  onClose: () => void;
  onUpdate: (patch: UpdateTaskPatch) => Promise<void>;
  onDelete: () => Promise<void>;
  onDuplicate?: () => Promise<void>;
  onAddDependency: (blockerId: string) => Promise<void>;
  onRemoveDependency: (blockerId: string) => Promise<void>;
  onAddComment: (body: string) => Promise<void>;
  onRun: () => Promise<void>;
  onCancel?: () => Promise<void>;
  onApprove: (opts?: { commit_message?: string; comment?: string }) => Promise<void>;
  onRequestChanges: (feedback: string) => Promise<void>;
  onOpenSession?: (sessionId: string) => void;
}

export const TaskDetailDrawer: React.FC<TaskDetailDrawerProps> = ({
  projectId,
  projectRoot,
  task,
  allTasks,
  agents,
  teams,
  skills,
  repoNames,
  existingLabels = [],
  prevTaskId,
  nextTaskId,
  positionLabel,
  onSelectTask,
  onClose,
  onUpdate,
  onDelete,
  onDuplicate,
  onAddDependency,
  onRemoveDependency,
  onAddComment,
  onRun,
  onCancel,
  onApprove,
  onRequestChanges,
  onOpenSession,
}) => {
  const { config, isConnected, liveEvents } = useGateway();
  const [tab, setTab] = useState<DrawerTab>(task.status === 'in_review' ? 'review' : 'details');
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [previewDesc, setPreviewDesc] = useState(false);
  const [labelInput, setLabelInput] = useState('');
  const [skillQuery, setSkillQuery] = useState('');
  const [skillsPickerOpen, setSkillsPickerOpen] = useState(false);
  const [newAcText, setNewAcText] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [commitMsg, setCommitMsg] = useState('');
  const [showChangesForm, setShowChangesForm] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [selectedDiffFile, setSelectedDiffFile] = useState<string | null>(null);
  const [depError, setDepError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copiedMode, setCopiedMode] = useState<'key' | 'md' | null>(null);
  const [createdPr, setCreatedPr] = useState<{ number: number; html_url: string } | null>(null);
  const [prError, setPrError] = useState<string | null>(null);

  useEffect(() => {
    setTitle(task.title);
    setDescription(task.description);
    setDepError(null);
    setConfirmDelete(false);
    setShowChangesForm(false);
    setSelectedDiffFile(null);
    setCreatedPr(null);
    setPrError(null);
  }, [task.id, task.title, task.description]);

  // Escape closes drawer when not focused inside an editable field
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') {
          (e.target as HTMLElement).blur();
          return;
        }
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const detail = task as ProjectTaskDetail;
  const comments = detail.comments || [];
  const runs = detail.runs || [];
  const isRunning = Boolean(task.active_run_id);

  const {
    runTotals,
    worktreeQuery,
    changesQuery,
    scopedChanges,
    diffQuery,
    worktreeFileDiff,
    taskLiveEvents,
    approvalsQuery,
    taskApprovals,
  } = useTaskDetailDrawerQueries({
    config,
    isConnected,
    liveEvents,
    projectId,
    projectRoot,
    task,
    tab,
    selectedDiffFile,
    isRunning,
    runs,
  });

  const {
    availableBlockers,
    taskById,
    suggestedLabels,
    enabledSkills,
    filteredSkills,
    statusOptions,
    priorityOptions,
    assigneeOptions,
    repoOptions,
    blockerOptions,
  } = useTaskDetailDrawerOptions({
    task,
    allTasks,
    agents,
    teams,
    skills,
    repoNames,
    existingLabels,
    skillQuery,
  });

  const {
    handleResolveApproval,
    handleCancelClick,
    copyToClipboard,
    saveTitleIfChanged,
    saveDescIfChanged,
    addLabel,
    removeLabel,
    toggleAc,
    toggleAllAc,
    addAc,
    removeAc,
    handleAssigneeChange,
    assigneeValue,
    handleAddBlocker,
    handlePostComment,
    handleRunClick,
    handleApproveClick,
    handleCreatePrClick,
    handleRequestChangesSubmit,
  } = buildTaskDetailDrawerActions({
    config,
    projectId,
    task,
    title,
    description,
    labelInput,
    newAcText,
    commentBody,
    commitMsg,
    feedback,
    approvalsQuery,
    worktreeQuery,
    setTab,
    setLabelInput,
    setNewAcText,
    setCommentBody,
    setCommitMsg,
    setShowChangesForm,
    setFeedback,
    setBusyAction,
    setDepError,
    setCopiedMode,
    setCreatedPr,
    setPrError,
    onUpdate,
    onAddDependency,
    onAddComment,
    onRun,
    onCancel,
    onApprove,
    onRequestChanges,
  });

  const acDoneCount = task.acceptance_criteria.filter((a) => a.done).length;
  const acTotalCount = task.acceptance_criteria.length;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl h-full flex flex-col bg-[var(--bg-surface)] border-l border-[var(--border-strong)] shadow-2xl"
      >
        {/* Drawer Header */}
        <TaskDetailHeader
          task={task}
          isRunning={isRunning}
          prevTaskId={prevTaskId}
          nextTaskId={nextTaskId}
          positionLabel={positionLabel}
          onSelectTask={onSelectTask}
          copiedMode={copiedMode}
          copyToClipboard={copyToClipboard}
          statusOptions={statusOptions}
          priorityOptions={priorityOptions}
          busyAction={busyAction}
          setBusyAction={setBusyAction}
          confirmDelete={confirmDelete}
          setConfirmDelete={setConfirmDelete}
          handleCancelClick={handleCancelClick}
          handleRunClick={handleRunClick}
          onClose={onClose}
          onUpdate={onUpdate}
          onDelete={onDelete}
          onDuplicate={onDuplicate}
          onCancel={onCancel}
          onOpenSession={onOpenSession}
        />

        {/* Pinned Live Running Banner when task is actively executing */}
        {isRunning && (
          <div className="px-5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--accent-secondary-soft)]/50 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-[var(--accent-secondary)] animate-pulse shrink-0" />
              <span className="text-[12px] font-medium text-[var(--text-primary)] truncate">
                Agent is actively executing {task.key}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {task.session_id && onOpenSession && (
                <button
                  type="button"
                  onClick={() => onOpenSession(task.session_id!)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[11px] font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <ExternalLink className="w-3 h-3" />
                  Open Chat
                </button>
              )}
              <button
                type="button"
                onClick={() => setTab('run')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[11px] font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Activity className="w-3 h-3" />
                Live Log
              </button>
            </div>
          </div>
        )}

        {/* Pinned Review Gate Bar when task is in_review */}
        {task.status === 'in_review' && (
          <TaskDetailReviewGate
            projectRoot={projectRoot}
            worktreeQuery={worktreeQuery}
            busyAction={busyAction}
            createdPr={createdPr}
            prError={prError}
            commitMsg={commitMsg}
            setCommitMsg={setCommitMsg}
            showChangesForm={showChangesForm}
            setShowChangesForm={setShowChangesForm}
            feedback={feedback}
            setFeedback={setFeedback}
            handleCreatePrClick={handleCreatePrClick}
            handleApproveClick={handleApproveClick}
            handleRequestChangesSubmit={handleRequestChangesSubmit}
          />
        )}

        {/* Drawer Tabs */}
        <div className="flex items-center gap-1 px-5 pt-2 border-b border-[var(--border-subtle)]">
          {(
            [
              { id: 'details', label: 'Details', icon: CheckSquare },
              {
                id: 'run',
                label: `Agent Runs${runs.length ? ` (${runs.length})` : ''}`,
                icon: Activity,
              },
              { id: 'review', label: 'Review & Diff', icon: FileDiff },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-[12px] font-medium border-b-2 transition-colors ${
                tab === id
                  ? 'border-[var(--accent-secondary)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {tab === 'details' && (
            <TaskDetailDetailsTab
              task={task}
              repoNames={repoNames}
              comments={comments}
              busyAction={busyAction}
              title={title}
              setTitle={setTitle}
              saveTitleIfChanged={saveTitleIfChanged}
              assigneeValue={assigneeValue}
              assigneeOptions={assigneeOptions}
              handleAssigneeChange={handleAssigneeChange}
              repoOptions={repoOptions}
              labelInput={labelInput}
              setLabelInput={setLabelInput}
              suggestedLabels={suggestedLabels}
              addLabel={addLabel}
              removeLabel={removeLabel}
              enabledSkills={enabledSkills}
              filteredSkills={filteredSkills}
              skillsPickerOpen={skillsPickerOpen}
              setSkillsPickerOpen={setSkillsPickerOpen}
              skillQuery={skillQuery}
              setSkillQuery={setSkillQuery}
              description={description}
              setDescription={setDescription}
              saveDescIfChanged={saveDescIfChanged}
              previewDesc={previewDesc}
              setPreviewDesc={setPreviewDesc}
              acDoneCount={acDoneCount}
              acTotalCount={acTotalCount}
              toggleAc={toggleAc}
              toggleAllAc={toggleAllAc}
              removeAc={removeAc}
              newAcText={newAcText}
              setNewAcText={setNewAcText}
              addAc={addAc}
              depError={depError}
              taskById={taskById}
              availableBlockers={availableBlockers}
              blockerOptions={blockerOptions}
              handleAddBlocker={handleAddBlocker}
              commentBody={commentBody}
              setCommentBody={setCommentBody}
              handlePostComment={handlePostComment}
              onUpdate={onUpdate}
              onRemoveDependency={onRemoveDependency}
              onSelectTask={onSelectTask}
            />
          )}

          {tab === 'run' && (
            <TaskDetailRunTab
              task={task}
              isRunning={isRunning}
              runs={runs}
              runTotals={runTotals}
              taskApprovals={taskApprovals}
              taskLiveEvents={taskLiveEvents}
              busyAction={busyAction}
              handleCancelClick={handleCancelClick}
              handleRunClick={handleRunClick}
              handleResolveApproval={handleResolveApproval}
              onCancel={onCancel}
              onOpenSession={onOpenSession}
            />
          )}

          {tab === 'review' && (
            <TaskDetailReviewTab
              projectRoot={projectRoot}
              worktreeQuery={worktreeQuery}
              changesQuery={changesQuery}
              diffQuery={diffQuery}
              scopedChanges={scopedChanges}
              worktreeFileDiff={worktreeFileDiff}
              selectedDiffFile={selectedDiffFile}
              setSelectedDiffFile={setSelectedDiffFile}
              busyAction={busyAction}
              handleCreatePrClick={handleCreatePrClick}
            />
          )}
        </div>
      </aside>
    </div>
  );
};

