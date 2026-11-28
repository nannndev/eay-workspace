// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';
import { APP_SHORTCUTS, ShortcutDefinition } from '../../lib/workspace/keyboardShortcuts';

afterEach(cleanup);

describe('KeyboardShortcutsModal', () => {
  it('renders nothing when closed', () => {
    render(<KeyboardShortcutsModal isOpen={false} onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('dynamically renders the passed App shortcuts and contextual hotkeys', () => {
    const customAppShortcuts: ShortcutDefinition[] = [
      ...APP_SHORTCUTS,
      {
        id: 'global:custom-demo',
        category: 'Global',
        label: 'Custom Dynamic Shortcut',
        description: 'Injected dynamically from App.tsx',
        key: 'j',
        mod: 'mod',
        appAction: 'command-palette',
      },
    ];

    render(
      <KeyboardShortcutsModal
        isOpen
        onClose={vi.fn()}
        appShortcuts={customAppShortcuts}
        motionPreset="reduced"
      />
    );

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getAllByText('Command Palette').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Toggle Sidebar')).toBeTruthy();
    expect(screen.getByText('Toggle Split Canvas')).toBeTruthy();
    expect(screen.getByText('Custom Dynamic Shortcut')).toBeTruthy();
  });

  it('filters shortcuts by search query and category tabs', async () => {
    render(<KeyboardShortcutsModal isOpen onClose={vi.fn()} motionPreset="reduced" />);

    const searchInput = screen.getByLabelText('Filter keyboard shortcuts');
    await userEvent.type(searchInput, 'canvas');
    expect(screen.getByText('Toggle Split Canvas')).toBeTruthy();
    expect(screen.queryByText('Toggle Sidebar')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Clear filter' }));
    await userEvent.click(screen.getByRole('button', { name: /Files & Editor/i }));
    expect(screen.getByText('Save Active File')).toBeTruthy();
    expect(screen.queryByText('Command Palette')).toBeNull();
  });

  it('triggers onRunAction and closes when clicking a runnable global shortcut', async () => {
    const onClose = vi.fn();
    const onRunAction = vi.fn();

    render(
      <KeyboardShortcutsModal
        isOpen
        onClose={onClose}
        onRunAction={onRunAction}
        motionPreset="reduced"
      />
    );

    await userEvent.click(screen.getByRole('button', { name: /Toggle Split Canvas/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onRunAction).toHaveBeenCalledWith('toggle-canvas');
  });

  it('closes when pressing Escape', async () => {
    const onClose = vi.fn();
    render(<KeyboardShortcutsModal isOpen onClose={onClose} motionPreset="reduced" />);

    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('auto-detects macOS and renders Command (⌘) icon keycaps, with manual toggle to Ctrl', async () => {
    const platformSpy = vi.spyOn(window.navigator, 'platform', 'get').mockReturnValue('MacIntel');
    try {
      const { container } = render(
        <KeyboardShortcutsModal isOpen onClose={vi.fn()} motionPreset="reduced" />
      );

      const dialog = screen.getByRole('dialog');
      expect(dialog.getAttribute('data-detected-os')).toBe('mac');
      expect(screen.getAllByText('macOS').length).toBeGreaterThanOrEqual(2);

      const macBtn = screen.getByRole('button', { name: /macOS/i });
      const winBtn = screen.getByRole('button', { name: /Ctrl/i });
      expect(macBtn.getAttribute('aria-pressed')).toBe('true');
      expect(winBtn.getAttribute('aria-pressed')).toBe('false');

      // Renders Command (⌘) icon keycaps rather than Windows Ctrl keycaps
      expect(container.querySelectorAll('[data-key-token="cmd"]').length).toBeGreaterThan(0);
      expect(
        screen.getByLabelText('Filter keyboard shortcuts').getAttribute('placeholder')
      ).toContain('⌘K');

      // Manual toggle switches immediately to Windows/Linux Ctrl keycaps
      await userEvent.click(winBtn);
      expect(winBtn.getAttribute('aria-pressed')).toBe('true');
      expect(container.querySelectorAll('[data-key-token="cmd"]').length).toBe(0);
      expect(container.querySelectorAll('[data-key-token="ctrl"]').length).toBeGreaterThan(0);
      expect(
        screen.getByLabelText('Filter keyboard shortcuts').getAttribute('placeholder')
      ).toContain('Ctrl+K');
    } finally {
      platformSpy.mockRestore();
    }
  });

  it('auto-detects Windows and defaults to Ctrl keycaps', () => {
    const platformSpy = vi.spyOn(window.navigator, 'platform', 'get').mockReturnValue('Win32');
    try {
      const { container } = render(
        <KeyboardShortcutsModal isOpen onClose={vi.fn()} motionPreset="reduced" />
      );

      const dialog = screen.getByRole('dialog');
      expect(dialog.getAttribute('data-detected-os')).toBe('windows');
      expect(screen.getByText('Windows')).toBeTruthy();

      const winBtn = screen.getByRole('button', { name: /Ctrl · Win/i });
      expect(winBtn.getAttribute('aria-pressed')).toBe('true');
      expect(container.querySelectorAll('[data-key-token="ctrl"]').length).toBeGreaterThan(0);
      expect(container.querySelectorAll('[data-key-token="cmd"]').length).toBe(0);
    } finally {
      platformSpy.mockRestore();
    }
  });
});
