import React, { useMemo } from 'react';
import { Compass, X } from 'lucide-react';
import {
  buildEnrichedResearchPrompt,
  buildResearchClarifyPlan,
} from '../../../lib/workspace/modeGuidance';
import { InteractiveQuestionCard } from '../../ui/InteractiveQuestionCard';

interface ResearchClarifyCardProps {
  prompt: string;
  onConfirm: (enrichedPrompt: string) => void;
  onSkipAndSendRaw: () => void;
  onCancel: () => void;
}

/**
 * Context-aware Research scoping card shown before running broad Research queries.
 * Dynamically tailors clarifying questions based on the user's topic and language.
 */
export const ResearchClarifyCard: React.FC<ResearchClarifyCardProps> = ({
  prompt,
  onConfirm,
  onSkipAndSendRaw,
  onCancel,
}) => {
  const plan = useMemo(() => buildResearchClarifyPlan(prompt), [prompt]);

  return (
    <div data-testid="research-clarify-card" className="w-full space-y-2">
      <div className="flex items-center justify-between gap-2 px-1 text-[11.5px] text-[var(--text-muted)]">
        <div className="flex items-center gap-1.5 min-w-0">
          <Compass className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
          <span className="truncate">
            {plan.isIndonesian ? 'Topik riset:' : 'Research topic:'}{' '}
            <strong className="font-medium text-[var(--text-primary)]">{prompt}</strong>
          </span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancel research clarification"
          className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <InteractiveQuestionCard
        title={plan.title}
        subtitle={plan.subtitle}
        questions={plan.questions}
        submitLabel={plan.isIndonesian ? 'Mulai Riset' : 'Start Research'}
        enableKeyboardShortcuts
        onSubmit={(_answers, formatted) => {
          const enriched = buildEnrichedResearchPrompt(prompt, formatted, plan.intent);
          onConfirm(enriched);
        }}
        onSkip={onSkipAndSendRaw}
      />
    </div>
  );
};
