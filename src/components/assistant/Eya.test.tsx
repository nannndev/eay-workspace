// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AssistantLiveState, Eya, resolveEyaSidebarState } from './Eya';
import type { GatewayHealth } from '../../types/gateway';
import type { EyaSessionNotice } from '../../hooks/workspace/useEyaSessionNotice';

const ONLINE: GatewayHealth = { status: 'ok', version: '0.5.0' };
const OFFLINE: GatewayHealth = { status: 'offline' };

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('resolveEyaSidebarState', () => {
  it('prioritizes offline, approvals, streaming, active runs, errors, completion, listening, and sleeping', () => {
    expect(
      resolveEyaSidebarState({
        health: OFFLINE,
        approvalsCount: 2,
        activeRunsCount: 1,
        hasSessionError: false,
        isSleeping: false,
        assistantOpen: false,
      }).mood
    ).toBe('offline');

    expect(
      resolveEyaSidebarState({
        health: ONLINE,
        approvalsCount: 1,
        activeRunsCount: 2,
        hasSessionError: false,
        isSleeping: false,
        assistantOpen: false,
      })
    ).toMatchObject({ mood: 'approval', isActiveGlow: true });

    const streamingState: AssistantLiveState = {
      mood: 'thinking',
      streaming: true,
      listening: false,
      justCompleted: false,
      pendingApprovalsCount: 0,
      error: '',
      activeToolLabel: 'set theme',
      lastActivityAt: Date.now(),
    };
    expect(
      resolveEyaSidebarState({
        health: ONLINE,
        assistantState: streamingState,
        approvalsCount: 0,
        activeRunsCount: 0,
        hasSessionError: false,
        isSleeping: true,
        assistantOpen: true,
      })
    ).toMatchObject({ mood: 'thinking', isActiveGlow: true, statusLabel: 'Running set theme…' });

    expect(
      resolveEyaSidebarState({
        health: ONLINE,
        approvalsCount: 0,
        activeRunsCount: 0,
        hasSessionError: false,
        isSleeping: true,
        assistantOpen: false,
      })
    ).toMatchObject({ mood: 'sleeping', isActiveGlow: false });
  });
});

describe('Eya sidebar component', () => {
  it('renders a compact expression-only 3D character without visible Eya name or Offline status text', () => {
    const { container, rerender } = render(<Eya health={OFFLINE} />);

    expect(container.querySelector('[data-eya-sidebar="expanded"]')).toBeTruthy();
    expect(container.querySelector('[data-eya-style="cozy-3d"]')).toBeTruthy();
    expect(container.querySelector('[data-eya-state="offline"]')).toBeTruthy();
    expect(container.querySelector('.eya-sleep-z')).toBeTruthy();
    expect(screen.queryByText(/^Eya$/i)).toBeNull();
    expect(screen.queryByText(/Offline/i)).toBeNull();

    rerender(<Eya health={ONLINE} />);
    expect(container.querySelector('.eya-float')).toBeTruthy();
    expect(container.querySelector('.eya-blink')).toBeTruthy();
    expect(container.querySelector('.eya-orb-glow')).toBeTruthy();
  });

  it('glows actively when AssistantPanel is streaming and communicates state via expression and aria-label', () => {
    const assistantState: AssistantLiveState = {
      mood: 'thinking',
      streaming: true,
      listening: false,
      justCompleted: false,
      pendingApprovalsCount: 0,
      error: '',
      activeToolLabel: 'list providers',
      lastActivityAt: Date.now(),
    };

    const { container } = render(
      <Eya health={ONLINE} assistantState={assistantState} assistantOpen />
    );

    const dock = container.querySelector('[data-eya-sidebar="expanded"]');
    expect(dock?.getAttribute('data-eya-active')).toBe('true');
    expect(dock?.getAttribute('data-eya-state')).toBe('thinking');
    expect(screen.getByRole('button', { name: /Running list providers/i })).toBeTruthy();
    expect(container.querySelectorAll('.eya-orb-glow').length).toBeGreaterThanOrEqual(2);
  });

  it('drifts into sleeping mode when idle past idleSleepAfterMs and wakes on system event or click', () => {
    vi.useFakeTimers();
    const onToggle = vi.fn();

    const { container, rerender } = render(
      <Eya health={ONLINE} idleSleepAfterMs={5000} onToggleAssistant={onToggle} />
    );

    expect(container.querySelector('[data-eya-state="idle"]')).toBeTruthy();
    expect(container.querySelector('.eya-blink')).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(5100);
    });

    expect(container.querySelector('[data-eya-state="sleeping"]')).toBeTruthy();
    expect(container.querySelector('.eya-sleep-z')).toBeTruthy();

    // System event wakes Eya back up
    rerender(
      <Eya
        health={ONLINE}
        idleSleepAfterMs={5000}
        liveEvents={[{ id: 'ev-1', phase: 'thinking', ts: Date.now() }]}
        onToggleAssistant={onToggle}
      />
    );
    expect(container.querySelector('[data-eya-state="idle"]')).toBeTruthy();

    // Clicking the compact companion trigger toggles AssistantPanel
    fireEvent.click(screen.getByRole('button', { name: /Open Eya assistant/i }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('supports compact mini-rail variant and reacts to workspace runs & approvals', () => {
    const onToggle = vi.fn();
    const { container } = render(
      <Eya
        variant="rail"
        health={ONLINE}
        activeRunsCount={2}
        onToggleAssistant={onToggle}
      />
    );

    const rail = container.querySelector('[data-eya-sidebar="rail"]');
    expect(rail?.getAttribute('data-eya-active')).toBe('true');
    expect(rail?.getAttribute('data-eya-state')).toBe('thinking');

    fireEvent.click(screen.getByRole('button', { name: /2 active streams/i }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('renders subtle nod reaction for approval sentiment and wince reaction for stream errors', () => {
    const nodState: AssistantLiveState = {
      mood: 'happy',
      streaming: false,
      listening: false,
      justCompleted: true,
      pendingApprovalsCount: 0,
      error: '',
      sentiment: 'approval',
      reaction: 'nod',
      reactionNonce: 1,
      lastActivityAt: Date.now(),
    };

    const { container, rerender } = render(<Eya health={ONLINE} assistantState={nodState} />);
    expect(container.querySelector('[data-eya-reaction="nod"]')).toBeTruthy();
    expect(container.querySelector('.eya-react-nod')).toBeTruthy();

    const winceState: AssistantLiveState = {
      ...nodState,
      mood: 'error',
      justCompleted: false,
      sentiment: 'error',
      reaction: 'wince',
      reactionNonce: 2,
    };

    rerender(<Eya health={ONLINE} assistantState={winceState} />);
    expect(container.querySelector('[data-eya-reaction="wince"]')).toBeTruthy();
    expect(container.querySelector('.eya-react-wince')).toBeTruthy();
  });

  it('winces automatically when an error event arrives in liveEvents stream and clears after timeout', () => {
    vi.useFakeTimers();
    const { container, rerender } = render(<Eya health={ONLINE} liveEvents={[]} />);

    expect(container.querySelector('[data-eya-reaction="none"]')).toBeTruthy();

    rerender(
      <Eya
        health={ONLINE}
        liveEvents={[
          {
            id: 'err-evt-1',
            phase: 'calling_tool',
            ts: Date.now(),
            meta: { output_preview: 'Error: failed to execute tool' },
          },
        ]}
      />
    );

    expect(container.querySelector('[data-eya-reaction="wince"]')).toBeTruthy();
    expect(container.querySelector('.eya-react-wince')).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(1600);
    });
    expect(container.querySelector('[data-eya-reaction="none"]')).toBeTruthy();
  });

  it('shows a clickable session bubble for running or finished sessions that navigates straight to the session', () => {
    const onOpenSession = vi.fn();
    const onDismiss = vi.fn();
    const doneNotice: EyaSessionNotice = {
      id: 'done:sess-7:run-1',
      sessionId: 'sess-7',
      projectId: 'proj-2',
      title: 'Fix OAuth Flow',
      kind: 'done',
      updatedAt: Date.now(),
    };

    const { container } = render(
      <Eya
        health={ONLINE}
        sessionNotice={doneNotice}
        onOpenSession={onOpenSession}
        onDismissSessionNotice={onDismiss}
      />
    );

    expect(container.querySelector('[data-eya-session-bubble="done"]')).toBeTruthy();
    expect(container.querySelector('[data-eya-state="happy"]')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Session done: Fix OAuth Flow/i }));
    expect(onOpenSession).toHaveBeenCalledWith('proj-2', 'sess-7');
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('toggles roaming mode from the compact sidebar dock and marks dock anchor for smooth walk-home', () => {
    const onToggleRoaming = vi.fn();
    const { container, rerender } = render(
      <Eya health={ONLINE} roamPhase="docked" onToggleRoaming={onToggleRoaming} />
    );

    expect(container.querySelector('[data-eya-dock-anchor="true"]')).toBeTruthy();

    const roamBtn = screen.getByRole('button', { name: /Let Eya roam around workspace/i });
    fireEvent.click(roamBtn);
    expect(onToggleRoaming).toHaveBeenCalledTimes(1);

    rerender(<Eya health={ONLINE} roamPhase="roaming" onToggleRoaming={onToggleRoaming} />);
    expect(container.querySelector('[data-eya-roaming="true"]')).toBeTruthy();
    expect(container.querySelector('[data-eya-roam-phase="roaming"]')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Return Eya to sidebar/i }));
    expect(onToggleRoaming).toHaveBeenCalledTimes(2);

    rerender(<Eya health={ONLINE} roamPhase="returning" onToggleRoaming={onToggleRoaming} />);
    expect(container.querySelector('[data-eya-roam-phase="returning"]')).toBeTruthy();
  });
});
