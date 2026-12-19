import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import {
  AppearancePreferences,
  BUILTIN_THEMES,
  WorkspaceTheme,
} from '../../types/theme';
import { GatewayHealth } from '../../types/gateway';
import { EayLogo } from '../ui/EayLogo';
import {
  WelcomeOnboardingModalAppearanceStep,
  WelcomeOnboardingModalGatewayStep,
  WelcomeOnboardingModalStartStep,
  WelcomeOnboardingModalWelcomeStep,
  WelcomeOnboardingModalWorkflowStep,
} from './WelcomeOnboardingModalSteps';

export const ONBOARDING_STORAGE_KEY = 'eay_workspace_onboarding_completed_v1';

export function hasCompletedOnboarding(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(ONBOARDING_STORAGE_KEY) === '1';
  } catch {
    return true;
  }
}

export function markOnboardingCompleted(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export interface WelcomeOnboardingModalProps {
  isOpen: boolean;
  onComplete: () => void;
  onCreateFirstProject: () => void;
  onOpenGateway: () => void;
  onRefreshGateway: () => void;
  health: GatewayHealth;
  gatewayUrl: string;
  activeTheme: WorkspaceTheme;
  appearance: AppearancePreferences;
  onSelectTheme: (
    theme: WorkspaceTheme,
    origin?: { x: number; y: number },
    skipPattern?: boolean,
    appearancePatch?: Partial<AppearancePreferences>
  ) => void;
  onUpdateAppearance: (
    patch: Partial<AppearancePreferences>,
    origin?: { x: number; y: number },
    triggerPattern?: boolean
  ) => void;
}

const STEPS = [
  { id: 'welcome', index: '01', label: 'Welcome' },
  { id: 'appearance', index: '02', label: 'Interface & Theme' },
  { id: 'gateway', index: '03', label: 'Local Gateway' },
  { id: 'workflow', index: '04', label: 'Core Workflow' },
  { id: 'start', index: '05', label: 'Ready to Build' },
] as const;

const CURATED_THEME_IDS = [
  'deep-obsidian',
  'midnight-cobalt',
  'liquid-obsidian',
  'paper-studio',
  'ascii-mono',
  'ascii-amber',
] as const;

export const WelcomeOnboardingModal: React.FC<WelcomeOnboardingModalProps> = ({
  isOpen,
  onComplete,
  onCreateFirstProject,
  onOpenGateway,
  onRefreshGateway,
  health,
  gatewayUrl,
  activeTheme,
  appearance,
  onSelectTheme,
  onUpdateAppearance,
}) => {
  const [step, setStep] = useState(0);
  const [checkingGateway, setCheckingGateway] = useState(false);

  const isAscii = appearance.interfaceMode === 'ascii';
  const totalSteps = STEPS.length;
  const isFirst = step === 0;
  const isLast = step === totalSteps - 1;

  // Reset to step 0 whenever reopened (e.g. replayed from About or Command Palette)
  useEffect(() => {
    if (isOpen) {
      setStep(0);
    }
  }, [isOpen]);

  // Keyboard navigation: Escape to skip, ArrowLeft / ArrowRight between steps
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'Escape') {
        e.preventDefault();
        markOnboardingCompleted();
        onComplete();
      } else if (e.key === 'ArrowRight' && step < totalSteps - 1) {
        e.preventDefault();
        setStep((s) => Math.min(totalSteps - 1, s + 1));
      } else if (e.key === 'ArrowLeft' && step > 0) {
        e.preventDefault();
        setStep((s) => Math.max(0, s - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, step, totalSteps, onComplete]);

  const starterThemes = useMemo(() => {
    const byId = new Map(BUILTIN_THEMES.map((t) => [t.id, t]));
    const list: WorkspaceTheme[] = [];
    for (const id of CURATED_THEME_IDS) {
      const found = byId.get(id);
      if (found) list.push(found);
    }
    return list.length > 0 ? list : BUILTIN_THEMES.slice(0, 6);
  }, []);

  const handleFinish = () => {
    markOnboardingCompleted();
    onComplete();
  };

  const handleFinishAndCreateProject = () => {
    markOnboardingCompleted();
    onComplete();
    onCreateFirstProject();
  };

  const handleOpenGatewayConsole = () => {
    markOnboardingCompleted();
    onComplete();
    onOpenGateway();
  };

  const handleCheckGateway = () => {
    setCheckingGateway(true);
    onRefreshGateway();
    window.setTimeout(() => setCheckingGateway(false), 650);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-3 sm:p-5"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Welcome to EAY Workspace"
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            style={{ willChange: 'transform, opacity' }}
            className="w-full max-w-3xl h-[min(86vh,620px)] flex flex-col md:flex-row rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden shadow-2xl"
          >
            {/* Left Stepper Rail */}
            <aside className="w-full md:w-[224px] shrink-0 border-b md:border-b-0 md:border-r border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 flex flex-col justify-between">
              <div>
                <div className="px-4 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <EayLogo size={24} interactive={false} />
                    <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)] truncate">
                      eay workspace
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleFinish}
                    aria-label="Close welcome guide"
                    className="md:hidden p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <nav
                  aria-label="Onboarding steps"
                  className="p-2.5 flex md:flex-col gap-1 overflow-x-auto md:overflow-visible"
                >
                  {STEPS.map((item, idx) => {
                    const active = idx === step;
                    const completed = idx < step;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setStep(idx)}
                        aria-current={active ? 'step' : undefined}
                        className={`flex items-center justify-between gap-2 px-3 py-2 text-xs rounded-[var(--radius-sm)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold border border-[var(--border-strong)]'
                            : 'text-[var(--text-secondary)] border border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5 min-w-0">
                          <span
                            className={`font-mono text-[11px] tabular-nums ${
                              active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {item.index}.
                          </span>
                          <span className="truncate">{item.label}</span>
                        </span>
                        {completed && (
                          <Check
                            className="w-3.5 h-3.5 text-[var(--accent)] shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>

              <div className="hidden md:block px-4 py-3.5 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] space-y-1">
                <div className="font-mono tabular-nums text-[var(--text-secondary)]">
                  Step {step + 1} of {totalSteps}
                </div>
                <div>Use arrow keys or click any step to navigate.</div>
              </div>
            </aside>

            {/* Right Interactive Stage */}
            <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-[var(--bg-surface)]">
              {/* Top utility row */}
              <div className="hidden md:flex items-center justify-between px-6 py-3 border-b border-[var(--border-subtle)] shrink-0">
                <div className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
                  {STEPS[step].index}. {STEPS[step].label}
                </div>
                <button
                  type="button"
                  onClick={handleFinish}
                  aria-label="Close welcome guide"
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Step Body */}
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6">
                <AnimatePresence mode="wait">
                  {step === 0 && (
                    <WelcomeOnboardingModalWelcomeStep key="step-welcome" isAscii={isAscii} />
                  )}

                  {step === 1 && (
                    <WelcomeOnboardingModalAppearanceStep
                      key="step-appearance"
                      appearance={appearance}
                      activeTheme={activeTheme}
                      starterThemes={starterThemes}
                      onSelectTheme={onSelectTheme}
                      onUpdateAppearance={onUpdateAppearance}
                    />
                  )}

                  {step === 2 && (
                    <WelcomeOnboardingModalGatewayStep
                      key="step-gateway"
                      health={health}
                      gatewayUrl={gatewayUrl}
                      checkingGateway={checkingGateway}
                      handleCheckGateway={handleCheckGateway}
                      handleOpenGatewayConsole={handleOpenGatewayConsole}
                    />
                  )}

                  {step === 3 && <WelcomeOnboardingModalWorkflowStep key="step-workflow" />}

                  {step === 4 && (
                    <WelcomeOnboardingModalStartStep
                      key="step-start"
                      handleFinish={handleFinish}
                      handleFinishAndCreateProject={handleFinishAndCreateProject}
                    />
                  )}
                </AnimatePresence>
              </div>

              {/* Footer Controls */}
              <div className="px-6 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 flex items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleFinish}
                  className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Skip for now
                </button>

                <div className="flex items-center gap-2">
                  {!isFirst && (
                    <button
                      type="button"
                      onClick={() => setStep((s) => Math.max(0, s - 1))}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back</span>
                    </button>
                  )}

                  {!isLast ? (
                    <button
                      type="button"
                      onClick={() => setStep((s) => Math.min(totalSteps - 1, s + 1))}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
                    >
                      <span>Continue</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleFinish}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
                    >
                      <span>Get Started</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
