// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FloatingQuestionPrompt } from './FloatingQuestionPrompt';
import { InteractiveQuestionCard } from './InteractiveQuestionCard';
import { createSession } from '../../lib/workspace/workspaceStore';
import { TEST_CONFIG } from '../../test/render';
import * as activityApi from '../../lib/gateway/activity';

vi.mock('../../lib/gateway/activity', async () => {
  const actual = await vi.importActual<typeof import('../../lib/gateway/activity')>(
    '../../lib/gateway/activity'
  );
  return {
    ...actual,
    listQuestions: vi.fn(),
    answerQuestion: vi.fn(),
  };
});

describe('FloatingQuestionPrompt session scoping', () => {
  beforeEach(() => {
    vi.mocked(activityApi.listQuestions).mockReset();
    vi.mocked(activityApi.answerQuestion).mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
  });

  it('does not hijack another session and instead shows a jump banner to the owner session', async () => {
    const ownerSession = createSession('vibe', null, {
      id: 'sess_owner',
      title: 'kita punya skill apaaja',
      messages: [
        {
          id: 'm1',
          role: 'assistant',
          content: '',
          runId: 'run_other',
          createdAt: 1,
        },
      ],
    });

    vi.mocked(activityApi.listQuestions).mockResolvedValue([
      {
        id: 'ask_other',
        run_id: 'run_other',
        agent: 'app-lead',
        questions: [
          {
            question: 'Sip, kita mau fokus bahas apa?',
            options: ['Bedah ide', 'Review arsitektur'],
          },
        ],
        created_at: Date.now(),
        expires_at: Date.now() + 60_000,
      },
    ]);

    const onSelectSession = vi.fn();
    const onActiveQuestionChange = vi.fn();

    render(
      <FloatingQuestionPrompt
        mode="inline"
        config={TEST_CONFIG}
        connected={true}
        liveEvents={[]}
        activeSessionRunIds={new Set(['run_current'])}
        allSessions={[ownerSession]}
        onSelectSession={onSelectSession}
        onActiveQuestionChange={onActiveQuestionChange}
      />
    );

    // Wait for quiet cross-session banner instead of full question card
    expect(await screen.findByText('kita punya skill apaaja')).toBeTruthy();
    expect(screen.queryByText('Sip, kita mau fokus bahas apa?')).toBeNull();
    expect(onActiveQuestionChange).toHaveBeenCalledWith(false);

    fireEvent.click(screen.getByRole('button', { name: /Open session/i }));
    expect(onSelectSession).toHaveBeenCalledWith('sess_owner');
  });

  it('docks cleanly for the active session, hides eay_ask_user jargon, and 1-click submits single-select options', async () => {
    vi.mocked(activityApi.listQuestions).mockResolvedValue([
      {
        id: 'ask_1',
        run_id: 'run_active',
        questions: [
          {
            question: 'Pilih fokus pembahasan?',
            options: ['Bedah ide', 'Review kodingan'],
          },
        ],
        created_at: Date.now(),
        expires_at: Date.now() + 60_000,
      },
    ]);

    const onActiveQuestionChange = vi.fn();

    render(
      <FloatingQuestionPrompt
        mode="inline"
        config={TEST_CONFIG}
        connected={true}
        liveEvents={[]}
        activeSessionRunIds={new Set(['run_active'])}
        onActiveQuestionChange={onActiveQuestionChange}
      />
    );

    expect(await screen.findByText('Pilih fokus pembahasan?')).toBeTruthy();
    expect(screen.queryByText('eay_ask_user')).toBeNull();
    expect(onActiveQuestionChange).toHaveBeenCalledWith(true);

    // Clicking option immediately submits without needing a second click on a submit button
    fireEvent.click(screen.getByRole('button', { name: /Review kodingan/i }));

    await waitFor(() => {
      expect(activityApi.answerQuestion).toHaveBeenCalledWith(TEST_CONFIG, 'ask_1', {
        'Pilih fokus pembahasan?': 'Review kodingan',
      });
    });
  });
});

describe('InteractiveQuestionCard stepper & keyboard shortcuts', () => {
  afterEach(() => {
    cleanup();
  });

  it('advances across multiple questions via stepper and submits combined answers', () => {
    const onSubmit = vi.fn();

    render(
      <InteractiveQuestionCard
        questions={[
          { question: 'Target platform?', options: ['Web', 'Mobile'] },
          { question: 'Gaya desain?', options: ['Minimal', 'Editorial'] },
        ]}
        enableKeyboardShortcuts
        onSubmit={onSubmit}
      />
    );

    // Step 1/2
    expect(screen.getByText('1/2')).toBeTruthy();
    expect(screen.getByText('Target platform?')).toBeTruthy();

    // Press "1" on keyboard to pick Web -> auto-advances to Q2
    fireEvent.keyDown(window, { key: '1' });
    expect(screen.getByText('2/2')).toBeTruthy();
    expect(screen.getByText('Gaya desain?')).toBeTruthy();

    // Click Editorial then Submit
    fireEvent.click(screen.getByRole('button', { name: /Editorial/i }));
    fireEvent.click(screen.getByRole('button', { name: /Submit Answers/i }));

    expect(onSubmit).toHaveBeenCalledWith(
      {
        'Target platform?': 'Web',
        'Gaya desain?': 'Editorial',
      },
      expect.stringContaining('Editorial')
    );
  });
});
