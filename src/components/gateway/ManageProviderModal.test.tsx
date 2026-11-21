// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ManageProviderModal } from './ManageProviderModal';
import { mockGateway, renderWithGateway } from '../../test/render';

afterEach(cleanup);

const deepseek = { id: 'deepseek', alias: 'ds', name: 'DeepSeek' };

describe('ManageProviderModal', () => {
  it('loads custom models and adds one', async () => {
    let custom = ['my-tune'];
    const calls = mockGateway({
      'GET /gateway/providers/deepseek/models': () => ({ body: { custom_models: custom, models: custom } }),
      'POST /gateway/providers/deepseek/models': (body) => {
        custom = [...custom, (body as { model: string }).model];
        return { body: { models: custom } };
      },
    });
    renderWithGateway(<ManageProviderModal provider={deepseek} onClose={() => {}} onNotice={() => {}} />);

    expect(await screen.findByText('my-tune')).toBeTruthy();
    await userEvent.type(screen.getByPlaceholderText('e.g. my-finetune-v2'), 'second');
    await userEvent.click(screen.getByRole('button', { name: 'Add Model' }));

    expect(await screen.findByText('second')).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({ model: 'second' });
  });

  it('removes a custom model', async () => {
    let custom = ['old-one'];
    mockGateway({
      'GET /gateway/providers/deepseek/models': () => ({ body: { custom_models: custom, models: custom } }),
      'DELETE /gateway/providers/deepseek/models': (body) => {
        custom = custom.filter((m) => m !== (body as { model: string }).model);
        return { body: {} };
      },
    });
    renderWithGateway(<ManageProviderModal provider={deepseek} onClose={() => {}} onNotice={() => {}} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove model old-one' }));
    await waitFor(() => expect(screen.queryByText('old-one')).toBeNull());
  });

  it('adds an extra key and never echoes it back into the form', async () => {
    const calls = mockGateway({
      'GET /gateway/providers/deepseek/models': { body: { custom_models: [] } },
      'POST /gateway/providers/deepseek/keys': { body: { ok: true } },
    });
    const notices: string[] = [];
    renderWithGateway(
      <ManageProviderModal provider={deepseek} onClose={() => {}} onNotice={(m) => notices.push(m)} />
    );
    const keyInput = await screen.findByPlaceholderText('sk-...');
    await userEvent.type(keyInput, 'sk-extra');
    await userEvent.type(screen.getByPlaceholderText('Label (e.g. team-b)'), 'team-b');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() => expect(calls.some((c) => c.path.endsWith('/keys'))).toBe(true));
    expect(calls.find((c) => c.path.endsWith('/keys'))?.body).toMatchObject({ api_key: 'sk-extra', label: 'team-b' });
    await waitFor(() => expect((keyInput as HTMLInputElement).value).toBe(''));
  });

  it('closes from the close button', async () => {
    mockGateway({ 'GET /gateway/providers/deepseek/models': { body: {} } });
    let closed = false;
    renderWithGateway(<ManageProviderModal provider={deepseek} onClose={() => (closed = true)} onNotice={() => {}} />);
    const close = screen.getAllByRole('button').find((b) => b.querySelector('svg') && !b.textContent?.trim());
    await userEvent.click(close!);
    expect(closed).toBe(true);
  });
});
