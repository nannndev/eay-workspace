import React, { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Cpu, ShieldAlert, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import { gwKey, useAssistantSettings, useCombos, useModels } from '../../hooks/gateway/gatewayQueries';
import {
  AssistantApproval,
  AssistantMode,
  AssistantSettings,
  updateAssistantSettings,
} from '../../lib/gateway';
import { CustomSelect, SelectOption } from '../ui/CustomSelect';
import { COPILOT_NAME, EyaCharacter } from '../assistant/EyaCharacter';

const MODES: { value: AssistantMode; label: string; sublabel: string }[] = [
  { value: 'read_only', label: 'Read only', sublabel: 'Looks at everything; may only switch theme and pages' },
  { value: 'standard', label: 'Standard', sublabel: 'Also changes prefs, themes, toggles and combos. No create or delete' },
  { value: 'god', label: 'God mode', sublabel: 'Full access, including creating and deleting projects, sessions, combos and MCP servers' },
];

const APPROVALS: { value: AssistantApproval; label: string; sublabel: string }[] = [
  { value: 'manual_for_writes', label: 'Ask before changes', sublabel: 'Reading and UI actions run at once' },
  { value: 'manual', label: 'Ask every time', sublabel: 'Every tool call waits for you' },
  { value: 'auto', label: 'Never ask', sublabel: 'Runs everything its mode allows' },
];

interface AssistantSettingsPanelProps {
  onNotice?: (msg: string) => void;
}

/** Model, access mode and approval for the built-in Workspace Assistant (`eay-assistant`). */
export const AssistantSettingsPanel: React.FC<AssistantSettingsPanelProps> = ({ onNotice }) => {
  const { config } = useGateway();
  const queryClient = useQueryClient();
  const { data: settings } = useAssistantSettings();
  const { data: models = [] } = useModels();
  const { data: combos = {} } = useCombos();
  const [confirmGod, setConfirmGod] = useState(false);
  const [saving, setSaving] = useState(false);

  const modelOptions: SelectOption[] = useMemo(
    () => [
      { value: 'auto', label: 'auto (Gateway Default)', sublabel: 'Follows your routing preset', icon: <Sparkles className="w-3.5 h-3.5 text-[var(--accent-secondary)]" /> },
      ...Object.keys(combos).map((c) => ({
        value: `auto/${c}`,
        label: `auto/${c}`,
        sublabel: 'Saved Model Combo',
        icon: <SlidersHorizontal className="w-3.5 h-3.5 text-[#38bdf8]" />,
      })),
      ...models
        .filter((m) => m.enabled !== false)
        .map((m) => ({ value: m.id, label: m.id, sublabel: m.owned_by || 'Provider model', icon: <Cpu className="w-3.5 h-3.5 text-[var(--text-muted)]" /> })),
    ],
    [models, combos]
  );

  const save = async (patch: Partial<Pick<AssistantSettings, 'mode' | 'approval' | 'model'>>, msg: string) => {
    setSaving(true);
    try {
      const next = await updateAssistantSettings(config, patch);
      queryClient.setQueryData(gwKey(config, 'assistant'), next);
      onNotice?.(msg);
    } catch (e) {
      onNotice?.(`Failed to save assistant settings: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSaving(false);
    }
  };

  if (!settings) {
    return <p className="text-xs text-[var(--text-muted)]">Connect to the gateway to configure the assistant.</p>;
  }

  const card = 'space-y-2 p-3.5 rounded-[10px] bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)]';
  return (
    <section className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
      <div className="flex items-center gap-3 pb-3 border-b border-[var(--border-subtle)]">
        <EyaCharacter
          size="sm"
          mood={settings.mode === 'god' ? 'approval' : 'idle'}
          interactive
        />
        <div>
          <h3 className="text-[13.5px] font-semibold text-[var(--text-primary)] m-0">
            {COPILOT_NAME} · Workspace Copilot
          </h3>
          <p className="text-[11.5px] text-[var(--text-muted)] m-0">
            What {COPILOT_NAME} may do. The gateway enforces this on every run; {COPILOT_NAME} can never change it itself.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className={card}>
          <span className="text-[12.5px] font-semibold text-[var(--text-primary)] block">Model</span>
          <CustomSelect
            value={settings.model}
            onChange={(v) => void save({ model: v }, `Assistant model set to ${v}`)}
            options={modelOptions}
            mono
            ariaLabel="Assistant model"
          />
        </div>
        <div className={card}>
          <span className="text-[12.5px] font-semibold text-[var(--text-primary)] block">Access mode</span>
          <CustomSelect
            value={settings.mode}
            onChange={(v) => {
              if (v === 'god') return setConfirmGod(true);
              setConfirmGod(false);
              void save({ mode: v as AssistantMode }, `Assistant access set to ${v}`);
            }}
            options={MODES}
            ariaLabel="Assistant access mode"
          />
        </div>
        <div className={card}>
          <span className="text-[12.5px] font-semibold text-[var(--text-primary)] block">Approval</span>
          <CustomSelect
            value={settings.approval}
            onChange={(v) => void save({ approval: v as AssistantApproval }, `Assistant approval set to ${v}`)}
            options={APPROVALS}
            ariaLabel="Assistant approval"
          />
        </div>
      </div>

      {confirmGod && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-[10px] border border-[var(--status-err)] bg-[var(--bg-elevated)]">
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 mt-0.5 text-[var(--status-err)] shrink-0" />
            <p className="text-[11.5px] text-[var(--text-secondary)] m-0">
              God mode lets the assistant delete projects, sessions, combos and MCP servers, and add MCP servers that run programs on this machine.
            </p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setConfirmGod(false)} className="px-3 py-1.5 rounded-[var(--radius-sm)] text-xs border border-[var(--border-subtle)] text-[var(--text-secondary)]">
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setConfirmGod(false);
                void save({ mode: 'god' }, 'Assistant access set to god');
              }}
              className="px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-medium bg-[var(--status-err)] text-white"
            >
              Enable god mode
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
