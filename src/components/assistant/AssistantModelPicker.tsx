import React, { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import { gwKey, useAssistantSettings, useCombos, useModels } from '../../hooks/gateway/gatewayQueries';
import { updateAssistantSettings } from '../../lib/gateway';
import { buildModelOptions, ComposerModelPicker } from '../workspace/composer/ComposerModelPicker';

interface AssistantModelPickerProps {
  /** `compact` is the chat composer's pill; `field` is the full-width settings control. */
  variant?: 'compact' | 'field';
  direction?: 'up' | 'down';
  onNotice?: (msg: string) => void;
}

/** The chat composer's model picker, bound to the assistant's saved model (`/gateway/assistant`). */
export const AssistantModelPicker: React.FC<AssistantModelPickerProps> = ({ variant = 'compact', direction = 'up', onNotice }) => {
  const { config } = useGateway();
  const queryClient = useQueryClient();
  const { data: settings } = useAssistantSettings();
  const { data: models = [] } = useModels();
  const { data: combos = {} } = useCombos();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const current = settings?.model || 'auto';

  // No agents: the assistant always runs as its own agent, only its model is chosen here.
  const options = useMemo(() => {
    const base = buildModelOptions(models, combos, [], search);
    return !search.trim() && !base.some((o) => o.id === current) ? [{ id: current, group: 'Saved', label: current }, ...base] : base;
  }, [models, combos, search, current]);

  if (!settings) return null;
  const close = () => {
    setOpen(false);
    setSearch('');
  };
  return (
    <ComposerModelPicker
      ariaLabel="Assistant model"
      fullWidth={variant === 'field'}
      direction={direction}
      currentModel={current}
      isOpen={open}
      modelSearch={search}
      modelOptions={options}
      onToggle={() => setOpen((v) => !v)}
      onClose={close}
      onSearchChange={setSearch}
      onSelectModel={async (id) => {
        close();
        if (!id || id === current) return;
        try {
          queryClient.setQueryData(gwKey(config, 'assistant'), await updateAssistantSettings(config, { model: id }));
          onNotice?.(`Assistant model set to ${id}`);
        } catch (e) {
          onNotice?.(`Failed to save assistant model: ${e instanceof Error ? e.message : String(e)}`);
        }
      }}
    />
  );
};
