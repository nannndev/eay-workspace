import React, { useMemo, useRef, useState } from 'react';
import { DND_ITEM_TYPES } from '../../../lib/files/dndTypes';
import { useEayDrop } from '../../../lib/files/nativeDrag';
import {
  useModels,
  useCombos,
  useAgents,
  useTeams,
  useSkills,
  useMcpServers,
  useProviders,
} from '../../../hooks/gateway/gatewayQueries';
import { getWebMode, hasKeyedSearchProvider } from '../../../lib/workspace/webMode';
import {
  GatewayConfig,
  MessageAttachment,
  WorkspaceSession,
} from '../../../types/gateway';
import { ProjectWorkspaceFilesController } from '../../../hooks/files/useProjectWorkspaceFiles';
import { useComposerMentions } from '../../../hooks/workspace/useComposerMentions';
import { buildComposerAttachments } from '../../../hooks/workspace/buildComposerAttachments';
import {
  PromptTemplate,
  deleteCustomPromptTemplate,
  loadAllPromptTemplates,
  saveCustomPromptTemplate,
} from '../../../lib/workspace/promptLibrary';
import { MentionPopover, PromptLibraryPopover } from './ComposerPowerupsPopover';
import { ComposerSkillsStrip } from './ComposerSkillsStrip';
import {
  buildModelOptions,
  ComposerModelOption,
  ComposerModelPicker,
} from './ComposerModelPicker';
import { ComposerBarMode } from './ComposerToolsPopover';
import { ComposerAttachmentsRow } from './ComposerAttachmentsRow';
import { ComposerPromptTextarea } from './ComposerPromptTextarea';
import { ComposerCompactOptions } from './ComposerCompactOptions';
import { ComposerFullControls } from './ComposerFullControls';
import { ComposerSendControls } from './ComposerSendControls';
import { BusySendMode } from '../../../lib/workspace/workspaceStore';
import { PaneWidthTier } from '../../../hooks/ui/useContainerWidth';
import { DEFAULT_WHIP_SETTINGS, StickmanWhipSettings, WhipContextMode } from '../../../types/theme';

const COMPOSER_MODE_KEY = 'eay_composer_bar_mode';

function loadComposerBarMode(): ComposerBarMode {
  try {
    return localStorage.getItem(COMPOSER_MODE_KEY) === 'pro' ? 'pro' : 'clean';
  } catch {
    return 'clean';
  }
}

interface ComposerProps {
  session: WorkspaceSession;
  onUpdateSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  input: string;
  setInput: React.Dispatch<React.SetStateAction<string>>;
  attachments: MessageAttachment[];
  setAttachments: React.Dispatch<React.SetStateAction<MessageAttachment[]>>;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  isStreaming: boolean;
  busySendMode?: BusySendMode;
  onToggleBusySendMode?: () => void;
  queuedCount?: number;
  isScrubbing: boolean;
  scrubCount: number | null;
  setScrubCount: (n: number | null) => void;
  isTerminal: boolean;
  containerWidthClass: string;
  paneTier?: PaneWidthTier;
  onSend: () => void;
  onStop: () => void;
  onOpenInspector: () => void;
  onOpenMedia: (initialTab?: 'images' | 'tts' | 'transcribe' | 'protocols') => void;
  battleUrl?: string;
  gatewayUrl?: string;
  gatewayConfig?: GatewayConfig;
  workspaceFiles?: ProjectWorkspaceFilesController;
  stickmanWhipOn?: boolean;
  stickmanWhipSettings?: StickmanWhipSettings;
  stickmanContextMode?: WhipContextMode;
  stickmanPhaseLabel?: string;
  reducedMotion?: boolean;
  onDisableStickmanWhip?: () => void;
  /** Number of other split panes showing a chat; > 0 enables the "send to all panes" toggle. */
  broadcastTargetCount?: number;
  broadcastOn?: boolean;
  onToggleBroadcast?: () => void;
}


/** Prompt box with model picker, context menu (skills, MCP, team, guardrails), attachments and send/stop. */
export const Composer: React.FC<ComposerProps> = (props) => <ComposerInner {...props} />;

const ComposerInner: React.FC<ComposerProps> = ({
  session,
  onUpdateSession,
  input,
  setInput,
  attachments,
  setAttachments,
  textareaRef,
  isStreaming,
  busySendMode = 'queue',
  onToggleBusySendMode,
  queuedCount = 0,
  isScrubbing,
  scrubCount,
  setScrubCount,
  isTerminal,
  containerWidthClass,
  paneTier = 'wide',
  onSend,
  onStop: handleStop,
  onOpenInspector,
  onOpenMedia,
  battleUrl,
  gatewayUrl,
  gatewayConfig,
  workspaceFiles,
  stickmanWhipOn = false,
  stickmanWhipSettings = DEFAULT_WHIP_SETTINGS,
  stickmanContextMode,
  stickmanPhaseLabel,
  reducedMotion = false,
  onDisableStickmanWhip,
  broadcastTargetCount = 0,
  broadcastOn = false,
  onToggleBroadcast,
}) => {
  const { data: models = [] } = useModels();
  const { data: combos = {} } = useCombos();
  const { data: agents = [] } = useAgents();
  const { data: teams = [] } = useTeams();
  const { data: skills = [] } = useSkills();
  const { data: mcpServers = [] } = useMcpServers();
  const { data: providers = [], isSuccess: providersLoaded } = useProviders();
  // Only warn once the list loaded, so an offline gateway does not show a false "no provider".
  const freeSearchOnly = providersLoaded && !hasKeyedSearchProvider(providers);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState('');
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [compactOptionsOpen, setCompactOptionsOpen] = useState(false);
  const [barMode, setBarMode] = useState<ComposerBarMode>(loadComposerBarMode);
  const [promptLibraryOpen, setPromptLibraryOpen] = useState(false);
  const [promptTemplates, setPromptTemplates] = useState<PromptTemplate[]>(() =>
    loadAllPromptTemplates()
  );

  const handleChangeBarMode = (next: ComposerBarMode) => {
    setBarMode(next);
    try {
      localStorage.setItem(COMPOSER_MODE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };
  const [popoverIndex, setPopoverIndex] = useState(0);
  const [dismissedTrigger, setDismissedTrigger] = useState<string | null>(null);
  const [indexedFiles, setIndexedFiles] = useState<string[]>([]);
  const indexedProjectRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const compactOptionsBtnRef = useRef<HTMLButtonElement | null>(null);


  const {
    slashMatch,
    enabledSkills,
    projectTasks,
    cortexAvailable,
    mentionItems,
    filteredPrompts,
  } = useComposerMentions({
    input,
    session,
    gatewayConfig,
    workspaceFiles,
    skills,
    dismissedTrigger,
    indexedFiles,
    setIndexedFiles,
    indexedProjectRef,
    promptLibraryOpen,
    promptTemplates,
  });

  const showMentionPopover = mentionItems.length > 0 && !promptLibraryOpen;
  const showPromptPopover =
    promptLibraryOpen ||
    (Boolean(slashMatch) && dismissedTrigger !== input && filteredPrompts.length > 0);

  const { handleSelectMention, handleFilePick } = buildComposerAttachments({
    session,
    onUpdateSession,
    setInput,
    setAttachments,
    textareaRef,
    gatewayConfig,
    workspaceFiles,
    projectTasks,
    setPopoverIndex,
  });

  const { isOver: isFileOver, bind: fileDropBind } = useEayDrop({
    accept: (item) => item.type === DND_ITEM_TYPES.TREE_ENTRY && !item.isDir,
    onDrop: (item) => {
      if (item.type !== DND_ITEM_TYPES.TREE_ENTRY || item.isDir) return;
      void handleSelectMention({ id: `drop_${item.path}`, kind: 'file', label: item.name, path: item.path });
    },
  });

  const handleSelectPromptTemplate = (tpl: PromptTemplate) => {
    if (tpl.id.startsWith('skill_tpl_')) {
      const skName = tpl.id.slice('skill_tpl_'.length);
      onUpdateSession((prev) => ({
        ...prev,
        skills: prev.skills.includes(skName) ? prev.skills : [...prev.skills, skName],
      }));
      setInput(`@${skName} `);
    } else {
      setInput(`${tpl.body}\n\n`);
    }
    setPromptLibraryOpen(false);
    setPopoverIndex(0);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  // Grouped model choices
  const modelOptions = useMemo<ComposerModelOption[]>(
    () => buildModelOptions(models, combos, agents, modelSearch),
    [models, combos, agents, modelSearch]
  );

  const activeContextCount =
    session.skills.length +
    session.mcpServers.length +
    (session.teamId ? 1 : 0) +
    (session.redactSecrets ? 1 : 0);

  const activeAgent = useMemo(() => {
    if (!session.model.startsWith('agent/')) return null;
    const name = session.model.slice(6);
    return agents.find((a) => a.name === name) || null;
  }, [agents, session.model]);

  const inheritedAgentSkills = activeAgent?.skills || [];
  const allSkillsActive = !session.skills.includes('none') && !session.skills.includes('-');
  const isCompactPane = paneTier === 'compact';
  const isMediumPane = paneTier === 'medium';

  return (
    <div
      data-composer-tier={paneTier}
      data-whip-composer-root="true"
      className={`${
        isCompactPane ? 'px-2.5 pb-2.5 pt-1.5' : isMediumPane ? 'px-3.5 pb-3 pt-2' : 'px-5 pb-4 pt-2'
      } bg-[var(--bg-canvas)]/90 backdrop-blur-[2px] workspace-composer-wrap`}
    >
      <div className={containerWidthClass}>
        {isScrubbing && (
          <div className="mb-2 px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--accent)]/40 bg-[var(--accent-soft)] flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-primary)]">
            <span>
              Viewing snapshot {scrubCount} / {session.messages.length} · Sending a prompt will
              branch from this point
            </span>
            <button
              type="button"
              onClick={() => setScrubCount(null)}
              className="underline hover:opacity-80 shrink-0"
            >
              Back to latest
            </button>
          </div>
        )}

        {/* Active Skills & Context Strip */}
        <ComposerSkillsStrip
          session={session}
          enabledSkills={enabledSkills}
          inheritedAgentSkills={inheritedAgentSkills}
          allSkillsActive={allSkillsActive}
          onUpdateSession={onUpdateSession}
          compact={paneTier !== 'wide'}
          onOpenContextMenu={() => {
            setContextMenuOpen(true);
            setModelPickerOpen(false);
            setToolsMenuOpen(false);
          }}
        />

        <div
          {...fileDropBind}
          className={`relative rounded-[var(--radius-lg)] border bg-[var(--bg-surface)] focus-within:border-[var(--accent)]/50 transition-colors ${
            isFileOver
              ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/30'
              : 'border-[var(--border-strong)]'
          }`}
        >
          {showMentionPopover && (
            <MentionPopover
              items={mentionItems}
              activeIndex={popoverIndex % mentionItems.length}
              onSelect={(item) => void handleSelectMention(item)}
              onClose={() => setDismissedTrigger(input)}
            />
          )}
          {showPromptPopover && (
            <PromptLibraryPopover
              templates={filteredPrompts}
              activeIndex={
                filteredPrompts.length > 0 ? popoverIndex % filteredPrompts.length : 0
              }
              onSelect={handleSelectPromptTemplate}
              onCreate={(tpl) => setPromptTemplates(saveCustomPromptTemplate(tpl))}
              onDelete={(id) => setPromptTemplates(deleteCustomPromptTemplate(id))}
              onClose={() => {
                setPromptLibraryOpen(false);
                setDismissedTrigger(input);
              }}
            />
          )}
          {/* Terminal Mode Command Header Line */}
          {isTerminal && (
            <div className="px-4 pt-2.5 pb-0.5 flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-muted)]">
              <span className="break-all" title={session.model}>
                <span className="text-[var(--accent)]">$</span> eay-gateway --model{' '}
                <span className="text-[var(--text-primary)]">{session.model}</span>
                {session.teamId ? ` --team ${session.teamId}` : ''}
              </span>
              {!input && (
                <span className="inline-block w-1.5 h-3 bg-[var(--accent)] animate-terminal-caret shrink-0" />
              )}
            </div>
          )}

          {/* Attached files row */}
          {attachments.length > 0 && (
            <ComposerAttachmentsRow attachments={attachments} setAttachments={setAttachments} />
          )}

          {/* Textarea */}
          <ComposerPromptTextarea
            textareaRef={textareaRef}
            input={input}
            setInput={setInput}
            setPopoverIndex={setPopoverIndex}
            popoverIndex={popoverIndex}
            dismissedTrigger={dismissedTrigger}
            setDismissedTrigger={setDismissedTrigger}
            showMentionPopover={showMentionPopover}
            mentionItems={mentionItems}
            handleSelectMention={handleSelectMention}
            showPromptPopover={showPromptPopover}
            filteredPrompts={filteredPrompts}
            promptLibraryOpen={promptLibraryOpen}
            handleSelectPromptTemplate={handleSelectPromptTemplate}
            onUpdateSession={onUpdateSession}
            onSend={onSend}
            isCompactPane={isCompactPane}
            isTerminal={isTerminal}
            session={session}
          />

          {/* Hidden file input shared across compact, medium, and wide composer bars */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={handleFilePick}
            className="hidden"
          />

          {/* Bottom Control Bar */}
          {(() => {
            const webMode = getWebMode(session);
            const webEnabled = webMode !== 'off';
            const compactBadgeCount = activeContextCount + (webEnabled ? 1 : 0);
            return (
              <div
                data-whip-scope="composer"
                className={`flex items-center justify-between ${
                  isCompactPane ? 'gap-1.5 px-2 py-1.5' : 'gap-2 px-3 py-2'
                } border-t border-[var(--border-subtle)]/70`}
              >
                <div
                  className={`flex items-center ${
                    isCompactPane || isMediumPane ? 'gap-1 flex-nowrap' : 'gap-1.5 flex-wrap'
                  } min-w-0 flex-1`}
                >
                  {/* Model / Agent Selector */}
                  <div
                    data-whip-target="model-picker"
                    className={isCompactPane ? 'min-w-0 max-w-[116px]' : 'shrink-0'}
                  >
                    <ComposerModelPicker
                      currentModel={session.model}
                      isOpen={modelPickerOpen}
                      modelSearch={modelSearch}
                      modelOptions={modelOptions}
                      onToggle={() => {
                        setModelPickerOpen((v) => !v);
                        setContextMenuOpen(false);
                        setToolsMenuOpen(false);
                        setCompactOptionsOpen(false);
                      }}
                      onClose={() => {
                        setModelPickerOpen(false);
                        setModelSearch('');
                      }}
                      onSearchChange={setModelSearch}
                      onSelectModel={(modelId) => {
                        onUpdateSession((prev) => ({ ...prev, model: modelId }));
                        setModelPickerOpen(false);
                        setModelSearch('');
                      }}
                    />
                  </div>

                  {/* COMPACT MODE (< 360px pane): Single consolidated Prompt Options button */}
                  {isCompactPane ? (
                    <ComposerCompactOptions
                      session={session}
                      onUpdateSession={onUpdateSession}
                      webMode={webMode}
                      webEnabled={webEnabled}
                      teams={teams}
                      skills={skills}
                      mcpServers={mcpServers}
                      activeContextCount={activeContextCount}
                      contextMenuOpen={contextMenuOpen}
                      setContextMenuOpen={setContextMenuOpen}
                      setModelPickerOpen={setModelPickerOpen}
                      toolsMenuOpen={toolsMenuOpen}
                      setToolsMenuOpen={setToolsMenuOpen}
                      setPromptLibraryOpen={setPromptLibraryOpen}
                      setDismissedTrigger={setDismissedTrigger}
                      setInput={setInput}
                      textareaRef={textareaRef}
                      fileInputRef={fileInputRef}
                      barMode={barMode}
                      handleChangeBarMode={handleChangeBarMode}
                      onOpenMedia={onOpenMedia}
                      onOpenInspector={onOpenInspector}
                      compactOptionsBtnRef={compactOptionsBtnRef}
                      compactOptionsOpen={compactOptionsOpen}
                      setCompactOptionsOpen={setCompactOptionsOpen}
                      compactBadgeCount={compactBadgeCount}
                    />
                  ) : (
                    <ComposerFullControls
                      session={session}
                      onUpdateSession={onUpdateSession}
                      webMode={webMode}
                      webEnabled={webEnabled}
                      teams={teams}
                      skills={skills}
                      mcpServers={mcpServers}
                      activeContextCount={activeContextCount}
                      contextMenuOpen={contextMenuOpen}
                      setContextMenuOpen={setContextMenuOpen}
                      setModelPickerOpen={setModelPickerOpen}
                      toolsMenuOpen={toolsMenuOpen}
                      setToolsMenuOpen={setToolsMenuOpen}
                      setPromptLibraryOpen={setPromptLibraryOpen}
                      setDismissedTrigger={setDismissedTrigger}
                      setInput={setInput}
                      textareaRef={textareaRef}
                      fileInputRef={fileInputRef}
                      barMode={barMode}
                      handleChangeBarMode={handleChangeBarMode}
                      onOpenMedia={onOpenMedia}
                      onOpenInspector={onOpenInspector}
                      isMediumPane={isMediumPane}
                      freeSearchOnly={freeSearchOnly}
                      cortexAvailable={cortexAvailable}
                      promptLibraryOpen={promptLibraryOpen}
                    />
                  )}
                </div>

                {/* Send / Queue / Interrupt / Stop controls */}
                <ComposerSendControls
                  isStreaming={isStreaming}
                  busySendMode={busySendMode}
                  onToggleBusySendMode={onToggleBusySendMode}
                  queuedCount={queuedCount}
                  input={input}
                  attachments={attachments}
                  onSend={onSend}
                  handleStop={handleStop}
                  broadcastTargetCount={broadcastTargetCount}
                  broadcastOn={broadcastOn}
                  onToggleBroadcast={onToggleBroadcast}
                  isCompactPane={isCompactPane}
                  paneTier={paneTier}
                />
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
