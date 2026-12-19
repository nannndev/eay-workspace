import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CanvasArtifact, WorkspaceMode } from '../../../types/gateway';
import { EditorCursorPosition } from '../../files/FileCodeViewer';
import { HtmlPreviewRuntimeError } from '../../files/FileRichPreview';
import { detectLanguage } from '../../../lib/files/codeHighlighter';
import { computeLineDiff, getDiffStats } from '../../../lib/files/diffEngine';
import { isBinaryPreviewFile } from '../../../lib/files/fileIcons';
import {
  ArtifactVersionSnapshot,
  LIVE_URL_STORAGE_KEY,
  normalizeLiveUrl,
  resolveCanvasPreviewKind,
} from '../../../lib/workspace/canvasPanelUtils';
import { buildCanvasPanelFileActions } from '../../../hooks/workspace/buildCanvasPanelFileActions';
import { useCanvasPanelVersions } from '../../../hooks/workspace/useCanvasPanelVersions';
import { useContextMenu } from '../../ui/ContextMenuProvider';
import { CanvasPanelTabBar } from './CanvasPanelTabBar';
import { CanvasPanelLiveUrlView } from './CanvasPanelLiveUrlView';
import { CanvasPanelEmptyState } from './CanvasPanelEmptyState';
import { CanvasPanelFileToolbar } from './CanvasPanelFileToolbar';
import { CanvasPanelEditorBody } from './CanvasPanelEditorBody';
import { CanvasPanelStatusBars } from './CanvasPanelStatusBars';

interface CanvasPanelProps {
  mode: WorkspaceMode;
  artifacts: CanvasArtifact[];
  activeArtifactId: string | null;
  pendingLiveUrl?: { id: number; url: string } | null;
  onConsumePendingLiveUrl?: () => void;
  onSelectArtifact: (id: string) => void;
  onCreateArtifact: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onUpdateArtifact: (id: string, patch: Partial<CanvasArtifact>) => void;
  onDeleteArtifact: (id: string) => void;
  onSendArtifactToPrompt: (artifact: CanvasArtifact) => void;
  onSendPromptToChat?: (prompt: string) => void;
  onClose: () => void;
}

export const CanvasPanel: React.FC<CanvasPanelProps> = ({
  mode,
  artifacts,
  activeArtifactId,
  pendingLiveUrl,
  onConsumePendingLiveUrl,
  onSelectArtifact,
  onCreateArtifact,
  onUpdateArtifact,
  onDeleteArtifact,
  onSendArtifactToPrompt,
  onSendPromptToChat,
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<'code' | 'split' | 'diff' | 'preview'>('code');
  const [wrap, setWrap] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cursorPos, setCursorPos] = useState<EditorCursorPosition>({ line: 1, col: 1 });
  const [liveUrlMode, setLiveUrlMode] = useState(false);
  const [liveUrlInput, setLiveUrlInput] = useState(() => {
    try {
      return localStorage.getItem(LIVE_URL_STORAGE_KEY) || 'http://localhost:5173';
    } catch {
      return 'http://localhost:5173';
    }
  });
  const [committedUrl, setCommittedUrl] = useState(() => normalizeLiveUrl(liveUrlInput));
  const [iframeReloadKey, setIframeReloadKey] = useState(0);
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [artifactViewport, setArtifactViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [artifactReloadKey, setArtifactReloadKey] = useState(0);
  const [issueNote, setIssueNote] = useState('');

  // Highlight & Ask AI state (line range selection in Code/Split mode)
  const [selectedLines, setSelectedLines] = useState<{ start: number; end: number } | null>(null);
  const [selectionPrompt, setSelectionPrompt] = useState('');

  // Runtime errors captured from sandboxed HTML preview
  const [runtimeErrors, setRuntimeErrors] = useState<HtmlPreviewRuntimeError[]>([]);

  // Per-artifact Version History (v1, v2, v3...)
  const versionsRef = useRef<Map<string, ArtifactVersionSnapshot[]>>(new Map());
  const [versionsTick, setVersionsTick] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [compareVersionIdx, setCompareVersionIdx] = useState<number>(0);
  const historyMenuRef = useRef<HTMLDivElement>(null);

  const uploadInputRef = useRef<HTMLInputElement>(null);
  const { openContextMenu } = useContextMenu();

  const applyLiveUrl = useCallback((raw: string) => {
    const normalized = normalizeLiveUrl(raw);
    setLiveUrlInput(normalized);
    setCommittedUrl(normalized);
    setIframeReloadKey((k) => k + 1);
    try {
      localStorage.setItem(LIVE_URL_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Bridge external "Preview URL in Canvas" clicks from Markdown / Sources
  useEffect(() => {
    if (!pendingLiveUrl) return;
    setLiveUrlMode(true);
    applyLiveUrl(pendingLiveUrl.url);
    onConsumePendingLiveUrl?.();
  }, [pendingLiveUrl, applyLiveUrl, onConsumePendingLiveUrl]);

  const handleOpenUrlInLivePreview = useCallback(
    (url: string) => {
      setLiveUrlMode(true);
      applyLiveUrl(url);
    },
    [applyLiveUrl]
  );

  // Close version dropdown on outside click
  useEffect(() => {
    if (!historyOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (historyMenuRef.current && !historyMenuRef.current.contains(e.target as Node)) {
        setHistoryOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [historyOpen]);

  const sendPrompt = useCallback(
    (prompt: string) => {
      if (onSendPromptToChat) {
        onSendPromptToChat(prompt);
      } else {
        onSendArtifactToPrompt({
          id: 'canvas-note',
          title: 'canvas-prompt.md',
          language: 'markdown',
          kind: 'markdown',
          content: prompt,
          updatedAt: Date.now(),
        });
      }
    },
    [onSendPromptToChat, onSendArtifactToPrompt]
  );

  const handleSendLiveIssue = () => {
    const note = issueNote.trim();
    const prompt = note
      ? `[Live Preview @ ${committedUrl} (${viewport})]\n${note}`
      : `Inspect the live app running at ${committedUrl} (${viewport} viewport) and help me refine the UI.`;
    sendPrompt(prompt);
    setIssueNote('');
  };

  const lastAutoSwitchedIdRef = useRef<string | null>(null);
  const active = artifacts.find((a) => a.id === activeArtifactId) || artifacts[0] || null;

  const { localEditFlagRef, activeVersions } = useCanvasPanelVersions({
    artifacts,
    active,
    versionsRef,
    versionsTick,
    setVersionsTick,
  });

  // Reset transient state when switching active artifact
  useEffect(() => {
    setSelectedLines(null);
    setSelectionPrompt('');
    setRuntimeErrors([]);
    setHistoryOpen(false);
    setCompareVersionIdx(0);
  }, [active?.id]);

  // Clear runtime errors whenever HTML content changes
  useEffect(() => {
    setRuntimeErrors([]);
  }, [active?.content, artifactReloadKey]);

  const effectivePreviewKind = useMemo(() => resolveCanvasPreviewKind(active), [active]);
  const isBinaryArtifact = Boolean(
    active &&
      (effectivePreviewKind === 'image' ||
        effectivePreviewKind === 'pdf' ||
        isBinaryPreviewFile(active.title))
  );

  const baselineContent = useMemo(() => {
    if (!active) return '';
    const snap = activeVersions[Math.min(compareVersionIdx, Math.max(0, activeVersions.length - 1))];
    return snap ? snap.content : active.content;
  }, [active, activeVersions, compareVersionIdx]);

  const diffStats = useMemo(() => {
    if (!active || isBinaryArtifact || baselineContent === active.content) return null;
    return getDiffStats(computeLineDiff(baselineContent, active.content));
  }, [active, isBinaryArtifact, baselineContent]);

  const hasChanges = Boolean(diffStats?.changed);

  const langInfo = useMemo(() => {
    if (!active) return { id: 'text', label: 'Plain Text', previewKind: 'none' as const };
    const byTitle = detectLanguage(active.title);
    if (byTitle.id !== 'text' || byTitle.previewKind !== 'none') return byTitle;
    return detectLanguage(active.language || 'text');
  }, [active]);

  const lines = useMemo(
    () => (active && !isBinaryArtifact ? active.content.replace(/\r\n/g, '\n').split('\n') : []),
    [active, isBinaryArtifact]
  );

  const lineChangeMap = useMemo(() => {
    const map = new Map<number, 'add' | 'mod'>();
    if (!active || !hasChanges) return map;
    const diff = computeLineDiff(baselineContent, active.content);
    for (let i = 0; i < diff.length; i++) {
      const cur = diff[i];
      if (cur.type === 'add' && cur.newLine !== null) {
        const prev = diff[i - 1];
        map.set(cur.newLine, prev && prev.type === 'del' ? 'mod' : 'add');
      }
    }
    return map;
  }, [active, baselineContent, hasChanges]);

  const canLivePreview = effectivePreviewKind !== 'none';
  const canSplitView = canLivePreview && !isBinaryArtifact;

  // Auto-select appropriate view mode when switching artifacts
  useEffect(() => {
    if (!active) return;
    if (lastAutoSwitchedIdRef.current !== active.id) {
      lastAutoSwitchedIdRef.current = active.id;
      if (
        effectivePreviewKind === 'image' ||
        effectivePreviewKind === 'svg' ||
        effectivePreviewKind === 'csv' ||
        effectivePreviewKind === 'pdf'
      ) {
        setViewMode('preview');
        return;
      }
      if (effectivePreviewKind === 'markdown' && mode === 'research') {
        setViewMode('preview');
        return;
      }
    }
    if (isBinaryArtifact && viewMode !== 'preview') {
      setViewMode('preview');
    } else if ((viewMode === 'preview' || viewMode === 'split') && !canLivePreview) {
      setViewMode('code');
    } else if (viewMode === 'diff' && !hasChanges) {
      setViewMode('code');
    }
  }, [active, effectivePreviewKind, isBinaryArtifact, canLivePreview, viewMode, hasChanges, mode]);

  const handleSaveManualSnapshot = () => {
    if (!active || isBinaryArtifact) return;
    const list = versionsRef.current.get(active.id) || [];
    const latest = list[list.length - 1];
    if (latest && latest.content === active.content) return;
    list.push({
      version: list.length + 1,
      content: active.content,
      savedAt: Date.now(),
      label: 'Snapshot',
    });
    if (list.length > 20) list.shift();
    versionsRef.current.set(active.id, list);
    setVersionsTick((t) => t + 1);
  };

  const handleRestoreVersion = (snap: ArtifactVersionSnapshot) => {
    if (!active) return;
    localEditFlagRef.current = true;
    onUpdateArtifact(active.id, { content: snap.content });
    setHistoryOpen(false);
  };

  const handleLineClick = useCallback((lineNo: number, shiftKey: boolean) => {
    setSelectedLines((prev) => {
      if (shiftKey && prev) {
        return {
          start: Math.min(prev.start, lineNo),
          end: Math.max(prev.end, lineNo),
        };
      }
      if (prev && prev.start === lineNo && prev.end === lineNo) {
        return null;
      }
      return { start: lineNo, end: lineNo };
    });
  }, []);

  const handleSendSelectionToChat = () => {
    if (!active || !selectedLines) return;
    const snippet = lines.slice(selectedLines.start - 1, selectedLines.end).join('\n');
    const rangeLabel =
      selectedLines.start === selectedLines.end
        ? `line ${selectedLines.start}`
        : `lines ${selectedLines.start}-${selectedLines.end}`;
    const instruction =
      selectionPrompt.trim() || `Review and improve ${rangeLabel} in ${active.title}.`;
    const prompt = `[Canvas Selection: \`${active.title}:${selectedLines.start}-${selectedLines.end}\`]\n${instruction}\n\n\`\`\`${langInfo.id}\n${snippet}\n\`\`\``;
    sendPrompt(prompt);
    setSelectionPrompt('');
    setSelectedLines(null);
  };

  const handleFixRuntimeErrorInChat = () => {
    if (!active || runtimeErrors.length === 0) return;
    const errList = runtimeErrors
      .slice(-4)
      .map((e) => `- ${e.message}${e.line ? ` (line ${e.line}${e.col ? `:${e.col}` : ''})` : ''}`)
      .join('\n');
    const prompt = `Fix the runtime error(s) in Canvas artifact \`${active.title}\`:\n${errList}\n\nCurrent code:\n\`\`\`${langInfo.id}\n${active.content.slice(0, 6000)}\n\`\`\``;
    sendPrompt(prompt);
  };

  const handleRuntimeError = useCallback((err: HtmlPreviewRuntimeError) => {
    setRuntimeErrors((prev) => {
      if (prev.some((p) => p.message === err.message && p.line === err.line)) {
        return prev;
      }
      return [...prev.slice(-9), err];
    });
  }, []);


  const {
    handleUploadLocalFile,
    handleCreateDefault,
    handleCopy,
    handleDownload,
    handleExportPdf,
  } = buildCanvasPanelFileActions({
    mode,
    active,
    isBinaryArtifact,
    effectivePreviewKind,
    onCreateArtifact,
    setViewMode,
    setCopied,
  });

  const currentVersionNumber = activeVersions.length || 1;
  const showHtmlViewportBar =
    effectivePreviewKind === 'html' && (viewMode === 'preview' || viewMode === 'split');

  return (
    <aside className="w-full flex flex-col h-full border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] min-w-0">
      <input
        ref={uploadInputRef}
        type="file"
        onChange={handleUploadLocalFile}
        className="hidden"
      />

      {/* Top tab bar */}
      <CanvasPanelTabBar
        liveUrlMode={liveUrlMode}
        setLiveUrlMode={setLiveUrlMode}
        artifacts={artifacts}
        active={active}
        versionsRef={versionsRef}
        openContextMenu={openContextMenu}
        onSendArtifactToPrompt={onSendArtifactToPrompt}
        onDeleteArtifact={onDeleteArtifact}
        onSelectArtifact={onSelectArtifact}
        handleCreateDefault={handleCreateDefault}
        uploadInputRef={uploadInputRef}
        onClose={onClose}
      />

      {/* Live Localhost / Web URL Preview Mode */}
      {liveUrlMode ? (
        <CanvasPanelLiveUrlView
          liveUrlInput={liveUrlInput}
          setLiveUrlInput={setLiveUrlInput}
          applyLiveUrl={applyLiveUrl}
          setIframeReloadKey={setIframeReloadKey}
          viewport={viewport}
          setViewport={setViewport}
          committedUrl={committedUrl}
          iframeReloadKey={iframeReloadKey}
          issueNote={issueNote}
          setIssueNote={setIssueNote}
          handleSendLiveIssue={handleSendLiveIssue}
        />
      ) : !active ? (
        <CanvasPanelEmptyState
          mode={mode}
          handleCreateDefault={handleCreateDefault}
          setLiveUrlMode={setLiveUrlMode}
          uploadInputRef={uploadInputRef}
        />
      ) : (
        <>
          {/* File toolbar */}
          <CanvasPanelFileToolbar
            active={active}
            onUpdateArtifact={onUpdateArtifact}
            isBinaryArtifact={isBinaryArtifact}
            historyMenuRef={historyMenuRef}
            historyOpen={historyOpen}
            setHistoryOpen={setHistoryOpen}
            currentVersionNumber={currentVersionNumber}
            handleSaveManualSnapshot={handleSaveManualSnapshot}
            activeVersions={activeVersions}
            setCompareVersionIdx={setCompareVersionIdx}
            setViewMode={setViewMode}
            handleRestoreVersion={handleRestoreVersion}
            canLivePreview={canLivePreview}
            canSplitView={canSplitView}
            viewMode={viewMode}
            hasChanges={hasChanges}
            diffStats={diffStats}
            localEditFlagRef={localEditFlagRef}
            baselineContent={baselineContent}
            compareVersionIdx={compareVersionIdx}
            wrap={wrap}
            setWrap={setWrap}
            onSendArtifactToPrompt={onSendArtifactToPrompt}
            handleCopy={handleCopy}
            copied={copied}
            handleExportPdf={handleExportPdf}
            handleDownload={handleDownload}
            onDeleteArtifact={onDeleteArtifact}
          />

          <CanvasPanelEditorBody
            mode={mode}
            active={active}
            showHtmlViewportBar={showHtmlViewportBar}
            artifactViewport={artifactViewport}
            setArtifactViewport={setArtifactViewport}
            artifactReloadKey={artifactReloadKey}
            setArtifactReloadKey={setArtifactReloadKey}
            viewMode={viewMode}
            setViewMode={setViewMode}
            canSplitView={canSplitView}
            canLivePreview={canLivePreview}
            hasChanges={hasChanges}
            isBinaryArtifact={isBinaryArtifact}
            lines={lines}
            langInfo={langInfo}
            wrap={wrap}
            lineChangeMap={lineChangeMap}
            selectedLines={selectedLines}
            localEditFlagRef={localEditFlagRef}
            onUpdateArtifact={onUpdateArtifact}
            handleLineClick={handleLineClick}
            setCursorPos={setCursorPos}
            effectivePreviewKind={effectivePreviewKind}
            handleOpenUrlInLivePreview={handleOpenUrlInLivePreview}
            handleRuntimeError={handleRuntimeError}
            baselineContent={baselineContent}
          />

          <CanvasPanelStatusBars
            active={active}
            runtimeErrors={runtimeErrors}
            setRuntimeErrors={setRuntimeErrors}
            handleFixRuntimeErrorInChat={handleFixRuntimeErrorInChat}
            selectedLines={selectedLines}
            setSelectedLines={setSelectedLines}
            isBinaryArtifact={isBinaryArtifact}
            selectionPrompt={selectionPrompt}
            setSelectionPrompt={setSelectionPrompt}
            handleSendSelectionToChat={handleSendSelectionToChat}
            currentVersionNumber={currentVersionNumber}
            lines={lines}
            hasChanges={hasChanges}
            viewMode={viewMode}
            cursorPos={cursorPos}
            langInfo={langInfo}
          />
        </>
      )}
    </aside>
  );
};
