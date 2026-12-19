import React from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  ArrowRight,
  Check,
  FolderPlus,
  Hash,
  KanbanSquare,
  Layers,
  Monitor,
  Plug,
  RefreshCw,
  Server,
  Terminal,
} from 'lucide-react';
import { AppearancePreferences, InterfaceMode, WorkspaceTheme } from '../../types/theme';
import { GatewayHealth } from '../../types/gateway';
import { EayLogo } from '../ui/EayLogo';
import { EayAsciiLogo } from '../ui/EayAsciiLogo';
import { ThemeMiniPreview } from '../theme/ThemeMiniPreview';
import type { WelcomeOnboardingModalProps } from './WelcomeOnboardingModal';

const SHORTCUT_ITEMS = [
  {
    keys: ['Ctrl/Cmd', 'K'],
    title: 'Command Palette',
    desc: 'Jump to any project, session, agent, or setting instantly.',
  },
  {
    keys: ['Ctrl/Cmd', 'Shift', 'K'],
    title: 'Appearance & Theme Studio',
    desc: 'Customize themes, CRT scanlines, transitions, and toasts.',
  },
  {
    keys: ['Ctrl/Cmd', 'Shift', 'T'],
    title: 'Toggle Terminal Mode',
    desc: 'Switch between Studio chrome and monospace CLI view.',
  },
  {
    keys: ['Ctrl/Cmd', 'B'],
    title: 'Toggle Navigation Sidebar',
    desc: 'Reclaim full horizontal canvas width while coding or writing.',
  },
] as const;

/** Step 01: product introduction. */
export const WelcomeOnboardingModalWelcomeStep: React.FC<{ isAscii: boolean }> = ({ isAscii }) => {
  return (
    <motion.div
      key="step-welcome"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.16 }}
      className="space-y-6"
    >
      <div className="flex items-center gap-4">
        {isAscii ? (
          <EayAsciiLogo compact />
        ) : (
          <EayLogo size={52} ambient accentRibs interactive={false} />
        )}
        <div className="min-w-0">
          <h2 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] m-0 [text-wrap:balance]">
            Welcome to EAY Workspace
          </h2>
          <p className="text-xs text-[var(--text-muted)] m-0 mt-1">
            Local-first AI studio · Multi-agent orchestration · Powered by eay-core
          </p>
        </div>
      </div>

      <p className="text-sm text-[var(--text-secondary)] leading-relaxed m-0">
        Built for engineers and builders who want full control over their coding sessions, project memory, task dependencies, and model routing without vendor lock-in.
      </p>

      <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
        <div className="py-3.5 flex items-start gap-3">
          <Server className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
          <div>
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Local-First Gateway Architecture
            </div>
            <div className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
              Connect your own providers, virtual keys, and fallback routing through <span className="font-mono text-[var(--text-secondary)]">eay-gateway</span>.
            </div>
          </div>
        </div>

        <div className="py-3.5 flex items-start gap-3">
          <Activity className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
          <div>
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Visual Task Graphs &amp; Live Agent Trees
            </div>
            <div className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
              Track blocked vs. ready tasks in an interactive dependency graph and inspect active subagent runs in real time.
            </div>
          </div>
        </div>

        <div className="py-3.5 flex items-start gap-3">
          <Monitor className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
          <div>
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Tailored to Your Visual Taste
            </div>
            <div className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
              Switch effortlessly between Studio, Terminal (TUI), and Fully ASCII wireframe modes with CRT scanline depth.
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export interface WelcomeOnboardingModalAppearanceStepProps {
  appearance: AppearancePreferences;
  activeTheme: WorkspaceTheme;
  starterThemes: WorkspaceTheme[];
  onSelectTheme: WelcomeOnboardingModalProps['onSelectTheme'];
  onUpdateAppearance: WelcomeOnboardingModalProps['onUpdateAppearance'];
}

/** Step 02: interface mode and starter theme pickers (applied live). */
export const WelcomeOnboardingModalAppearanceStep: React.FC<
  WelcomeOnboardingModalAppearanceStepProps
> = ({ appearance, activeTheme, starterThemes, onSelectTheme, onUpdateAppearance }) => {
  return (
    <motion.div
      key="step-appearance"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.16 }}
      className="space-y-5"
    >
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)] m-0">
          Choose your workspace look
        </h2>
        <p className="text-xs text-[var(--text-muted)] m-0 mt-1">
          Changes apply live right behind this dialog. You can fine-tune everything later in Theme Studio.
        </p>
      </div>

      {/* Interface Mode segmented buttons */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-[var(--text-primary)]">
          Interface Mode
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'standard' as InterfaceMode, label: 'Studio', icon: Monitor },
              { id: 'terminal' as InterfaceMode, label: 'Terminal (TUI)', icon: Terminal },
              { id: 'ascii' as InterfaceMode, label: 'Fully ASCII', icon: Hash },
            ] as const
          ).map((mode) => {
            const Icon = mode.icon;
            const active = appearance.interfaceMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                aria-pressed={active}
                onClick={(e) =>
                  onUpdateAppearance(
                    { interfaceMode: mode.id },
                    { x: e.clientX, y: e.clientY },
                    true
                  )
                }
                className={`flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Starter Theme Swatches */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[var(--text-primary)]">
            Starter Palettes
          </span>
          <span className="text-[var(--text-muted)]">
            Active: {activeTheme.name}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {starterThemes.map((t) => {
            const selected = activeTheme.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-label={`Select ${t.name} theme`}
                onClick={(e) =>
                  onSelectTheme(t, { x: e.clientX, y: e.clientY })
                }
                className={`text-left p-2 rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                  selected
                    ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                }`}
              >
                <ThemeMiniPreview
                  theme={t}
                  compact
                  forceAscii={appearance.interfaceMode === 'ascii'}
                />
                <div className="mt-2 flex items-center justify-between gap-1.5 px-0.5">
                  <span className="text-[11.5px] font-medium text-[var(--text-primary)] truncate">
                    {t.name}
                  </span>
                  {selected && (
                    <Check className="w-3 h-3 text-[var(--accent)] shrink-0" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
};

export interface WelcomeOnboardingModalGatewayStepProps {
  health: GatewayHealth;
  gatewayUrl: string;
  checkingGateway: boolean;
  handleCheckGateway: () => void;
  handleOpenGatewayConsole: () => void;
}

/** Step 03: local gateway connection status. */
export const WelcomeOnboardingModalGatewayStep: React.FC<WelcomeOnboardingModalGatewayStepProps> = ({
  health,
  gatewayUrl,
  checkingGateway,
  handleCheckGateway,
  handleOpenGatewayConsole,
}) => {
  return (
    <motion.div
      key="step-gateway"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.16 }}
      className="space-y-5"
    >
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)] m-0">
          Connect your local gateway
        </h2>
        <p className="text-xs text-[var(--text-muted)] m-0 mt-1">
          EAY Workspace talks to your local <span className="font-mono text-[var(--text-secondary)]">eay-core</span> gateway for model routing, projects, and agent runs.
        </p>
      </div>

      <div className="border border-[var(--border-subtle)] rounded-[var(--radius-base)] bg-[var(--bg-canvas)] divide-y divide-[var(--border-subtle)]">
        <div className="px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-[var(--text-muted)]">Connection Status</div>
            <div className="mt-1 flex items-center gap-2 text-sm font-semibold">
              <span
                className={
                  health.status === 'ok'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }
              >
                {health.status === 'ok'
                  ? `Connected · v${health.version || '0.6'}`
                  : 'Offline · Local mode ready'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCheckGateway}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${checkingGateway ? 'animate-spin' : ''}`}
            />
            <span>Check Connection</span>
          </button>
        </div>

        <div className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
          <span className="text-[var(--text-muted)]">Endpoint</span>
          <span className="font-mono text-[var(--text-secondary)] truncate">
            {gatewayUrl || 'http://127.0.0.1:8080'}
          </span>
        </div>
      </div>

      <div className="space-y-2.5 text-xs text-[var(--text-secondary)] leading-relaxed">
        <p className="m-0">
          {health.status === 'ok'
            ? 'Your local gateway is online and ready. You can manage API providers, virtual keys, and routing rules anytime from Gateway & Routing.'
            : 'No local gateway detected right now — and that is completely fine. You can explore the workspace, organize local chats, and configure your gateway endpoint whenever you are ready.'}
        </p>
        <div>
          <button
            type="button"
            onClick={handleOpenGatewayConsole}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
          >
            <span>Open Gateway &amp; Routing console</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </motion.div>
  );
};

/** Step 04: the three core workflow pillars. */
export const WelcomeOnboardingModalWorkflowStep: React.FC = () => {
  return (
    <motion.div
      key="step-workflow"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.16 }}
      className="space-y-5"
    >
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)] m-0">
          Three pillars of your workspace
        </h2>
        <p className="text-xs text-[var(--text-muted)] m-0 mt-1">
          Everything is organized around projects so context, tasks, and agents stay in sync.
        </p>
      </div>

      <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
        <div className="py-4 flex items-start gap-3.5">
          <Layers className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Workspace &amp; Project Coretext
            </div>
            <p className="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">
              Vibe code, write, or research alongside a live split artifact canvas, integrated file explorer, and per-project Coretext memory that keeps architectural decisions grounded.
            </p>
          </div>
        </div>

        <div className="py-4 flex items-start gap-3.5">
          <KanbanSquare className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Tasks Dependency Graph &amp; Agent Tree
            </div>
            <p className="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">
              Visualize ready vs. blocked tasks in a D3 directed graph with Tree, Radial, and Circle layouts, and monitor multi-agent delegation and approvals live.
            </p>
          </div>
        </div>

        <div className="py-4 flex items-start gap-3.5">
          <Plug className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Skills, MCP &amp; GitHub Integration
            </div>
            <p className="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">
              Extend agent capabilities with reusable skills, Model Context Protocol (MCP) tool servers, and repository-aware GitHub workflows.
            </p>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export interface WelcomeOnboardingModalStartStepProps {
  handleFinish: () => void;
  handleFinishAndCreateProject: () => void;
}

/** Step 05: shortcut cheatsheet and finish actions. */
export const WelcomeOnboardingModalStartStep: React.FC<WelcomeOnboardingModalStartStepProps> = ({
  handleFinish,
  handleFinishAndCreateProject,
}) => {
  return (
    <motion.div
      key="step-start"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.16 }}
      className="space-y-5"
    >
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)] m-0">
          Ready to build
        </h2>
        <p className="text-xs text-[var(--text-muted)] m-0 mt-1">
          Keep these four keyboard shortcuts handy — you can reopen this guide anytime from About or Command Palette.
        </p>
      </div>

      <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
        {SHORTCUT_ITEMS.map((item) => (
          <div
            key={item.title}
            className="py-3 flex items-center justify-between gap-4"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                {item.title}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                {item.desc}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {item.keys.map((k) => (
                <kbd
                  key={k}
                  className="px-1.5 py-0.5 text-[10.5px] font-mono tabular-nums rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                >
                  {k}
                </kbd>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="pt-1 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleFinishAndCreateProject}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors whitespace-nowrap cursor-pointer"
        >
          <FolderPlus className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>Create First Project</span>
        </button>
        <button
          type="button"
          onClick={handleFinish}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
        >
          <span>Enter Workspace</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </motion.div>
  );
};
