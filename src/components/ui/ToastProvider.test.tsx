// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DEFAULT_TOAST_PREFERENCES } from '../../types/theme';
import { emitToast, ToastProvider } from './ToastProvider';

describe('ToastProvider (customizable glass toast)', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('defaults to top-center, glass backdrop blur, and slide-ease animation', () => {
    render(
      <ToastProvider>
        <div>App Content</div>
      </ToastProvider>
    );

    const viewport = screen.getByTestId('toast-viewport');
    expect(viewport.getAttribute('data-toast-position')).toBe('top-center');
    expect(viewport.className).toContain('top-3.5');
    expect(viewport.className).toContain('left-1/2');
    expect(viewport.className).toContain('-translate-x-1/2');

    act(() => {
      emitToast('Saved custom theme', 'success');
      emitToast('Could not connect', 'error');
    });

    const statusCard = screen.getByRole('status');
    expect(statusCard.getAttribute('data-toast-surface')).toBe('glass');
    expect(statusCard.getAttribute('data-toast-animation')).toBe('slide-ease');
    expect(statusCard.style.backdropFilter).toContain('blur(14px)');

    expect(screen.getByText('Saved custom theme')).toBeTruthy();
    expect(screen.getByText('Could not connect')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('applies custom toast preferences (position, solid surface, spring-drop)', () => {
    render(
      <ToastProvider
        preferences={{
          ...DEFAULT_TOAST_PREFERENCES,
          position: 'bottom-right',
          surface: 'solid',
          animation: 'spring-drop',
          blurPx: 0,
          showProgressBar: false,
        }}
      >
        <div />
      </ToastProvider>
    );

    const viewport = screen.getByTestId('toast-viewport');
    expect(viewport.getAttribute('data-toast-position')).toBe('bottom-right');
    expect(viewport.className).toContain('bottom-4');
    expect(viewport.className).toContain('right-4');

    act(() => {
      emitToast('Solid bottom-right toast', 'info');
    });

    const card = screen.getByRole('status');
    expect(card.getAttribute('data-toast-surface')).toBe('solid');
    expect(card.getAttribute('data-toast-animation')).toBe('spring-drop');
    expect(card.style.backdropFilter).toBe('');
  });

  it('pauses auto-dismiss while hovered and resumes after mouse leave', async () => {
    vi.useFakeTimers();

    render(
      <ToastProvider>
        <div />
      </ToastProvider>
    );

    act(() => {
      emitToast('Hoverable notification', 'info');
    });

    const toastEl = screen.getByRole('status');
    fireEvent.mouseEnter(toastEl);

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText('Hoverable notification')).toBeTruthy();

    fireEvent.mouseLeave(toastEl);
    act(() => {
      vi.advanceTimersByTime(4500);
    });

    vi.useRealTimers();
    await waitFor(() => {
      expect(screen.queryByText('Hoverable notification')).toBeNull();
    });
  });

  it('deduplicates identical active toasts and respects manual dismiss', async () => {
    render(
      <ToastProvider>
        <div />
      </ToastProvider>
    );

    act(() => {
      emitToast('Copied JSON', 'success');
      emitToast('Copied JSON', 'success');
    });

    expect(screen.getAllByText('Copied JSON')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: /dismiss notification/i }));
    await waitFor(() => {
      expect(screen.queryByText('Copied JSON')).toBeNull();
    });
  });
});
