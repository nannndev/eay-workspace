import { GatewayConfig } from '../../types/gateway';
import { getWorkspacePrefs, setWorkspacePref } from '../gateway';

/**
 * localStorage keys that hold the user's own data and live in the gateway DB. Per-device UI state
 * (appearance, gateway URL, open panels, recents) deliberately stays browser-only.
 */
export const SYNCED_PREF_KEYS = [
  'eay_project_order_v1',
  'eay_hidden_projects_v1',
  'eay_prompt_templates_v1',
  'eay_agent_characters_v1',
  'eay_agent_personality_prefs_v1',
  'eay_workspace_custom_themes_v1',
] as const;

const SYNCED = new Set<string>(SYNCED_PREF_KEYS);
const MIGRATED_KEY = 'eay_workspace_prefs_migrated_v1';

let activeConfig: GatewayConfig | null = null;
let installed = false;

function readLocal(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function push(key: string, value: unknown) {
  const cfg = activeConfig;
  if (!cfg) return;
  void setWorkspacePref(cfg, key, value).catch(() => {
    // Gateway offline: the next hydrate re-uploads browser values it does not have.
  });
}

/**
 * Write-through: the existing load/save helpers keep using localStorage; writes to synced keys are
 * mirrored to the gateway. Patching setItem avoids touching every feature's storage code.
 */
function installWriteThrough() {
  if (installed || typeof Storage === 'undefined') return;
  installed = true;
  const original = Storage.prototype.setItem;
  Storage.prototype.setItem = function setItem(this: Storage, key: string, value: string) {
    original.call(this, key, value);
    if (this === window.localStorage && SYNCED.has(key)) {
      try {
        push(key, JSON.parse(value));
      } catch {
        // Not JSON: nothing these keys ever store.
      }
    }
  };
}

/**
 * Pulls preferences from the gateway into localStorage (DB wins), uploads browser-only values the
 * DB lacks (first-run migration), then mirrors future writes. Returns the keys that changed locally.
 */
export async function hydrateWorkspacePrefs(config: GatewayConfig): Promise<string[]> {
  installWriteThrough();
  const remote = await getWorkspacePrefs(config);
  activeConfig = config;
  const changed: string[] = [];
  for (const key of SYNCED_PREF_KEYS) {
    const local = readLocal(key);
    if (key in remote) {
      const next = JSON.stringify(remote[key]);
      if (JSON.stringify(local) !== next) {
        activeConfig = null; // don't echo the DB value back
        try {
          localStorage.setItem(key, next);
        } finally {
          activeConfig = config;
        }
        changed.push(key);
      }
    } else if (local !== undefined) {
      push(key, local);
    }
  }
  try {
    localStorage.setItem(MIGRATED_KEY, '1');
  } catch {
    // Ignore storage restrictions
  }
  return changed;
}

/** Stop mirroring (gateway disconnected or config changed). */
export function pauseWorkspacePrefSync() {
  activeConfig = null;
}
