// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StickmanWhipStage } from './StickmanWhipStage';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('StickmanWhipStage', () => {
  it('renders only when both isStreaming and enabled are true', () => {
    const { container, rerender } = render(
      <StickmanWhipStage isStreaming={false} enabled modelLabel="agent/coder" />
    );
    expect(container.querySelector('[data-stickman-whip="active"]')).toBeNull();

    rerender(<StickmanWhipStage isStreaming enabled={false} modelLabel="agent/coder" />);
    expect(container.querySelector('[data-stickman-whip="active"]')).toBeNull();

    rerender(
      <StickmanWhipStage
        isStreaming
        enabled
        modelLabel="agent/coder"
        phaseLabel="Thinking…"
      />
    );
    expect(container.querySelector('[data-stickman-whip="active"]')).toBeTruthy();
    expect(container.querySelector('[data-stickman-target="true"]')).toBeTruthy();
    expect(container.querySelector('.stickman-whip-target')).toBeTruthy();
    expect(screen.getByText('coder')).toBeTruthy();
    expect(screen.getByText('Thinking…')).toBeTruthy();
  });

  it('activates temporary turbo whip overdrive when clicking the stickman', () => {
    vi.useFakeTimers();

    const { container } = render(
      <StickmanWhipStage isStreaming enabled modelLabel="claude-sonnet-4" />
    );

    const stage = container.querySelector('[data-stickman-whip="active"]');
    expect(stage?.getAttribute('data-stickman-turbo')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: /Boost stickman whip speed/i }));
    expect(stage?.getAttribute('data-stickman-turbo')).toBe('true');
    expect(screen.getByText('Overdrive!')).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(stage?.getAttribute('data-stickman-turbo')).toBe('false');
  });

  it('supports one-click disable callback and ASCII terminal rendering', () => {
    const onDisable = vi.fn();

    const { container } = render(
      <StickmanWhipStage
        isStreaming
        enabled
        isTerminal
        modelLabel="gpt-5"
        onDisable={onDisable}
      />
    );

    expect(container.querySelector('[data-stickman-ascii="true"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Turn off stickman whip animation/i }));
    expect(onDisable).toHaveBeenCalledTimes(1);
  });

  it('applies custom whip speed, frequency cadence, and impact sound attributes', () => {
    const { container } = render(
      <StickmanWhipStage
        isStreaming
        enabled
        whipSettings={{ speed: 1.5, frequency: 'burst', sound: 'boing' }}
        modelLabel="claude-sonnet-4"
      />
    );

    const stage = container.querySelector('[data-stickman-whip="active"]') as HTMLElement | null;
    expect(stage?.getAttribute('data-whip-speed')).toBe('1.5');
    expect(stage?.getAttribute('data-whip-frequency')).toBe('burst');
    expect(stage?.getAttribute('data-whip-sound')).toBe('boing');
    expect(stage?.style.getPropertyValue('--whip-cycle')).toBe('767ms');
    expect(stage?.style.getPropertyValue('--whip-iterations')).toBe('1');
  });

  it('adapts rhythm, callout, and pause behavior when Smart Context is active', () => {
    const { container, rerender } = render(
      <StickmanWhipStage
        isStreaming
        enabled
        whipSettings={{ speed: 1, frequency: 'rapid', sound: 'crack', smartMode: true }}
        contextMode="waiting_approval"
        modelLabel="claude-sonnet-4"
      />
    );

    const getStage = () => container.querySelector('[data-stickman-whip="active"]') as HTMLElement | null;
    expect(getStage()?.getAttribute('data-whip-smart')).toBe('true');
    expect(getStage()?.getAttribute('data-whip-context')).toBe('waiting_approval');
    expect(getStage()?.getAttribute('data-whip-paused')).toBe('true');
    expect(screen.getByText('Waiting for you…')).toBeTruthy();

    rerender(
      <StickmanWhipStage
        isStreaming
        enabled
        whipSettings={{ speed: 1, frequency: 'steady', sound: 'crack', smartMode: true }}
        contextMode="stalled"
        modelLabel="claude-sonnet-4"
      />
    );
    expect(getStage()?.getAttribute('data-whip-paused')).toBe('false');
    expect(getStage()?.getAttribute('data-whip-frequency')).toBe('rapid');
    expect(screen.getByText('WAKE UP!')).toBeTruthy();

    rerender(
      <StickmanWhipStage
        isStreaming
        enabled
        whipSettings={{ speed: 1, frequency: 'steady', sound: 'crack', smartMode: true }}
        contextMode="thinking"
        queuedCount={2}
        modelLabel="claude-sonnet-4"
      />
    );
    expect(getStage()?.getAttribute('data-whip-frequency')).toBe('rapid');
    expect(screen.getByText('HURRY!')).toBeTruthy();
  });

  it('hides the engine bar and renders only the stickman when showTargetBar is false', () => {
    const { container } = render(
      <StickmanWhipStage
        isStreaming
        enabled
        showTargetBar={false}
        modelLabel="auto"
        phaseLabel="Streaming…"
      />
    );

    expect(container.querySelector('[data-stickman-whip="active"]')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Boost stickman whip speed/i })).toBeTruthy();
    expect(container.querySelector('[data-stickman-target="true"]')).toBeNull();
    expect(container.querySelector('[data-whip-target="engine-bar"]')).toBeNull();
    expect(screen.queryByText('Streaming…')).toBeNull();
  });
});
