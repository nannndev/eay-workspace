// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  ONBOARDING_STORAGE_KEY,
  WelcomeOnboardingModal,
  WelcomeOnboardingModalProps,
  hasCompletedOnboarding,
  markOnboardingCompleted,
} from './WelcomeOnboardingModal';
import { BUILTIN_THEMES, DEFAULT_APPEARANCE } from '../../types/theme';

const baseProps = (
  overrides: Partial<WelcomeOnboardingModalProps> = {}
): WelcomeOnboardingModalProps => ({
  isOpen: true,
  onComplete: vi.fn(),
  onCreateFirstProject: vi.fn(),
  onOpenGateway: vi.fn(),
  onRefreshGateway: vi.fn(),
  health: { status: 'ok', version: '0.16.2', latencyMs: 14 },
  gatewayUrl: 'http://127.0.0.1:8787',
  activeTheme: BUILTIN_THEMES[0],
  appearance: { ...DEFAULT_APPEARANCE },
  onSelectTheme: vi.fn(),
  onUpdateAppearance: vi.fn(),
  ...overrides,
});

describe('WelcomeOnboardingModal', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('tracks first-run completion state in localStorage', () => {
    expect(hasCompletedOnboarding()).toBe(false);
    markOnboardingCompleted();
    expect(localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBe('1');
    expect(hasCompletedOnboarding()).toBe(true);
  });

  it('walks through all 5 steps with buttons and keyboard arrows and finishes onboarding', async () => {
    const props = baseProps();
    render(<WelcomeOnboardingModal {...props} />);

    // Step 1: Welcome
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText(/Welcome to EAY Workspace/i)).toBeTruthy();

    // Advance to Step 2: Interface & Theme
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    expect(await screen.findByText(/Choose your workspace look/i)).toBeTruthy();

    // Switch interface mode live
    fireEvent.click(screen.getByRole('button', { name: /Fully ASCII/i }));
    expect(props.onUpdateAppearance).toHaveBeenCalledWith(
      { interfaceMode: 'ascii' },
      expect.anything(),
      true
    );

    // Select a starter theme live
    fireEvent.click(screen.getByRole('button', { name: /Select Paper Monochrome theme/i }));
    expect(props.onSelectTheme).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'paper-studio' }),
      expect.anything()
    );

    // Advance via ArrowRight to Step 3: Local Gateway
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(await screen.findByText(/Connect your local gateway/i)).toBeTruthy();
    expect(screen.getByText(/v0\.16\.2/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Check Connection/i }));
    expect(props.onRefreshGateway).toHaveBeenCalledTimes(1);

    // Advance to Step 4: Core Workflow
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    expect(await screen.findByText(/Three pillars of your workspace/i)).toBeTruthy();

    // Go back with ArrowLeft then forward to Step 5
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(await screen.findByText(/Connect your local gateway/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /05\.\s*Ready to Build/i }));
    expect(await screen.findByRole('heading', { name: /Ready to build/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Create First Project/i }));
    expect(hasCompletedOnboarding()).toBe(true);
    expect(props.onComplete).toHaveBeenCalledTimes(1);
    expect(props.onCreateFirstProject).toHaveBeenCalledTimes(1);
  });

  it('persists completion when skipped or dismissed with Escape', () => {
    const props = baseProps();
    render(<WelcomeOnboardingModal {...props} />);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(hasCompletedOnboarding()).toBe(true);
    expect(props.onComplete).toHaveBeenCalledTimes(1);
  });

  it('opens gateway console and marks onboarding complete from Step 3', async () => {
    const props = baseProps({ health: { status: 'offline' } });
    render(<WelcomeOnboardingModal {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /03\.\s*Local Gateway/i }));
    expect(await screen.findByText(/Offline · Local mode ready/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Open Gateway & Routing console/i }));
    expect(hasCompletedOnboarding()).toBe(true);
    expect(props.onComplete).toHaveBeenCalledTimes(1);
    expect(props.onOpenGateway).toHaveBeenCalledTimes(1);
  });
});
