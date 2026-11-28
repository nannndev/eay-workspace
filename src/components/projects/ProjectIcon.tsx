import React, { useEffect, useState, useSyncExternalStore } from 'react';
import {
  BarChart3,
  BookOpen,
  Bot,
  Box,
  Code2,
  Cpu,
  Database,
  FlaskConical,
  Folder,
  FolderOpen,
  Gamepad2,
  Globe,
  Layers,
  Palette,
  Rocket,
  Server,
  Shield,
  ShoppingBag,
  Smartphone,
  Terminal,
  Zap,
} from 'lucide-react';
import { GatewayConfig, GatewayProject } from '../../types/gateway';
import * as GatewayConnection from '../../hooks/gateway/useGatewayConnection';
import {
  ProjectIconConfig,
  ProjectIconPresetId,
  detectProjectDefaultIcon,
  getCachedDetectedProjectIcon,
  readProjectIconFromMetadata,
  subscribeDetectedIcons,
} from '../../lib/projects/projectIcon';

export const PRESET_ICON_COMPONENTS: Record<
  ProjectIconPresetId,
  React.ComponentType<{ className?: string; style?: React.CSSProperties }>
> = {
  folder: Folder,
  code: Code2,
  terminal: Terminal,
  globe: Globe,
  server: Server,
  database: Database,
  cpu: Cpu,
  box: Box,
  layers: Layers,
  rocket: Rocket,
  zap: Zap,
  shield: Shield,
  smartphone: Smartphone,
  bot: Bot,
  palette: Palette,
  book: BookOpen,
  flask: FlaskConical,
  'shopping-bag': ShoppingBag,
  'bar-chart': BarChart3,
  gamepad: Gamepad2,
};

export function renderPresetIcon(
  presetId: ProjectIconPresetId,
  className: string,
  color?: string
): React.ReactElement {
  const Icon = PRESET_ICON_COMPONENTS[presetId] || Folder;
  return (
    <Icon
      className={className}
      style={{ color: color || 'var(--accent)' }}
    />
  );
}

interface ProjectIconProps {
  project?: GatewayProject | null;
  /** Optional explicit gateway config (falls back to GatewayContext when available). */
  config?: GatewayConfig;
  /** Optional explicit override config (used for live previews inside pickers). */
  iconOverride?: ProjectIconConfig | null;
  /** Whether the project folder is currently expanded (for default folder fallback). */
  isOpen?: boolean;
  /** Tailwind size classes for the icon / image element. */
  className?: string;
  /** Fallback presentation when no custom or detected icon exists. */
  fallback?: 'folder' | 'monogram';
  /** Monogram text when fallback === 'monogram'. */
  monogram?: string;
  /** Disable automatic background project-root icon detection. */
  disableAutoDetect?: boolean;
}

function useSafeGatewayConnection(): GatewayConnection.GatewayConnection | null {
  if (
    'useOptionalGateway' in GatewayConnection &&
    typeof GatewayConnection.useOptionalGateway === 'function'
  ) {
    return GatewayConnection.useOptionalGateway();
  }
  if (
    'useGateway' in GatewayConnection &&
    typeof GatewayConnection.useGateway === 'function'
  ) {
    try {
      return GatewayConnection.useGateway();
    } catch {
      return null;
    }
  }
  return null;
}

export const ProjectIcon: React.FC<ProjectIconProps> = ({
  project,
  config: configProp,
  iconOverride,
  isOpen = false,
  className = 'w-3.5 h-3.5 shrink-0',
  fallback = 'folder',
  monogram,
  disableAutoDetect = false,
}) => {
  const gateway = useSafeGatewayConnection();
  const effectiveConfig = configProp ?? gateway?.config;
  const isConnected = gateway ? gateway.isConnected : Boolean(configProp);
  const [imgBroken, setImgBroken] = useState(false);

  const explicitIcon =
    iconOverride !== undefined
      ? iconOverride
      : readProjectIconFromMetadata(project?.metadata);

  const projectId = project?.id || '';
  const projectRoot = project?.root;

  // Subscribe to shared detected-icon cache so all surfaces update together once detected
  const detectedRecord = useSyncExternalStore(
    subscribeDetectedIcons,
    () => (projectId ? getCachedDetectedProjectIcon(projectId, projectRoot) : null),
    () => null
  );

  // Trigger lightweight background detection only when no explicit icon is configured
  useEffect(() => {
    if (
      disableAutoDetect ||
      explicitIcon !== null ||
      !isConnected ||
      !effectiveConfig ||
      !projectId ||
      !projectRoot ||
      detectedRecord !== null
    ) {
      return;
    }
    void detectProjectDefaultIcon(effectiveConfig, projectId, projectRoot);
  }, [
    disableAutoDetect,
    explicitIcon,
    isConnected,
    effectiveConfig,
    projectId,
    projectRoot,
    detectedRecord,
  ]);

  const resolvedImageUrl =
    explicitIcon?.kind === 'upload' || explicitIcon?.kind === 'detected'
      ? explicitIcon.dataUrl
      : explicitIcon === null && detectedRecord?.status === 'found'
      ? detectedRecord.dataUrl
      : null;

  useEffect(() => {
    setImgBroken(false);
  }, [resolvedImageUrl]);

  // 1. Uploaded or detected image icon
  if (resolvedImageUrl && !imgBroken) {
    return (
      <img
        src={resolvedImageUrl}
        alt=""
        aria-hidden="true"
        draggable={false}
        onError={() => setImgBroken(true)}
        className={`${className} rounded-[3px] object-contain select-none`}
      />
    );
  }

  // 2. Explicit preset Lucide icon
  if (explicitIcon?.kind === 'preset') {
    const color =
      explicitIcon.color ||
      (explicitIcon.presetId === 'folder'
        ? isOpen
          ? 'var(--icon-folder-open)'
          : 'var(--icon-folder)'
        : 'var(--accent)');
    if (explicitIcon.presetId === 'folder' && isOpen) {
      return <FolderOpen className={className} style={{ color }} />;
    }
    return renderPresetIcon(explicitIcon.presetId, className, color);
  }

  // 3. System default fallback (monogram in mini-rail or Folder/FolderOpen everywhere else)
  if (fallback === 'monogram' && monogram) {
    return <span>{monogram}</span>;
  }

  return isOpen ? (
    <FolderOpen
      className={className}
      style={{ color: 'var(--icon-folder-open)' }}
    />
  ) : (
    <Folder
      className={className}
      style={{ color: 'var(--icon-folder)' }}
    />
  );
};
