// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { CortexControlPanel } from './CortexControlPanel';
import { mockGateway, renderWithGateway } from '../../../test/render';

const toast = vi.fn();
vi.mock('../../ui/ToastProvider', () => ({ useToast: () => ({ toast }) }));

const P = '/gateway/projects/prj_1/cortex';

const status = (over: Record<string, unknown> = {}) => ({
  enabled: true,
  settings: {
    enabled: true,
    core_budget_tokens: 3000,
    summaries_enabled: false,
    summaries_daily_token_cap: 200000,
    summaries_model: 'auto',
  },
  map: { files: 42, symbols: 310, built_at: 1 },
  knowledge: 1,
  stale_knowledge: 1,
  proposals: 1,
  core_tokens: 1200,
  summaries: {
    files: 40,
    pending: 40,
    summarized: 0,
    estimated_input_tokens: 9000,
    estimated_output_tokens: 4800,
    daily_cap: 200000,
    used_today: 0,
  },
  ...over,
});

const knowledge = [
  {
    id: 'money',
    kind: 'convention',
    title: 'Amounts are integer cents',
    body: 'Never use floats for money.',
    sources: ['src/billing.rs'],
    pinned: true,
    approved_at: 1,
    stale: true,
  },
];

const proposals = [
  {
    id: 'p-1',
    kind: 'pitfall',
    title: 'Retry declined cards',
    body: 'Retry at most once.',
    sources: [],
    proposed_at: 2,
    origin_session: 'ws_9',
  },
];

function routes(over: Record<string, unknown> = {}) {
  return {
    [`GET ${P}`]: { body: status() },
    [`GET ${P}/core`]: { body: { enabled: true, budget_tokens: 3000, tokens: 1200, core: '## Knowledge\n- [convention] Amounts…' } },
    [`GET ${P}/knowledge`]: { body: { entries: knowledge } },
    [`GET ${P}/proposals`]: { body: { proposals } },
    [`POST ${P}/proposals/p-1/approve`]: { body: { ...proposals[0], id: 'retry-declined-cards', approved_at: 3 } },
    [`POST ${P}/proposals/p-1/reject`]: { body: { rejected: 'p-1' } },
    [`PATCH ${P}/settings`]: (body: unknown) => ({ body: { ...status().settings, ...(body as object) } }),
    [`POST ${P}/knowledge`]: (body: unknown) => ({ body: { id: 'new', approved_at: 4, stale: false, sources: [], ...(body as object) } }),
    [`PUT ${P}/knowledge/money`]: (body: unknown) => ({ body: { ...knowledge[0], ...(body as object) } }),
    [`DELETE ${P}/knowledge/money`]: { body: { deleted: 'money' } },
    [`POST ${P}/rebuild`]: { body: { status: 'ok', migrated_knowledge: 2, cortex: status() } },
    ...over,
  } as Parameters<typeof mockGateway>[0];
}

afterEach(() => {
  cleanup();
  toast.mockReset();
});

describe('CortexControlPanel', () => {
  it('asks for a folder when the project has none and calls nothing', () => {
    const calls = mockGateway({});
    renderWithGateway(<CortexControlPanel projectId="prj_1" hasRoot={false} />);
    expect(screen.getByText(/needs a project folder/i)).toBeTruthy();
    expect(calls).toHaveLength(0);
  });

  it('shows status, Core budget, stale knowledge and the inbox badge', async () => {
    mockGateway(routes());
    renderWithGateway(<CortexControlPanel projectId="prj_1" hasRoot />);
    expect(await screen.findByText(/42 files · 310 symbols/)).toBeTruthy();
    expect(screen.getByText('1 stale', { exact: false })).toBeTruthy();
    expect(screen.getByText(/1,200 \/ 3,000 tok/)).toBeTruthy();
    expect(await screen.findByLabelText('1 proposals pending')).toBeTruthy();
    expect(await screen.findByText('Amounts are integer cents')).toBeTruthy();
    expect(screen.getByText('stale')).toBeTruthy();

    fireEvent.click(screen.getByText(/1,200 \/ 3,000 tok/));
    expect(await screen.findByText(/## Knowledge/)).toBeTruthy();
  });

  it('approves, edits-then-approves, and rejects proposals', async () => {
    const calls = mockGateway(routes());
    renderWithGateway(<CortexControlPanel projectId="prj_1" hasRoot />);

    fireEvent.click(await screen.findByLabelText('Approve Retry declined cards'));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === `${P}/proposals/p-1/approve`)).toBe(true));
    expect(calls.find((c) => c.path.endsWith('/approve'))!.body).toBeUndefined();

    fireEvent.click(screen.getByLabelText('Edit then approve Retry declined cards'));
    const editor = screen.getByRole('form', { name: 'Knowledge editor' });
    fireEvent.change(within(editor).getByLabelText('Knowledge body'), { target: { value: 'Never retry automatically.' } });
    fireEvent.click(within(editor).getByRole('button', { name: 'Approve' }));
    await waitFor(() =>
      expect(calls.filter((c) => c.path.endsWith('/approve')).at(-1)!.body).toMatchObject({
        kind: 'pitfall',
        title: 'Retry declined cards',
        body: 'Never retry automatically.',
      })
    );

    fireEvent.click(screen.getByLabelText('Reject Retry declined cards'));
    await waitFor(() => expect(calls.some((c) => c.path === `${P}/proposals/p-1/reject`)).toBe(true));
  });

  it('toggles Cortex for the project and rebuilds', async () => {
    const calls = mockGateway(routes());
    renderWithGateway(<CortexControlPanel projectId="prj_1" hasRoot />);
    const sw = await screen.findByRole('switch', { name: 'Project Cortex enabled' });
    await waitFor(() => expect((sw as HTMLInputElement).disabled).toBe(false));
    fireEvent.click(sw);
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')!.body).toEqual({ enabled: false }));

    fireEvent.click(screen.getByRole('button', { name: /Rebuild/ }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Imported 2 notes from .eay/memory.md.', 'info'));
  });

  it('creates, edits and deletes knowledge', async () => {
    const calls = mockGateway(routes());
    renderWithGateway(<CortexControlPanel projectId="prj_1" hasRoot />);

    fireEvent.click(await screen.findByRole('button', { name: /Knowledge$/ }));
    let editor = screen.getByRole('form', { name: 'Knowledge editor' });
    fireEvent.click(within(editor).getByRole('radio', { name: 'decision' }));
    fireEvent.change(within(editor).getByLabelText('Knowledge title'), { target: { value: 'SQLite first' } });
    fireEvent.change(within(editor).getByLabelText('Knowledge body'), { target: { value: 'No extra services.' } });
    fireEvent.change(within(editor).getByLabelText('Source files'), { target: { value: 'Cargo.toml, docs/adr/0004.md' } });
    fireEvent.click(within(editor).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'POST' && c.path === `${P}/knowledge`)!.body).toEqual({
        kind: 'decision',
        title: 'SQLite first',
        body: 'No extra services.',
        sources: ['Cargo.toml', 'docs/adr/0004.md'],
        pinned: undefined,
      })
    );

    fireEvent.click(await screen.findByLabelText('Edit Amounts are integer cents'));
    editor = screen.getByRole('form', { name: 'Knowledge editor' });
    expect((within(editor).getByLabelText('Knowledge title') as HTMLInputElement).value).toBe('Amounts are integer cents');
    fireEvent.change(within(editor).getByLabelText('Knowledge body'), { target: { value: 'Use i64 cents.' } });
    fireEvent.click(within(editor).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')!.body).toMatchObject({ body: 'Use i64 cents.', pinned: true }));

    fireEvent.click(screen.getByLabelText('Delete Amounts are integer cents'));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE' && c.path === `${P}/knowledge/money`)).toBe(true));
  });

  it('shows the summaries cost estimate before opting in', async () => {
    const calls = mockGateway(routes());
    renderWithGateway(<CortexControlPanel projectId="prj_1" hasRoot />);
    fireEvent.click(await screen.findByRole('button', { name: 'See cost estimate' }));
    expect(screen.getByText(/Summarize 40 files/)).toBeTruthy();
    expect(screen.getByText('13,800')).toBeTruthy();
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Enable' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')!.body).toEqual({ summaries_enabled: true }));
  });

  it('refreshes when the gateway reports a new proposal', async () => {
    const calls = mockGateway(routes());
    const view = renderWithGateway(<CortexControlPanel projectId="prj_1" hasRoot />);
    await screen.findByLabelText('1 proposals pending');
    const before = calls.filter((c) => c.path === `${P}/proposals`).length;
    view.unmount();
    renderWithGateway(<CortexControlPanel projectId="prj_1" hasRoot />, {
      connection: { liveEvents: [{ id: 'e1', ts: 1, phase: 'cortex_knowledge_created' } as never] },
    });
    await waitFor(() => expect(calls.filter((c) => c.path === `${P}/proposals`).length).toBeGreaterThan(before));
  });

  it('auto-scans architecture, batch-approves proposals, verifies stale knowledge, and searches Cortex', async () => {
    const calls = mockGateway(
      routes({
        [`POST ${P}/bootstrap`]: { body: { proposed: 3, mode: 'heuristic', proposals: [] } },
        [`POST ${P}/proposals/approve-all`]: { body: { approved: 1, entries: [] } },
        [`POST ${P}/knowledge/money/verify`]: { body: { ...knowledge[0], stale: false } },
        [`GET ${P}/search`]: {
          body: {
            hits: [
              {
                kind: 'symbol',
                path: 'src/billing.rs',
                symbol: 'charge_cents',
                line: 12,
                excerpt: 'fn charge_cents',
                stale: false,
              },
            ],
          },
        },
        [`GET ${P}/get`]: {
          body: {
            detail: { kind: 'file', path: 'src/billing.rs', symbols: [{ name: 'charge_cents', line: 12 }] },
          },
        },
      })
    );
    renderWithGateway(<CortexControlPanel projectId="prj_1" hasRoot />);

    fireEvent.click(await screen.findByRole('button', { name: /Auto-Scan/i }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === `${P}/bootstrap`)).toBe(true));

    fireEvent.click(await screen.findByLabelText('Approve all proposals'));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === `${P}/proposals/approve-all`)).toBe(true));

    fireEvent.click(await screen.findByLabelText('Verify Amounts are integer cents'));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === `${P}/knowledge/money/verify`)).toBe(true));

    fireEvent.click(screen.getByRole('button', { name: /Search & Tune/i }));
    fireEvent.click(screen.getByRole('button', { name: '4,000 tok' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH' && (c.body as { core_budget_tokens?: number })?.core_budget_tokens === 4000)).toBe(true));

    fireEvent.change(screen.getByLabelText('Search Cortex symbols, files, or knowledge'), {
      target: { value: 'billing.rs' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Query/i }));
    expect((await screen.findAllByText(/charge_cents/)).length).toBeGreaterThanOrEqual(1);
  });
});
