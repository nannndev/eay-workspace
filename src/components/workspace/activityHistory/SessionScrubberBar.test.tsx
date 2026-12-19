// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  SessionScrubberBar,
  SessionSnapshotRail,
  SessionSnapshotStatusBanner,
  SessionSnapshotUtilityControl,
} from './SessionScrubberBar';
import { WorkspaceMessage } from '../../../types/gateway';

afterEach(() => {
  cleanup();
});

const SAMPLE_MESSAGES: WorkspaceMessage[] = [
  {
    id: 'm1',
    role: 'user',
    content: 'Create a Pomodoro timer app',
    createdAt: Date.now() - 60_000,
  },
  {
    id: 'm2',
    role: 'assistant',
    model: 'claude-sonnet',
    content: 'Here is a complete Pomodoro timer implementation.',
    createdAt: Date.now() - 30_000,
  },
  {
    id: 'm3',
    role: 'user',
    content: 'Add sound notification on completion',
    createdAt: Date.now() - 10_000,
  },
];

function makeBaseProps() {
  return {
    messages: SAMPLE_MESSAGES,
    scrubCount: null as number | null,
    canUndoRevert: false,
    undoMessageCount: 0,
    onLayoutChange: vi.fn(),
    onScrubChange: vi.fn(),
    onRevertToSnapshot: vi.fn(),
    onBranchFromSnapshot: vi.fn(),
    onUndoRevert: vi.fn(),
    onDismissUndo: vi.fn(),
  };
}

describe('SessionSnapshot layouts', () => {
  it('opens Compact Popover, selects a checkpoint, and switches layout', () => {
    const props = makeBaseProps();
    render(<SessionSnapshotUtilityControl {...props} layout="popover" />);

    const trigger = screen.getByRole('button', { name: /3\/3/i });
    fireEvent.click(trigger);

    expect(screen.getByRole('dialog', { name: /Snapshot timeline popover/i })).toBeTruthy();

    fireEvent.click(screen.getByText(/#1/));
    expect(props.onScrubChange).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole('button', { name: /Snapshot layout: Side Timeline Rail/i }));
    expect(props.onLayoutChange).toHaveBeenCalledWith('rail');
  });

  it('renders Inline Mini-Scrubber with slider and step controls', () => {
    const props = makeBaseProps();
    render(<SessionSnapshotUtilityControl {...props} layout="inline" />);

    const slider = screen.getByRole('slider', { name: /Scrub conversation message snapshots/i });
    expect(slider).toBeTruthy();

    fireEvent.change(slider, { target: { value: '1' } });
    expect(props.onScrubChange).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole('button', { name: /Previous message snapshot/i }));
    expect(props.onScrubChange).toHaveBeenCalledWith(2);
  });

  it('renders Vertical Side Timeline Rail and jumps to clicked checkpoint', () => {
    const props = makeBaseProps();
    render(<SessionSnapshotRail {...props} layout="rail" />);

    expect(screen.getByLabelText(/Vertical snapshot timeline rail/i)).toBeTruthy();
    const dot2 = screen.getByRole('button', { name: /Jump to snapshot 2 of 3/i });
    fireEvent.click(dot2);
    expect(props.onScrubChange).toHaveBeenCalledWith(2);
  });

  it('keeps SessionSnapshotStatusBanner hidden when idle and shows actions while scrubbing', () => {
    const props = makeBaseProps();
    const { container, rerender } = render(<SessionSnapshotStatusBanner {...props} layout="popover" />);
    expect(container.firstChild).toBeNull();

    rerender(<SessionSnapshotStatusBanner {...props} layout="popover" scrubCount={1} />);
    expect(screen.getByText('Return to Latest')).toBeTruthy();
    expect(screen.getByText('Branch Here')).toBeTruthy();
    expect(screen.getByText('Revert Here')).toBeTruthy();

    fireEvent.click(screen.getByText('Branch Here'));
    expect(props.onBranchFromSnapshot).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByText('Revert Here'));
    expect(props.onRevertToSnapshot).toHaveBeenCalledWith(1);
  });

  it('renders Classic Top Bar layout with layout switcher', () => {
    const props = makeBaseProps();
    render(<SessionScrubberBar {...props} layout="top" scrubCount={2} />);

    expect(screen.getByText('Snapshot 2 / 3')).toBeTruthy();
    expect(screen.getByText('Revert & Edit')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Snapshot layout: Compact Popover/i }));
    expect(props.onLayoutChange).toHaveBeenCalledWith('popover');
  });

  it('shows a floating tooltip with index, message ID, and timestamp while dragging snapshot-range-slider', async () => {
    const props = makeBaseProps();
    const { rerender } = render(<SessionScrubberBar {...props} layout="top" scrubCount={2} />);

    const slider = screen.getByRole('slider', { name: /Scrub conversation message snapshots/i });
    expect(screen.queryByRole('tooltip')).toBeNull();

    // Start dragging
    fireEvent.pointerDown(slider);
    const tooltip = screen.getByRole('tooltip');
    expect(tooltip.textContent).toContain('#2/3');
    expect(tooltip.textContent).toContain('m2');
    expect(tooltip.textContent).toContain('claude-sonnet');

    // Scrub to start (index 0)
    rerender(<SessionScrubberBar {...props} layout="top" scrubCount={0} />);
    const startTooltip = screen.getByRole('tooltip');
    expect(startTooltip.textContent).toContain('#0/3');
    expect(startTooltip.textContent).toContain('Empty session state');

    // Release pointer anywhere on window
    fireEvent.pointerUp(window);
    await waitFor(() => {
      expect(screen.queryByRole('tooltip')).toBeNull();
    });
  });

  it('shows and hides the floating tooltip on keyboard scrubbing in inline layout', async () => {
    const props = makeBaseProps();
    render(<SessionSnapshotUtilityControl {...props} layout="inline" scrubCount={1} />);

    const slider = screen.getByRole('slider', { name: /Scrub conversation message snapshots/i });
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });

    const tooltip = screen.getByRole('tooltip');
    expect(tooltip.textContent).toContain('#1/3');
    expect(tooltip.textContent).toContain('m1');

    fireEvent.blur(slider);
    await waitFor(() => {
      expect(screen.queryByRole('tooltip')).toBeNull();
    });
  });
});
