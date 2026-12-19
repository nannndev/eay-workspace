import {
  Columns2,
  LayoutGrid,
  PanelLeft,
  PanelRight,
  Shield,
  Sliders,
  Sparkles,
  Terminal,
  Type,
  Volume2,
  VolumeX,
  Wand2,
  Zap,
} from 'lucide-react';
import {
  MOTION_CYCLE,
  REASONING_CYCLE,
  SCALE_CYCLE,
  SURFACE_CYCLE,
  SURFACE_LABELS,
  TRANSITION_CYCLE,
  TRANSITION_LABELS,
  WIDTH_CYCLE,
} from '../../../lib/workspace/search/buildCommandItemsCycles';
import type { CommandCatalogInput, CommandItem } from './buildCommandItems';

export type CommandQuickSettingsInput = Pick<
  CommandCatalogInput,
  | 'sidebarOpen'
  | 'showCanvas'
  | 'activeSession'
  | 'appearance'
  | 'onToggleSidebar'
  | 'onToggleCanvas'
  | 'onUpdateAppearance'
  | 'onUpdateActiveSession'
>;

export function buildCommandQuickSettingsItems({
  sidebarOpen,
  showCanvas,
  activeSession,
  appearance,
  onToggleSidebar,
  onToggleCanvas,
  onUpdateAppearance,
  onUpdateActiveSession,
}: CommandQuickSettingsInput): CommandItem[] {
  // 6. Quick Settings Toggles
  const nextSurface =
    SURFACE_CYCLE[(SURFACE_CYCLE.indexOf(appearance.surfacePattern) + 1) % SURFACE_CYCLE.length];
  const nextTransition =
    TRANSITION_CYCLE[
      (TRANSITION_CYCLE.indexOf(appearance.themeTransition) + 1) % TRANSITION_CYCLE.length
    ];
  const nextWidth =
    WIDTH_CYCLE[(WIDTH_CYCLE.indexOf(appearance.chatWidth) + 1) % WIDTH_CYCLE.length];
  const nextScale =
    SCALE_CYCLE[(SCALE_CYCLE.indexOf(appearance.fontScale) + 1) % SCALE_CYCLE.length];
  const nextMotion =
    MOTION_CYCLE[(MOTION_CYCLE.indexOf(appearance.motionPreset) + 1) % MOTION_CYCLE.length];
  const nextReasoning =
    REASONING_CYCLE[
      (REASONING_CYCLE.indexOf(activeSession.reasoningEffort) + 1) % REASONING_CYCLE.length
    ];

  return [
    {
      id: 'setting:terminal-mode',
      title: 'Toggle Terminal Mode (TUI)',
      subtitle: 'Switch between standard workspace and monospace terminal interface',
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['terminal', 'tui', 'monospace', 'crt', 'interface', 'mode', 'toggle'],
      icon: <Terminal className="w-4 h-4" />,
      rightText: appearance.interfaceMode === 'terminal' ? 'On' : 'Off',
      shortcut: 'Ctrl+Shift+T',
      isActive: appearance.interfaceMode === 'terminal',
      onSelect: (origin) =>
        onUpdateAppearance(
          {
            interfaceMode: appearance.interfaceMode === 'terminal' ? 'standard' : 'terminal',
          },
          origin,
          true
        ),
    },
    {
      id: 'setting:ascii-mode',
      title: 'Toggle Fully ASCII Theme Mode (100%)',
      subtitle: 'Pure monospace wireframe, 0px corners, dashed rules, and ASCII glyph chrome',
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['ascii', 'wireframe', 'retro', 'box-drawing', 'tui', 'monospace', 'mode', 'theme'],
      icon: <span className="font-mono text-xs font-bold text-[var(--accent)]">[#]</span>,
      rightText: appearance.interfaceMode === 'ascii' ? '100%' : 'Off',
      isActive: appearance.interfaceMode === 'ascii',
      onSelect: (origin) =>
        onUpdateAppearance(
          {
            interfaceMode: appearance.interfaceMode === 'ascii' ? 'standard' : 'ascii',
          },
          origin,
          true
        ),
    },
    {
      id: 'setting:sidebar',
      title: sidebarOpen ? 'Collapse Left Sidebar' : 'Expand Left Sidebar',
      subtitle: 'Show or hide the navigation and thread rail',
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['sidebar', 'rail', 'collapse', 'expand', 'toggle', 'layout'],
      icon: <PanelLeft className="w-4 h-4" />,
      rightText: sidebarOpen ? 'Open' : 'Hidden',
      shortcut: 'Ctrl+B',
      onSelect: () => onToggleSidebar(),
    },
    {
      id: 'setting:canvas',
      title: showCanvas ? 'Close Split Canvas Panel' : 'Open Split Canvas Panel',
      subtitle: 'Toggle live code, markdown, and HTML artifact preview pane',
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['canvas', 'artifact', 'preview', 'split', 'panel', 'toggle'],
      icon: <PanelRight className="w-4 h-4" />,
      rightText: showCanvas ? 'Open' : 'Closed',
      shortcut: 'Ctrl+.',
      onSelect: () => onToggleCanvas(),
    },
    {
      id: 'setting:scanlines',
      title: 'Toggle CRT Scanlines',
      subtitle: 'Subtle phosphor scanline overlay for Terminal Mode',
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['scanlines', 'crt', 'terminal', 'retro', 'toggle'],
      icon: <Sliders className="w-4 h-4" />,
      rightText: appearance.terminalScanlines ? 'On' : 'Off',
      isActive: appearance.terminalScanlines,
      onSelect: () =>
        onUpdateAppearance({ terminalScanlines: !appearance.terminalScanlines }),
    },
    {
      id: 'setting:privacy-emails',
      title: 'Toggle Hide Email Addresses',
      subtitle: 'Blur account emails for screen sharing',
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['privacy', 'email', 'hide', 'blur', 'sensor', 'censor', 'screen share'],
      icon: <Sliders className="w-4 h-4" />,
      rightText: appearance.privacyEmails ? 'On' : 'Off',
      isActive: appearance.privacyEmails,
      onSelect: () => onUpdateAppearance({ privacyEmails: !appearance.privacyEmails }),
    },
    {
      id: 'setting:privacy-names',
      title: 'Toggle Hide Project & Chat Names',
      subtitle: 'Blur project names and session titles for screen sharing',
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['privacy', 'project', 'session', 'title', 'hide', 'blur', 'sensor', 'censor', 'screen share'],
      icon: <Sliders className="w-4 h-4" />,
      rightText: appearance.privacyNames ? 'On' : 'Off',
      isActive: appearance.privacyNames,
      onSelect: () => onUpdateAppearance({ privacyNames: !appearance.privacyNames }),
    },
    {
      id: 'setting:agent-sound',
      title: 'Toggle Agent Action & Chat Sounds',
      subtitle: `Subtle ${appearance.agentSoundStyle || 'ping'} cue when messages or responses appear`,
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['sound', 'audio', 'mute', 'unmute', 'ping', 'click', 'agent', 'chime'],
      icon: (appearance.agentSoundOn ?? true) ? (
        <Volume2 className="w-4 h-4" />
      ) : (
        <VolumeX className="w-4 h-4" />
      ),
      rightText: (appearance.agentSoundOn ?? true) ? 'On' : 'Off',
      isActive: appearance.agentSoundOn ?? true,
      onSelect: () =>
        onUpdateAppearance({ agentSoundOn: !(appearance.agentSoundOn ?? true) }),
    },
    {
      id: 'setting:redact-secrets',
      title: 'Toggle Secret Redaction (Active Thread)',
      subtitle: 'Mask API keys and tokens before sending to gateway',
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['security', 'secret', 'redact', 'mask', 'privacy', 'toggle'],
      icon: <Shield className="w-4 h-4" />,
      rightText: activeSession.redactSecrets ? 'On' : 'Off',
      isActive: activeSession.redactSecrets,
      onSelect: () =>
        onUpdateActiveSession((prev) => ({
          ...prev,
          redactSecrets: !prev.redactSecrets,
        })),
    },
    {
      id: 'setting:surface-pattern',
      title: `Cycle Surface Pattern → ${SURFACE_LABELS[nextSurface]}`,
      subtitle: `Current: ${SURFACE_LABELS[appearance.surfacePattern]}`,
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['surface', 'pattern', 'background', 'dots', 'grid', 'mesh', 'canvas'],
      icon: <LayoutGrid className="w-4 h-4" />,
      rightText: SURFACE_LABELS[appearance.surfacePattern],
      onSelect: () => onUpdateAppearance({ surfacePattern: nextSurface }),
    },
    {
      id: 'setting:theme-transition',
      title: `Cycle Theme Transition → ${TRANSITION_LABELS[nextTransition]}`,
      subtitle: `Current: ${TRANSITION_LABELS[appearance.themeTransition]}`,
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['transition', 'animation', 'pattern', 'iris', 'weave', 'ripple'],
      icon: <Wand2 className="w-4 h-4" />,
      rightText: TRANSITION_LABELS[appearance.themeTransition],
      onSelect: () => onUpdateAppearance({ themeTransition: nextTransition }),
    },
    {
      id: 'setting:chat-width',
      title: `Cycle Reading Width → ${nextWidth}`,
      subtitle: `Current conversation column width: ${appearance.chatWidth}`,
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['width', 'column', 'layout', 'narrow', 'standard', 'wide'],
      icon: <Columns2 className="w-4 h-4" />,
      rightText: appearance.chatWidth,
      onSelect: () => onUpdateAppearance({ chatWidth: nextWidth }),
    },
    {
      id: 'setting:font-scale',
      title: `Cycle Text Scale → ${nextScale.toUpperCase()}`,
      subtitle: `Current typography scale: ${appearance.fontScale.toUpperCase()}`,
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['font', 'text', 'size', 'scale', 'typography'],
      icon: <Type className="w-4 h-4" />,
      rightText: appearance.fontScale.toUpperCase(),
      onSelect: () => onUpdateAppearance({ fontScale: nextScale }),
    },
    {
      id: 'setting:motion-preset',
      title: `Cycle Motion Feel → ${nextMotion}`,
      subtitle: `Current animation preset: ${appearance.motionPreset}`,
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['motion', 'animation', 'spring', 'fluid', 'snappy', 'reduced'],
      icon: <Zap className="w-4 h-4" />,
      rightText: appearance.motionPreset,
      onSelect: () => onUpdateAppearance({ motionPreset: nextMotion }),
    },
    {
      id: 'setting:reasoning-effort',
      title: `Cycle Reasoning Effort → ${nextReasoning}`,
      subtitle: `Active thread thinking depth: ${activeSession.reasoningEffort}`,
      category: 'Quick Settings',
      scope: 'settings',
      keywords: ['reasoning', 'thinking', 'effort', 'depth', 'high', 'off'],
      icon: <Sparkles className="w-4 h-4" />,
      rightText: activeSession.reasoningEffort,
      onSelect: () =>
        onUpdateActiveSession((prev) => ({
          ...prev,
          reasoningEffort: nextReasoning,
        })),
    }
  ];
}
