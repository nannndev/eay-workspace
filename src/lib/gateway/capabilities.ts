import type { GatewayCapabilities, GatewayCapabilityKey, GatewayHealth } from '../../types/gateway';

const KNOWN_KEYS: GatewayCapabilityKey[] = [
  'project_files',
  'project_search',
  'project_git',
  'project_terminal',
  'project_pty',
  'cortex',
  'tasks',
  'tasks_github_pull',
  'workspace_sessions',
  'events',
  'mcp',
  'agents',
  'skills',
  'telegram_account',
  'telegram',
];

/** Parse the `capabilities` object from `/gateway/health`. Returns undefined when absent/invalid. */
export function parseGatewayCapabilities(raw: unknown): GatewayCapabilities | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const out: GatewayCapabilities = {};
  let any = false;
  for (const key of KNOWN_KEYS) {
    if (typeof src[key] === 'boolean') {
      out[key] = src[key];
      any = true;
    }
  }
  return any ? out : undefined;
}

/**
 * Whether a surface is available.
 * - `true` / `false` when the core is online and advertised capabilities
 * - `null` when unknown (no health yet, offline, or legacy core without the field)
 *   Callers should only hard-block on explicit `false`.
 */
export function gatewayHasCapability(
  health: GatewayHealth | null | undefined,
  key: GatewayCapabilityKey,
): boolean | null {
  if (!health || health.status !== 'ok') return null;
  if (!health.capabilities) return null;
  return health.capabilities[key] === true;
}

/** True when the core is online but too old to advertise IDE capabilities. */
export function gatewayNeedsCapabilitiesUpgrade(health: GatewayHealth | null | undefined): boolean {
  return Boolean(health && health.status === 'ok' && !health.capabilities);
}
