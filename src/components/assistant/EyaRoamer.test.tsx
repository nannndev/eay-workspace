// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EyaRoamer, pickCozyWaypoint } from './EyaRoamer';
import type { GatewayHealth } from '../../types/gateway';
import type { AssistantLiveState } from './Eya';

const ONLINE: GatewayHealth = { status: 'ok', version: '0.5.0' };
const OFFLINE: GatewayHealth = { status: 'offline' };

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('pickCozyWaypoint', () => {
  it('picks waypoints safely inside viewport bounds and avoids the open assistant drawer', () => {
    for (let i = 0; i < 30; i++) {
      const pClosed = pickCozyWaypoint(1280, 800, false, () => (i % 10) / 10);
      expect(pClosed.x).toBeGreaterThanOrEqual(22);
      expect(pClosed.x).toBeLessThanOrEqual(1280 - 56 - 22);
      expect(pClosed.y).toBeGreaterThanOrEqual(68);
      expect(pClosed.y).toBeLessThanOrEqual(800 - 56 - 22);

      const pOpen = pickCozyWaypoint(1280, 800, true, () => (i % 10) / 10);
      expect(pOpen.x).toBeLessThanOrEqual(1280 - 56 - 445);
    }
  });
});

describe('EyaRoamer', () => {
  it('renders nothing when docked and immediately starts strolling when roaming (even when gateway is offline)', () => {
    const onOpen = vi.fn();
    const onRequestDock = vi.fn();
    const onArrived = vi.fn();

    const { container, rerender } = render(
      <EyaRoamer
        phase="docked"
        health={OFFLINE}
        onOpenAssistant={onOpen}
        onRequestReturnToDock={onRequestDock}
        onArrivedAtDock={onArrived}
      />
    );
    expect(container.querySelector('[data-eya-roamer]')).toBeNull();

    rerender(
      <EyaRoamer
        phase="roaming"
        health={OFFLINE}
        projectName="EAY Workspace"
        onOpenAssistant={onOpen}
        onRequestReturnToDock={onRequestDock}
        onArrivedAtDock={onArrived}
      />
    );

    const overlay = container.querySelector('[data-eya-roamer="roaming"]');
    expect(overlay).toBeTruthy();
    expect(overlay?.getAttribute('data-eya-walking')).toBe('true');
    expect(overlay?.getAttribute('data-eya-state')).toBe('idle');
    expect(container.querySelector('[data-eya-style="cozy-3d"]')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('EAY Workspace');
  });

  it('reveals hover Chat and Dock buttons, opens chat on double-click, and requests animated return on Dock click', () => {
    const onOpen = vi.fn();
    const onRequestDock = vi.fn();
    const onArrived = vi.fn();

    render(
      <EyaRoamer
        phase="roaming"
        health={ONLINE}
        onOpenAssistant={onOpen}
        onRequestReturnToDock={onRequestDock}
        onArrivedAtDock={onArrived}
      />
    );

    const actor = screen.getByRole('region', { name: /Eya roaming companion/i });
    fireEvent.doubleClick(actor);
    expect(onOpen).toHaveBeenCalledTimes(1);

    fireEvent.mouseEnter(actor);
    fireEvent.click(screen.getByRole('button', { name: /Chat with Eya/i }));
    expect(onOpen).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: /Call Eya back to sidebar/i }));
    expect(onRequestDock).toHaveBeenCalledTimes(1);
    expect(onArrived).not.toHaveBeenCalled();
  });

  it('walks back to the sidebar dock anchor and completes tuck-in animation before firing onArrivedAtDock', () => {
    vi.useFakeTimers();
    const onArrived = vi.fn();

    // Place a mock sidebar dock anchor in the DOM
    const anchorEl = document.createElement('div');
    anchorEl.setAttribute('data-eya-dock-anchor', 'true');
    anchorEl.getBoundingClientRect = () =>
      ({
        left: 24,
        top: 620,
        width: 48,
        height: 48,
        right: 72,
        bottom: 668,
        x: 24,
        y: 620,
        toJSON: () => {},
      }) as DOMRect;
    document.body.appendChild(anchorEl);

    try {
      const { container, rerender } = render(
        <EyaRoamer
          phase="roaming"
          health={ONLINE}
          reducedMotion
          onOpenAssistant={vi.fn()}
          onRequestReturnToDock={vi.fn()}
          onArrivedAtDock={onArrived}
        />
      );

      rerender(
        <EyaRoamer
          phase="returning"
          health={ONLINE}
          reducedMotion
          onOpenAssistant={vi.fn()}
          onRequestReturnToDock={vi.fn()}
          onArrivedAtDock={onArrived}
        />
      );

      const overlay = container.querySelector('[data-eya-roamer="returning"]');
      expect(overlay).toBeTruthy();
      expect(overlay?.getAttribute('data-eya-tucking')).toBe('true');
      expect(onArrived).not.toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(60);
      });
      expect(onArrived).toHaveBeenCalledTimes(1);
    } finally {
      document.body.removeChild(anchorEl);
    }
  });

  it('mirrors AssistantPanel visual reactions while roaming', () => {
    const assistantState: AssistantLiveState = {
      mood: 'error',
      streaming: false,
      listening: false,
      justCompleted: false,
      pendingApprovalsCount: 0,
      error: 'Tool failed',
      sentiment: 'error',
      reaction: 'wince',
      reactionNonce: 1,
      lastActivityAt: Date.now(),
    };

    const { container } = render(
      <EyaRoamer
        phase="roaming"
        health={ONLINE}
        assistantState={assistantState}
        onOpenAssistant={vi.fn()}
        onRequestReturnToDock={vi.fn()}
        onArrivedAtDock={vi.fn()}
      />
    );

    expect(container.querySelector('[data-eya-reaction="wince"]')).toBeTruthy();
    expect(container.querySelector('.eya-react-wince')).toBeTruthy();
  });

  it('displays a clickable session notification bubble while roaming and jumps to the session on click', () => {
    const onOpenSession = vi.fn();
    const onDismiss = vi.fn();

    const { container } = render(
      <EyaRoamer
        phase="roaming"
        health={ONLINE}
        sessionNotice={{
          id: 'done:sess-99:run-9',
          sessionId: 'sess-99',
          projectId: 'proj-9',
          title: 'Build Dashboard',
          kind: 'done',
          updatedAt: Date.now(),
        }}
        onOpenSession={onOpenSession}
        onDismissSessionNotice={onDismiss}
        onOpenAssistant={vi.fn()}
        onRequestReturnToDock={vi.fn()}
        onArrivedAtDock={vi.fn()}
      />
    );

    expect(container.querySelector('[data-eya-session-bubble="done"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Session done: Build Dashboard/i }));
    expect(onOpenSession).toHaveBeenCalledWith('proj-9', 'sess-99');
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('pauses waddle smoothly on hover, stays awake with fixed 56x56 box, and absorbs brief mouseLeave jitter', () => {
    vi.useFakeTimers();

    const { container, rerender } = render(
      <EyaRoamer
        phase="docked"
        health={OFFLINE}
        onOpenAssistant={vi.fn()}
        onRequestReturnToDock={vi.fn()}
        onArrivedAtDock={vi.fn()}
      />
    );

    rerender(
      <EyaRoamer
        phase="roaming"
        health={OFFLINE}
        onOpenAssistant={vi.fn()}
        onRequestReturnToDock={vi.fn()}
        onArrivedAtDock={vi.fn()}
      />
    );

    const overlay = container.querySelector('[data-eya-roamer="roaming"]');
    const actor = screen.getByRole('region', { name: /Eya roaming companion/i });

    expect(overlay?.getAttribute('data-eya-walking')).toBe('true');
    expect(actor.style.width).toBe('56px');
    expect(actor.style.height).toBe('56px');

    // Hovering pauses walking waddle, keeps Eya awake (idle, not offline), and reveals floating controls
    fireEvent.mouseEnter(actor);
    expect(overlay?.getAttribute('data-eya-walking')).toBe('false');
    expect(overlay?.getAttribute('data-eya-state')).toBe('idle');
    expect(container.querySelector('[data-eya-roam-controls="true"]')).toBeTruthy();
    expect(container.querySelector('.eya-waddle')).toBeNull();

    // Brief mouseLeave + mouseEnter within grace window does not flicker/unmount controls
    fireEvent.mouseLeave(actor);
    act(() => {
      vi.advanceTimersByTime(80);
    });
    expect(container.querySelector('[data-eya-roam-controls="true"]')).toBeTruthy();

    fireEvent.mouseEnter(actor);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(container.querySelector('[data-eya-roam-controls="true"]')).toBeTruthy();

    // Leaving past the grace window cleanly resumes walking
    fireEvent.mouseLeave(actor);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(overlay?.getAttribute('data-eya-walking')).toBe('true');
  });
});
