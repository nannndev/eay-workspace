import { GatewayEvent } from '../types/gateway';
import { ProjectChangeStatus } from './gatewayClient';

// Turn gateway activity events into project file changes (used by the Files panel).

/** Normalize an event file path to a project-relative path when possible */
export function normalizeEventPath(rawFile: string, projectRoot?: string): string {
  const clean = rawFile.trim().replace(/\\/g, '/');
  if (!projectRoot) return clean.replace(/^\.\//, '');
  const rootClean = projectRoot.trim().replace(/\\/g, '/').replace(/\/+$/, '');
  if (clean.startsWith(`${rootClean}/`)) {
    return clean.slice(rootClean.length + 1);
  }
  return clean.replace(/^\.\//, '');
}

export function isFileMutationEvent(ev: GatewayEvent): boolean {
  const meta = ev.meta;
  if (!meta?.file || typeof meta.file !== 'string') return false;
  const action = String(meta.action || '').toLowerCase();
  const tool = String(meta.tool || '').toLowerCase();
  if (typeof meta.added === 'number' || typeof meta.removed === 'number') return true;
  if (typeof meta.diff === 'string' || typeof meta.patch === 'string') return true;
  if (
    ['edit', 'write', 'create', 'delete', 'remove', 'patch', 'update', 'modify', 'save'].some((k) =>
      action.includes(k)
    )
  ) {
    return true;
  }
  if (
    ['write', 'edit', 'patch', 'replace', 'create', 'delete', 'save'].some((k) =>
      tool.includes(k)
    )
  ) {
    return true;
  }
  return false;
}

export function inferStatusFromEvent(ev: GatewayEvent): ProjectChangeStatus {
  const action = String(ev.meta?.action || '').toLowerCase();
  const tool = String(ev.meta?.tool || '').toLowerCase();
  if (action.includes('create') || action.includes('add') || tool.includes('create')) return 'A';
  if (action.includes('delete') || action.includes('remove') || tool.includes('delete')) return 'D';
  return 'M';
}
