import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  ExternalLink,
  Github,
  Globe,
  MessageCircle,
  RefreshCw,
  Tag,
  X,
} from 'lucide-react';
import { GatewayHealth } from '../../types/gateway';
import { APP_VERSION, type DesktopUpdaterState } from '../../hooks/useDesktopUpdater';
import { EayLogo } from '../ui/EayLogo';

interface AboutAppModalProps {
  open: boolean;
  onClose: () => void;
  onReplayWelcome?: () => void;
  health: GatewayHealth;
  updater?: DesktopUpdaterState;
}

const COMMUNITY_LINKS = [
  {
    label: 'Discord Community',
    description: 'Chat, feedback, showcase & support',
    href: 'https://discord.gg/vPPvgH6jAv',
    icon: MessageCircle,
    accent: 'text-indigo-400',
  },
  {
    label: 'GitHub — EAY Core',
    description: 'Rust AI gateway, routing & providers',
    href: 'https://github.com/Eay-Core/eay-core',
    icon: Github,
    accent: 'text-[var(--text-primary)]',
  },
  {
    label: 'GitHub — EAY Workspace',
    description: 'Desktop & web workspace client',
    href: 'https://github.com/nannndev/eay-workspace',
    icon: Github,
    accent: 'text-[var(--text-primary)]',
  },
  {
    label: 'Website & Docs',
    description: 'Guides, API reference & architecture',
    href: 'https://eay-core.github.io',
    icon: Globe,
    accent: 'text-emerald-400',
  },
  {
    label: 'Releases & Changelog',
    description: 'Latest desktop installers & release notes',
    href: 'https://github.com/nannndev/eay-workspace/releases',
    icon: Tag,
    accent: 'text-amber-400',
  },
  {
    label: 'EAY Core Releases',
    description: 'Gateway binaries & Homebrew updates',
    href: 'https://github.com/Eay-Core/eay-core/releases',
    icon: BookOpen,
    accent: 'text-sky-400',
  },
];

export const AboutAppModal: React.FC<AboutAppModalProps> = ({
  open,
  onClose,
  onReplayWelcome,
  health,
  updater,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const workspaceVersion = updater?.currentVersion || APP_VERSION;
  const gatewayVersion = health.status === 'ok' ? `v${health.version || '0.13.0'}` : 'Offline';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="About EAY Workspace"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[calc(100vh-2rem)] flex flex-col rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl overflow-hidden"
      >
        {/* Header / Brand Hero */}
        <div
          className="relative px-5 pt-6 pb-5 border-b border-[var(--border-subtle)] text-center"
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--accent) 14%, transparent), transparent 68%)',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close About dialog"
            className="absolute right-3 top-3 p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="inline-flex justify-center mb-3">
            <EayLogo size={58} ambient accentRibs />
          </div>

          <h2 className="text-base font-semibold tracking-tight m-0">EAY Workspace</h2>
          <p className="text-xs text-[var(--text-muted)] mt-1 mb-3 leading-relaxed">
            Local-first AI workspace for vibe coding, research, and multi-agent orchestration
            powered by <span className="font-mono text-[var(--text-secondary)]">eay-core</span>.
          </p>

          <div className="inline-flex items-center gap-2 text-[11px] font-mono">
            <span className="px-2 py-0.5 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
              Workspace v{workspaceVersion}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full border ${
                health.status === 'ok'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
              }`}
            >
              Gateway {gatewayVersion}
            </span>
          </div>
        </div>

        {/* Links */}
        <div className="p-3 space-y-1 overflow-y-auto min-h-0 flex-1">
          {COMMUNITY_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <a
                key={item.href}
                href={item.href}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between gap-3 px-3 py-2 rounded-[var(--radius-sm)] hover:bg-[var(--bg-hover)] transition-colors group"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${item.accent}`} />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {item.label}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)] truncate">
                      {item.description}
                    </div>
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--accent)] shrink-0 transition-colors" />
              </a>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50">
          <span className="text-[10.5px] font-mono text-[var(--text-muted)]">
            Built by @Eay-Core
          </span>
          <div className="flex items-center gap-2">
            {onReplayWelcome && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onReplayWelcome();
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent)]/60 cursor-pointer"
              >
                <BookOpen className="w-3 h-3" />
                <span>Welcome Guide</span>
              </button>
            )}
            {updater && (
              <button
                type="button"
                disabled={updater.status === 'checking'}
                onClick={() =>
                  updater.status === 'available'
                    ? void updater.installUpdate()
                    : void updater.checkForUpdates(false)
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent)]/60 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3 h-3 ${updater.status === 'checking' ? 'animate-spin' : ''}`}
                />
                <span>
                  {updater.status === 'available'
                    ? `Install v${updater.availableVersion}`
                    : updater.status === 'checking'
                      ? 'Checking…'
                      : updater.status === 'up-to-date'
                        ? 'Up to date'
                        : 'Check Updates'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
