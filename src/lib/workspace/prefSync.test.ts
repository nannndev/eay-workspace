// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../gateway', () => ({ getWorkspacePrefs: vi.fn(), setWorkspacePref: vi.fn() }));
import { getWorkspacePrefs, setWorkspacePref } from '../gateway';
import { hydrateWorkspacePrefs, pauseWorkspacePrefSync } from './prefSync';

const cfg = { baseUrl: 'http://gw', adminToken: '', virtualKey: '' };

describe('workspace pref sync', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.mocked(setWorkspacePref).mockResolvedValue();
  });

  it('pulls DB values, migrates browser-only ones, then mirrors synced writes only', async () => {
    localStorage.setItem('eay_project_order_v1', JSON.stringify(['local']));
    localStorage.setItem('eay_prompt_templates_v1', JSON.stringify([{ id: 't' }]));
    vi.mocked(getWorkspacePrefs).mockResolvedValue({ eay_project_order_v1: ['db'] });

    const changed = await hydrateWorkspacePrefs(cfg);
    expect(changed).toEqual(['eay_project_order_v1']);
    expect(JSON.parse(localStorage.getItem('eay_project_order_v1')!)).toEqual(['db']);
    expect(setWorkspacePref).toHaveBeenCalledTimes(1);
    expect(setWorkspacePref).toHaveBeenCalledWith(cfg, 'eay_prompt_templates_v1', [{ id: 't' }]);

    vi.mocked(setWorkspacePref).mockClear();
    localStorage.setItem('eay_hidden_projects_v1', JSON.stringify(['p1']));
    localStorage.setItem('eay_workspace_appearance_v2', JSON.stringify({ x: 1 }));
    expect(setWorkspacePref).toHaveBeenCalledTimes(1);
    expect(setWorkspacePref).toHaveBeenCalledWith(cfg, 'eay_hidden_projects_v1', ['p1']);

    pauseWorkspacePrefSync();
    localStorage.setItem('eay_hidden_projects_v1', JSON.stringify([]));
    expect(setWorkspacePref).toHaveBeenCalledTimes(1);
  });
});
