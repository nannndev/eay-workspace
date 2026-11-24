import React, { useState } from 'react';
import { X } from 'lucide-react';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import { useSkills } from '../../hooks/gateway/gatewayQueries';
import { SkillsPanel } from './SkillsPanel';

export const SkillsView: React.FC = () => {
  const { config, health, refresh } = useGateway();
  const { data: skills = [] } = useSkills();
  const [status, setStatus] = useState('');
  const isConnected = health.status === 'ok';

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-canvas)] p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="pb-4 border-b border-[var(--border-subtle)]">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] m-0">
            Skills
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1 m-0">
            Manage installed skills, browse the marketplace, and edit SKILL.md instructions loaded on-demand by agents.
          </p>
        </div>

        {status && (
          <div className="px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] flex items-center justify-between gap-3">
            <span>{status}</span>
            <button
              type="button"
              onClick={() => setStatus('')}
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
