import {
  GatewayConfig,
  GatewaySettings,
} from '../../types/gateway';
import { gwFetch } from './http';

export async function getRoutingSettings(config: GatewayConfig): Promise<GatewaySettings> {
  const data = await gwFetch<{ settings: GatewaySettings; auto_order?: string[] }>(
    config,
    '/gateway/settings'
  );
  return {
    ...data.settings,
    auto_order: data.auto_order || [],
  };
}

export async function updateRoutingSettings(
  config: GatewayConfig,
  patch: Partial<GatewaySettings> & { clear_gemini_secret?: boolean }
): Promise<void> {
  await gwFetch(config, '/gateway/settings', {
    method: 'POST',
    body: JSON.stringify(patch),
  });
}

export async function listCombos(config: GatewayConfig): Promise<Record<string, string[]>> {
  const data = await gwFetch<{ combos?: Record<string, string[]> }>(config, '/gateway/combos');
  return data.combos || {};
}

export async function saveCombo(
  config: GatewayConfig,
  name: string,
  targets: string[]
): Promise<void> {
  await gwFetch(config, '/gateway/combos', {
    method: 'POST',
    body: JSON.stringify({ name, targets }),
  });
}

export async function deleteCombo(config: GatewayConfig, name: string): Promise<void> {
  await gwFetch(config, `/gateway/combos/${encodeURIComponent(name)}`, { method: 'DELETE' });
}

export type AssistantMode = 'read_only' | 'standard' | 'god';
export type AssistantApproval = 'auto' | 'manual_for_writes' | 'manual';
export interface AssistantSettings {
  agent: string;
  mode: AssistantMode;
  approval: AssistantApproval;
  model: string;
}

/** The workspace assistant's access mode, approval and model (`/gateway/assistant`). */
export async function getAssistantSettings(config: GatewayConfig): Promise<AssistantSettings> {
  return gwFetch<AssistantSettings>(config, '/gateway/assistant');
}

export async function updateAssistantSettings(
  config: GatewayConfig,
  patch: Partial<Pick<AssistantSettings, 'mode' | 'approval' | 'model'>>
): Promise<AssistantSettings> {
  return gwFetch<AssistantSettings>(config, '/gateway/assistant', {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}
