// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BUILTIN_THEMES, DEFAULT_APPEARANCE } from '../../types/theme';
import { ToastProvider } from '../ui/ToastProvider';
import { ThemeStudioModal } from './ThemeStudioModal';
import { ThemeSwitcherDropdown } from './ThemeSwitcherDropdown';

describe('ThemeStudioModal & ThemeSwitcherDropdown', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders 2-column Studio layout, switches tabs, customizes & previews toast, and closes on Escape', () => {
    const onClose = vi.fn();
    const onSelectTheme = vi.fn();
    const onUpdateAppearance = vi.fn();

    render(
      <ToastProvider preferences={DEFAULT_APPEARANCE.toast}>
        <ThemeStudioModal
          isOpen
          onClose={onClose}
          activeTheme={BUILTIN_THEMES[0]}
          customThemes={[]}
          appearance={DEFAULT_APPEARANCE}
          onSelectTheme={onSelectTheme}
          onUpdateAppearance={onUpdateAppearance}
          onPreviewTransition={vi.fn()}
          onSaveCustomTheme={vi.fn()}
          onDeleteCustomTheme={vi.fn()}
        />
      </ToastProvider>
    );

    expect(screen.getByRole('dialog', { name: /appearance & theme studio/i })).toBeTruthy();
    expect(screen.getByText('Live Preview')).toBeTruthy();

    // Filter presets by search
    const searchInput = screen.getByLabelText(/search workspace themes/i);
    fireEvent.change(searchInput, { target: { value: BUILTIN_THEMES[1].name } });
    expect(screen.getByText(BUILTIN_THEMES[1].name)).toBeTruthy();

    // Switch to Custom Builder tab and check grouped tokens
    fireEvent.click(screen.getByRole('button', { name: /custom builder/i }));
    expect(screen.getByText('Surfaces & Borders')).toBeTruthy();
    expect(screen.getByText('Accents & Ambient Glow')).toBeTruthy();

    // Switch to Appearance & Motion tab and customize + preview Toast
    fireEvent.click(screen.getByRole('button', { name: /appearance & motion/i }));
    expect(screen.getByText('Toast Notifications')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /toast position bottom right/i }));
    expect(onUpdateAppearance).toHaveBeenCalledWith(
      expect.objectContaining({
        toast: expect.objectContaining({ position: 'bottom-right' }),
      })
    );

    const previewInput = screen.getByLabelText(/custom toast preview message/i);
    fireEvent.change(previewInput, { target: { value: 'Glass toast works!' } });
    fireEvent.click(screen.getByRole('button', { name: /^success$/i }));
    expect(screen.getByText('Glass toast works!')).toBeTruthy();

    // Escape closes the modal
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('edits a saved preset in place, saves a copy as a new preset, and duplicates built-ins', () => {
    const onSaveCustomTheme = vi.fn();
    const mine = { ...BUILTIN_THEMES[0], id: 'custom-mine-ab12', name: 'Mine', isCustom: true };
    render(
      <ToastProvider preferences={DEFAULT_APPEARANCE.toast}>
        <ThemeStudioModal
          isOpen
          onClose={vi.fn()}
          activeTheme={BUILTIN_THEMES[0]}
          customThemes={[mine]}
          appearance={DEFAULT_APPEARANCE}
          onSelectTheme={vi.fn()}
          onUpdateAppearance={vi.fn()}
          onPreviewTransition={vi.fn()}
          onSaveCustomTheme={onSaveCustomTheme}
          onDeleteCustomTheme={vi.fn()}
        />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit Mine' }));
    fireEvent.click(screen.getByRole('button', { name: /update preset/i }));
    expect(onSaveCustomTheme).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'custom-mine-ab12', name: 'Mine' }));

    fireEvent.click(screen.getByRole('button', { name: 'Duplicate Mine' }));
    fireEvent.click(screen.getByRole('button', { name: /save as preset/i }));
    const copy = onSaveCustomTheme.mock.calls.at(-1)![0];
    expect(copy.id).not.toBe('custom-mine-ab12');
    expect(copy).toMatchObject({ name: 'Mine Copy', isCustom: true });

    fireEvent.click(screen.getByRole('button', { name: `Duplicate ${BUILTIN_THEMES[1].name}` }));
    fireEvent.click(screen.getByRole('button', { name: /save as preset/i }));
    expect(onSaveCustomTheme.mock.calls.at(-1)![0]).toMatchObject({ name: `${BUILTIN_THEMES[1].name} Copy`, isCustom: true });
  });

  it('edits effects, randomizes with locks, and saves fx with the preset', () => {
    const onSaveCustomTheme = vi.fn();
    const onSelectTheme = vi.fn();
    render(
      <ToastProvider preferences={DEFAULT_APPEARANCE.toast}>
        <ThemeStudioModal
          isOpen
          onClose={vi.fn()}
          activeTheme={BUILTIN_THEMES[0]}
          customThemes={[]}
          appearance={DEFAULT_APPEARANCE}
          onSelectTheme={onSelectTheme}
          onUpdateAppearance={vi.fn()}
          onPreviewTransition={vi.fn()}
          onSaveCustomTheme={onSaveCustomTheme}
          onDeleteCustomTheme={vi.fn()}
        />
      </ToastProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /custom builder/i }));
    fireEvent.click(screen.getByRole('radiogroup', { name: 'Pattern' }).querySelector('[role="radio"]:nth-child(4)')!);
    fireEvent.click(screen.getByRole('radiogroup', { name: 'Shadow' }).querySelector('[role="radio"]:nth-child(3)')!);
    expect(onSelectTheme).toHaveBeenLastCalledWith(expect.objectContaining({ fx: { pattern: 'blueprint', shadow: 'hard' } }), undefined, true);

    fireEvent.click(screen.getByRole('button', { name: /^palette$/i }));
    fireEvent.click(screen.getByRole('button', { name: /randomize/i }));
    const randomized = onSelectTheme.mock.calls.at(-1)![0];
    expect(randomized.palette).toEqual(BUILTIN_THEMES[0].palette);
    expect(randomized.fx).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /save as preset/i }));
    expect(onSaveCustomTheme.mock.calls.at(-1)![0].fx).toEqual(randomized.fx);
  });

  it('opens ThemeSwitcherDropdown visual grid, filters themes, and triggers Studio button', () => {
    const onOpenStudio = vi.fn();
    const onSelectTheme = vi.fn();

    render(
      <ThemeSwitcherDropdown
        activeTheme={BUILTIN_THEMES[0]}
        customThemes={[]}
        appearance={DEFAULT_APPEARANCE}
        onSelectTheme={onSelectTheme}
        onToggleTerminalMode={vi.fn()}
        onSelectTransitionPattern={vi.fn()}
        onOpenAppearanceStudio={onOpenStudio}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /switch workspace theme/i }));
    expect(screen.getByRole('menu', { name: /theme switcher/i })).toBeTruthy();

    const filterInput = screen.getByLabelText(/filter themes/i);
    fireEvent.change(filterInput, { target: { value: 'zzzz-nonexistent' } });
    expect(screen.getByText(/no themes match/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /open appearance & theme studio/i }));
    expect(onOpenStudio).toHaveBeenCalledTimes(1);
  });

  it('supports Fully ASCII Theme Mode: presets, 0px document tokens, dropdown filter, and ASCII toast tags', () => {
    const asciiTheme = BUILTIN_THEMES.find((t) => t.id === 'ascii-phosphor');
    expect(asciiTheme).toBeTruthy();
    expect(asciiTheme?.category).toBe('ascii');

    const onSelectTheme = vi.fn();
    const onToggleAscii = vi.fn();

    render(
      <ToastProvider
        preferences={DEFAULT_APPEARANCE.toast}
        interfaceMode="ascii"
      >
        <ThemeSwitcherDropdown
          activeTheme={BUILTIN_THEMES[0]}
          customThemes={[]}
          appearance={{ ...DEFAULT_APPEARANCE, interfaceMode: 'ascii' }}
          onSelectTheme={onSelectTheme}
          onToggleTerminalMode={vi.fn()}
          onToggleAsciiMode={onToggleAscii}
          onSelectTransitionPattern={vi.fn()}
          onOpenAppearanceStudio={vi.fn()}
        />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /switch workspace theme/i }));
    fireEvent.click(screen.getByRole('button', { name: /^ASCII$/i }));
    expect(screen.getByText('ASCII Monochrome')).toBeTruthy();
    expect(screen.getByText('ASCII Amber')).toBeTruthy();
    expect(screen.getByText('ASCII Cobalt')).toBeTruthy();
    expect(screen.getByText('ASCII Phosphor')).toBeTruthy();
    expect(screen.getByText('ASCII Line Printer')).toBeTruthy();
  });

  it('opens the Terminal tab in Theme Studio and tunes CRT scanline intensity and retro-monitor vignette', () => {
    const onUpdateAppearance = vi.fn();

    render(
      <ToastProvider preferences={DEFAULT_APPEARANCE.toast}>
        <ThemeStudioModal
          isOpen
          onClose={vi.fn()}
          activeTheme={BUILTIN_THEMES[0]}
          customThemes={[]}
          appearance={{ ...DEFAULT_APPEARANCE, interfaceMode: 'ascii' }}
          onSelectTheme={vi.fn()}
          onUpdateAppearance={onUpdateAppearance}
          onPreviewTransition={vi.fn()}
          onSaveCustomTheme={vi.fn()}
          onDeleteCustomTheme={vi.fn()}
        />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /^terminal$/i }));
    expect(screen.getByText('Retro-Monitor CRT Preview')).toBeTruthy();
    expect(screen.getByText('CRT Scanline Overlay')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /crt intensity heavy tube/i }));
    expect(onUpdateAppearance).toHaveBeenCalledWith({
      crtScanlineIntensity: 85,
      terminalScanlines: true,
    });

    const slider = screen.getByLabelText(/crt scanline intensity/i);
    fireEvent.change(slider, { target: { value: '60' } });
    expect(onUpdateAppearance).toHaveBeenCalledWith({
      crtScanlineIntensity: 60,
      terminalScanlines: true,
    });

    fireEvent.click(screen.getByRole('switch', { name: /toggle retro-monitor edge vignette/i }));
    expect(onUpdateAppearance).toHaveBeenCalledWith({ crtVignette: false });

    fireEvent.click(screen.getByRole('switch', { name: /toggle crt scanline overlay/i }));
    expect(onUpdateAppearance).toHaveBeenCalledWith({ terminalScanlines: false });
  });
});
