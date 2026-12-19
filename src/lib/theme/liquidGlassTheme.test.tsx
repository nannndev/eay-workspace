// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BUILTIN_THEMES, DEFAULT_APPEARANCE } from '../../types/theme';
import { applyThemeToDocument } from './themeEngine';
import { ThemeSwitcherDropdown } from '../../components/theme/ThemeSwitcherDropdown';

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('data-theme-glass');
  document.documentElement.removeAttribute('data-theme-colorful');
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.classList.remove('dark');
});

describe('Curated Monochrome, Deep Dark, Cozy & Liquid Glass themes', () => {
  it('defaults to Deep Obsidian monochrome dark and provides calm single-color/monochrome/light Liquid Glass themes', () => {
    expect(BUILTIN_THEMES[0].id).toBe('deep-obsidian');

    const glassThemes = BUILTIN_THEMES.filter((t) => t.category === 'liquid-glass');
    expect(glassThemes.map((t) => t.id)).toEqual([
      'liquid-obsidian',
      'liquid-slate',
      'frosted-glacier',
      'cozy-linen-glass',
    ]);
    expect(glassThemes.some((t) => t.isDark)).toBe(true);
    expect(glassThemes.some((t) => !t.isDark)).toBe(true);

    for (const theme of glassThemes) {
      expect(theme.glass).toBe(true);
      expect(theme.colorful).not.toBe(true);
      expect(theme.palette.accentSecondary).toBeUndefined();
      expect(theme.palette.bgCanvas).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(theme.palette.bgSurface).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(theme.palette.accent).toMatch(/^#[0-9a-fA-F]{6}$/);
    }

    // No noisy multi-color built-in presets remain
    expect(BUILTIN_THEMES.some((t) => t.colorful)).toBe(false);
  });

  it('applies translucent monochrome/single-color glass tokens without multi-hue rainbow shifts', () => {
    const glassTheme = BUILTIN_THEMES.find((t) => t.id === 'liquid-obsidian')!;
    applyThemeToDocument(glassTheme, DEFAULT_APPEARANCE);

    const root = document.documentElement;
    expect(root.dataset.themeGlass).toBe('true');
    expect(root.dataset.themeColorful).toBe('false');
    expect(root.style.getPropertyValue('--accent-secondary')).toBe(glassTheme.palette.accent);
    expect(root.style.getPropertyValue('--bg-surface')).toContain('rgba(');
    expect(root.style.getPropertyValue('--bg-popover')).toContain('rgba(');
    expect(root.style.getPropertyValue('--glass-specular')).toContain('rgba(');
    expect(root.style.getPropertyValue('--glass-tint-sheen')).toContain('linear-gradient(');
    expect(root.style.getPropertyValue('--radius-base')).toBe('14px');
    expect(root.style.getPropertyValue('--radius-lg')).toBe('20px');

    // Terminal mode disables glass translucency to keep sharp CLI legibility
    applyThemeToDocument(glassTheme, { ...DEFAULT_APPEARANCE, interfaceMode: 'terminal' });
    expect(root.dataset.themeGlass).toBe('false');
    expect(root.style.getPropertyValue('--bg-surface')).toBe(glassTheme.palette.bgSurface);

    // Solid theme removes glass vars cleanly
    const solidTheme = BUILTIN_THEMES.find((t) => t.id === 'midnight-cobalt')!;
    applyThemeToDocument(solidTheme, DEFAULT_APPEARANCE);
    expect(root.dataset.themeGlass).toBe('false');
    expect(root.style.getPropertyValue('--glass-specular')).toBe('');
    expect(root.style.getPropertyValue('--bg-popover')).toBe('');
  });

  it('exposes Glass and Cozy filters without Colorful noise in ThemeSwitcherDropdown', async () => {
    const onSelectTheme = vi.fn();
    render(
      <ThemeSwitcherDropdown
        activeTheme={BUILTIN_THEMES[0]}
        customThemes={[]}
        appearance={DEFAULT_APPEARANCE}
        onSelectTheme={onSelectTheme}
        onToggleTerminalMode={vi.fn()}
        onSelectTransitionPattern={vi.fn()}
        onOpenAppearanceStudio={vi.fn()}
      />
    );

    await userEvent.click(screen.getByRole('button', { name: /Deep Obsidian/i }));
    expect(screen.queryByRole('button', { name: /^Colorful$/i })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /^Glass$/i }));

    expect(screen.getByText('Liquid Obsidian Mono')).toBeTruthy();
    expect(screen.getByText('Frosted Monochrome')).toBeTruthy();
    expect(screen.getByText('Cozy Mist Glass')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: /Frosted Monochrome/i }));
    // onSelectTheme fires inside requestAnimationFrame, after the dropdown closes.
    await waitFor(() =>
      expect(onSelectTheme).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'frosted-glacier', glass: true }),
        expect.any(Object),
        false,
        undefined
      )
    );
  });
});
