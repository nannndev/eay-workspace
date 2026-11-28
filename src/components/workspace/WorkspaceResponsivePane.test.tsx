// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { DndContext } from '@dnd-kit/core';
import {
  getPaneWidthTier,
  PANE_COMPACT_MAX_WIDTH,
  PANE_MEDIUM_MAX_WIDTH,
} from '../../hooks/ui/useContainerWidth';
import { WorkspaceView } from './WorkspaceView';
import { ChatSessionPane } from './ChatSessionPane';
import { PaneTabBar } from './PaneTabBar';
import { createSession } from '../../lib/workspace/workspaceStore';
import { loadAppearance } from '../../lib/theme/themeEngine';
import { WorkspaceSession } from '../../types/gateway';
import { WorkspaceLeafPane } from '../../lib/workspace/workspaceLayout';
import { renderWithGateway } from '../../test/render';
import { ChatStreamController } from '../../hooks/workspace/useChatStream';

afterEach(cleanup);

beforeEach(() => {
  localStorage.clear();
  Element.prototype.scrollIntoView = () => {};
});

function createStubChatController(): ChatStreamController {
  return {
    activeRunsBySession: {},
    isSessionStreaming: () => false,
    getActiveRunId: () => null,
    send: vi.fn(async () => {}),
    stop: vi.fn(),
  };
}

function MultiPaneGatewayHarness() {
  const [sessions, setSessions] = useState<WorkspaceSession[]>(() => [
    createSession('vibe', 'proj_1', { id: 'sess_a', title: 'Auth Refactor' }),
    createSession('research', 'proj_1', { id: 'sess_b', title: 'API Notes' }),
  ]);
  const [activeId, setActiveId] = useState('sess_a');
  const activeSession = sessions.find((s) => s.id === activeId) || sessions[0];

  const handleCreate = () => {
    const nextNum = sessions.length + 1;
    const created = createSession('vibe', 'proj_1', {
      id: `sess_${nextNum}`,
      title: `Chat Session ${nextNum}`,
    });
    setSessions((prev) => [created, ...prev]);
    setActiveId(created.id);
    return created.id;
  };

  return (
    <WorkspaceView
      session={activeSession}
      allSessions={sessions}
      projectName="Demo Project"
      appearance={loadAppearance()}
      showCanvas={false}
      onToggleCanvas={() => {}}
      onUpdateSession={(fn) =>
        setSessions((prev) => prev.map((s) => (s.id === activeSession.id ? fn(s) : s)))
      }
      onUpdateSessionById={(sid, fn) =>
        setSessions((prev) => prev.map((s) => (s.id === sid ? fn(s) : s)))
      }
      onSelectSession={(sid) => setActiveId(sid)}
      onCreateSessionInProject={handleCreate}
      onOpenGatewaySettings={() => {}}
    />
  );
}

describe('Workspace responsive split-pane adaptation', () => {
  it('classifies container widths into compact, medium, and wide tiers cleanly', () => {
    expect(getPaneWidthTier(0)).toBe('wide');
    expect(getPaneWidthTier(-10)).toBe('wide');
    expect(getPaneWidthTier(240)).toBe('compact');
    expect(getPaneWidthTier(PANE_COMPACT_MAX_WIDTH - 1)).toBe('compact');
    expect(getPaneWidthTier(PANE_COMPACT_MAX_WIDTH)).toBe('medium');
    expect(getPaneWidthTier(420)).toBe('medium');
    expect(getPaneWidthTier(PANE_MEDIUM_MAX_WIDTH - 1)).toBe('medium');
    expect(getPaneWidthTier(PANE_MEDIUM_MAX_WIDTH)).toBe('wide');
    expect(getPaneWidthTier(780)).toBe('wide');
  });

  it('hoists at most ONE shared gateway banner across multi-pane splits instead of duplicating per pane', async () => {
    const user = userEvent.setup();
    const { container } = renderWithGateway(<MultiPaneGatewayHarness />);

    // Split twice to create 3 side-by-side panes
    await user.click(screen.getByRole('button', { name: 'Split pane right' }));
    const splitRightBtns = screen.getAllByRole('button', { name: 'Split pane right' });
    await user.click(splitRightBtns[splitRightBtns.length - 1]);

    expect(container.querySelectorAll('[data-workspace-pane-id]')).toHaveLength(3);
    // Gateway banner should appear at most once globally (not 3x inside panes)
    expect(container.querySelectorAll('[data-workspace-gateway-banner="true"]').length).toBeLessThanOrEqual(1);
    // Inside individual panes, no duplicated gateway banners exist
    const panes = container.querySelectorAll('[data-workspace-pane-id]');
    panes.forEach((pane) => {
      expect(pane.textContent).not.toContain('Gateway unreachable');
    });
  });

  it('collapses utility bar and composer controls into clean popovers inside compact narrow panes', async () => {
    const user = userEvent.setup();
    const session = createSession('vibe', 'proj_1', { id: 'sess_compact', title: 'Narrow Pane' });
    const onUpdateSession = vi.fn();

    renderWithGateway(
      <ChatSessionPane
        session={session}
        allSessions={[session]}
        gatewaySessions={[]}
        projectName="Compact Project"
        appearance={loadAppearance()}
        onUpdateAppearance={() => {}}
        chat={createStubChatController()}
        compactLayout={false}
        onUpdateSession={onUpdateSession}
        onOpenGatewaySettings={() => {}}
        onOpenArtifact={() => {}}
        splitLayoutVisible={true}
        splitPaneCount={3}
        onToggleSplitLayout={() => {}}
        showGatewayBanner={false}
        paneWidth={240}
      />
    );

    // Compact utility bar replaces 4 inline mode buttons with a single mode dropdown
    const modeTrigger = screen.getByRole('button', { name: /Workspace mode: Code/i });
    expect(modeTrigger).toBeTruthy();
    await user.click(modeTrigger);
    await user.click(screen.getByRole('menuitem', { name: 'Research' }));
    expect(onUpdateSession).toHaveBeenCalled();

    // Compact utility controls fold Activity, Split Layout, and Sound into one consolidated menu
    const utilityMenuTrigger = screen.getByRole('button', { name: 'Session utility controls' });
    await user.click(utilityMenuTrigger);
    expect(screen.getByRole('menuitem', { name: /Activity History/i })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Split Layout/i })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Agent Sound/i })).toBeTruthy();

    // Compact composer folds Web, Context, Attach, Mention, and Tools into a single Prompt options menu
    const promptOptionsTrigger = screen.getByRole('button', { name: 'Prompt options' });
    await user.click(promptOptionsTrigger);
    expect(screen.getByRole('menuitem', { name: /Web Search/i })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Context & Skills/i })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Attach File/i })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Mention File/i })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Reasoning, Mode & Tools/i })).toBeTruthy();
  });

  it('keeps the active tab visible and consolidates pane split actions into More pane actions on narrow PaneTabBar', async () => {
    const user = userEvent.setup();
    const session = createSession('vibe', 'proj_1', { id: 'sess_1', title: 'Untitled Build' });
    const pane: WorkspaceLeafPane = {
      type: 'leaf',
      id: 'pane_1',
      tabs: [{ id: 'session:sess_1', kind: 'session', sessionId: 'sess_1' }],
      activeTabId: 'session:sess_1',
    };
    const onSplitPaneRight = vi.fn();
    const onNewChatInPane = vi.fn();

    renderWithGateway(
      <DndProvider backend={HTML5Backend}>
        <DndContext>
          <PaneTabBar
            pane={pane}
            isFocused={true}
            totalPanes={3}
            sessionsById={new Map([[session.id, session]])}
            projectSessions={[session]}
            isSessionStreaming={() => false}
            onSelectTab={() => {}}
            onCloseTab={() => {}}
            onDropTreeFileInPane={() => {}}
            onDropSidebarSessionInPane={() => {}}
            onNewChatInPane={onNewChatInPane}
            onOpenExistingSessionInPane={() => {}}
            onSplitPaneRight={onSplitPaneRight}
            onSplitPaneDown={() => {}}
            onSwapPaneWithNext={() => {}}
            onClosePane={() => {}}
            onEqualizePanes={() => {}}
            onFlattenLayout={() => {}}
            paneWidth={240}
          />
        </DndContext>
      </DndProvider>
    );

    // Tab title remains visible and un-crushed
    expect(screen.getByRole('tab', { name: /Untitled Build/i })).toBeTruthy();
    // Individual split buttons are folded away in compact bar
    expect(screen.queryByRole('button', { name: 'Split pane right' })).toBeNull();
    // Close pane and consolidated More pane actions menu remain accessible
    expect(screen.getByRole('button', { name: 'Close pane' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'More pane actions' }));
    await user.click(screen.getByRole('menuitem', { name: /Split Right/i }));
    expect(onSplitPaneRight).toHaveBeenCalledWith('pane_1');

    await user.click(screen.getByRole('button', { name: 'More pane actions' }));
    await user.click(screen.getByRole('menuitem', { name: /New Chat Tab/i }));
    expect(onNewChatInPane).toHaveBeenCalledWith('pane_1');
  });
});
