// @vitest-environment jsdom
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { WhipSettingsPopover } from './WhipSettingsPopover';
import { DEFAULT_WHIP_SETTINGS, StickmanWhipSettings } from '../../../types/theme';

vi.mock('../../../lib/audio/soundEffects', () => ({
  playWhipImpactSound: vi.fn(),
}));

import { playWhipImpactSound } from '../../../lib/audio/soundEffects';

function Harness({
  open = true,
  enabled = true,
  settings = DEFAULT_WHIP_SETTINGS,
  onToggleEnabled = vi.fn(),
  onChange = vi.fn(),
}: {
  open?: boolean;
  enabled?: boolean;
  settings?: StickmanWhipSettings;
  onToggleEnabled?: () => void;
  onChange?: (patch: Partial<StickmanWhipSettings>) => void;
}) {
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  return (
    <div>
      <button ref={anchorRef} type="button">
        Whip
      </button>
      <WhipSettingsPopover
        open={open}
        anchorRef={anchorRef}
        onClose={vi.fn()}
        enabled={enabled}
        onToggleEnabled={onToggleEnabled}
        settings={settings}
        onChange={onChange}
      />
    </div>
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('WhipSettingsPopover', () => {
  it('renders switch and hides detailed controls when Sticky Man mode is off', () => {
    const onToggleEnabled = vi.fn();
    render(<Harness open enabled={false} onToggleEnabled={onToggleEnabled} />);

    expect(screen.getByText('Whip Settings')).toBeTruthy();
    expect(screen.queryByLabelText('Whip speed')).toBeNull();

    fireEvent.click(screen.getByRole('switch', { name: /Turn on Sticky Man whip mode/i }));
    expect(onToggleEnabled).toHaveBeenCalledTimes(1);
  });

  it('renders live preview demo, toggles play/pause, and updates speed, frequency, and impact sound', () => {
    const onChange = vi.fn();
    render(<Harness open enabled onChange={onChange} />);

    const preview = document.querySelector('[data-whip-preview-demo="true"]');
    expect(preview).toBeTruthy();
    expect(preview?.getAttribute('data-whip-preview-playing')).toBe('true');
    expect(screen.getByText('Demo Worker')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Pause whip preview/i }));
    expect(preview?.getAttribute('data-whip-preview-playing')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: /Play whip preview/i }));
    expect(preview?.getAttribute('data-whip-preview-playing')).toBe('true');

    fireEvent.change(screen.getByLabelText('Whip speed'), { target: { value: '1.7' } });
    expect(onChange).toHaveBeenCalledWith({ speed: 1.7 });

    fireEvent.click(screen.getByRole('button', { name: 'Burst' }));
    expect(onChange).toHaveBeenCalledWith({ frequency: 'burst' });

    fireEvent.click(screen.getByRole('button', { name: 'Laser' }));
    expect(onChange).toHaveBeenCalledWith({ sound: 'laser' });
    expect(playWhipImpactSound).toHaveBeenCalledWith('laser');

    fireEvent.click(screen.getByRole('button', { name: /Preview whip impact sound/i }));
    expect(playWhipImpactSound).toHaveBeenCalledWith('crack');

    // Interactive smart context switcher inside Live Preview
    const stage = document.querySelector('[data-stickman-whip="active"]');
    expect(stage?.getAttribute('data-whip-context')).toBe('calling_tool');

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(stage?.getAttribute('data-whip-context')).toBe('waiting_approval');
    expect(stage?.getAttribute('data-whip-paused')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Stall' }));
    expect(stage?.getAttribute('data-whip-context')).toBe('stalled');
    expect(stage?.getAttribute('data-whip-frequency')).toBe('rapid');

    fireEvent.click(screen.getByRole('switch', { name: /Toggle smart context-aware whipping/i }));
    expect(onChange).toHaveBeenCalledWith({ smartMode: false });
  });
});
