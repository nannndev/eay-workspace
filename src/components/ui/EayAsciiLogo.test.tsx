// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { EAY_ASCII_LOGO_LINES, EayAsciiLogo } from './EayAsciiLogo';
import { DesktopSplashOverlay } from '../layout/DesktopSplashOverlay';

function extractBootScriptAndSplash(html: string) {
  const splashMatch = html.match(/<div id="eay-boot-splash"[\s\S]*?<\/div>\s*<\/div>/);
  const scriptMatch = html.match(/<script>\s*\(function \(\) \{[\s\S]*?\}\)\(\);\s*<\/script>/);
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  if (!splashMatch || !scriptMatch || !styleMatch) {
    throw new Error('Could not parse #eay-boot-splash or inline boot script from index.html');
  }
  const scriptCode = scriptMatch[0].replace(/^<script>/, '').replace(/<\/script>$/, '');
  return { splashHtml: splashMatch[0], scriptCode, styleCss: styleMatch[1] };
}

describe('EayAsciiLogo & index.html ASCII boot loader', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-interface-mode');
    document.documentElement.className = 'dark';
    document.documentElement.removeAttribute('style');
  });

  afterEach(() => {
    cleanup();
    document.body.innerHTML = '';
  });

  it('renders aligned pure-ASCII EAY logo with 0px border-radius and monospace typography', () => {
    const widths = new Set(EAY_ASCII_LOGO_LINES.map((l) => l.length));
    expect(widths.size).toBe(1);

    const { container } = render(<EayAsciiLogo state="loading" statusText="Booting..." />);
    const wrapper = container.querySelector('[data-eay-ascii-logo="true"]') as HTMLElement;
    expect(wrapper).toBeTruthy();
    expect(wrapper.className).toContain('font-mono');
    expect(wrapper.className).toContain('rounded-none');
    expect(wrapper.style.borderRadius).toBe('0px');
    expect(screen.getByLabelText('EAY Workspace ASCII Logo').textContent).toContain(
      '+---[ EAY WORKSPACE ]---+'
    );
    expect(screen.getByText('Booting...')).toBeTruthy();
  });

  it('hands off DesktopSplashOverlay to ASCII logo without SVG when isAscii is true', () => {
    const { container, rerender } = render(
      <DesktopSplashOverlay health={{ status: 'offline' }} isAscii />
    );
    expect(container.querySelector('[data-ascii-splash="true"]')).toBeTruthy();
    expect(container.querySelector('[data-eay-ascii-logo="true"]')).toBeTruthy();
    expect(container.querySelector('svg')).toBeNull();

    rerender(<DesktopSplashOverlay health={{ status: 'offline' }} isAscii={false} />);
    expect(container.querySelector('[data-ascii-splash="true"]')).toBeNull();
    expect(container.querySelector('svg')).toBeTruthy();
  });

  it('replaces the SVG loader in index.html with the ASCII-art logo when ascii mode is detected', () => {
    const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    const { splashHtml, scriptCode, styleCss } = extractBootScriptAndSplash(indexHtml);

    // Enforces 0px border-radius and monospace rules in CSS for ASCII boot splash
    expect(styleCss).toContain('html[data-interface-mode="ascii"] #eay-boot-splash');
    expect(styleCss).toContain('border-radius: 0 !important');
    expect(styleCss).toContain('ui-monospace');

    // Standard mode keeps SVG loader untouched
    document.body.innerHTML = splashHtml;
    new Function(scriptCode)();
    expect(document.getElementById('eay-boot-svg')).toBeTruthy();
    expect(document.querySelector('[data-eay-ascii-boot-logo="true"]')).toBeNull();

    // ASCII mode replaces SVG with ASCII-art logo and applies active ASCII palette
    localStorage.setItem(
      'eay_workspace_appearance_v2',
      JSON.stringify({ interfaceMode: 'ascii' })
    );
    localStorage.setItem('eay_workspace_active_theme_v1', 'ascii-paper');
    document.body.innerHTML = splashHtml;
    new Function(scriptCode)();

    expect(document.documentElement.getAttribute('data-interface-mode')).toBe('ascii');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.getPropertyValue('--boot-bg')).toBe('#F5F3EC');
    expect(document.getElementById('eay-boot-svg')).toBeNull();
    const asciiBox = document.querySelector('[data-eay-ascii-boot-logo="true"]');
    expect(asciiBox).toBeTruthy();
    expect(asciiBox?.textContent).toContain('+---[ EAY WORKSPACE ]---+');
    expect(asciiBox?.textContent).toContain('Starting local gateway...');
  });
});
