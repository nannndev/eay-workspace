import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { useGateway } from '../../../hooks/gateway/useGatewayConnection';
import { useSkills } from '../../../hooks/gateway/gatewayQueries';
import { estimateTokens } from './skillsHelpers';
import { SkillsPanel } from './SkillsPanel';

export const SkillsView: React.FC = () => {
  const { config, health, refresh } = useGateway();
  const { data: skills = [] } = useSkills();
  const [status, setStatus] = useState('');
  const isConnected = health.status === 'ok';

  const { enabledCount, enabledTokens } = useMemo(() => {
    let enabled = 0;
    let tokens = 0;
    for (const s of skills) {
      if (s.enabled) {
        enabled += 1;
        tokens += estimateTokens(s.prompt);
      }
    }
    return { enabledCount: enabled, enabledTokens: tokens };
  }, [skills]);

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-canvas)] p-5 md:p-6">
      <div className="w-full max-w-[1720px] mx-auto space-y-5">
        <div className="pb-4 border-b border-[var(--border-subtle)] flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] m-0">
              Skills
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-1 m-0">
              Manage installed skills, browse skills.sh, and author SKILL.md instructions loaded on-demand by agents.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-[var(--text-muted)] tabular-nums shrink-0">
            <span className="text-[var(--text-primary)] font-medium">
              {skills.length} installed
            </span>
            <span aria-hidden="true">·</span>
            <span className={enabledCount > 0 ? 'text-emerald-400' : ''}>
              {enabledCount} enabled
            </span>
            {enabledTokens > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>~{enabledTokens.toLocaleString()} active tok</span>
              </>
            )}
          </div>
        </div>

        {status && (
          <div className="px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] flex items-center justify-between gap-3">
            <span>{status}</span>
            <button
              type="button"
              onClick={() => setStatus('')}
              aria-label="Dismiss status"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <SkillsPanel
          config={config}
          isConnected={isConnected}
          skills={skills}
          onRefresh={refresh}
          onStatus={setStatus}
        />
      </div>
    </div>
  );
};
