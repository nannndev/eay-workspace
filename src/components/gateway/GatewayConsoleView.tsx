import React, { useState } from 'react';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import { useProjects, useVirtualKeys } from '../../hooks/gateway/gatewayQueries';
import { useNavigate, useParams } from 'react-router';
import { ConnectionPanel } from './ConnectionPanel';
import { ProvidersPanel } from './providers/ProvidersPanel';
import { X } from 'lucide-react';
import { emitToast } from '../ui/ToastProvider';
import { GatewayProject } from '../../types/gateway';
import { VirtualKeysPanel } from './VirtualKeysPanel';
import { ProjectsPanel } from './ProjectsPanel';
import { UsagePanel } from './usage/UsagePanel';
import { WorkspaceSettingsPanel } from './WorkspaceSettingsPanel';
import { AssistantSettingsPanel } from './AssistantSettingsPanel';
import { TelegramPanel } from './TelegramPanel';
import { TelegramAccountPanel } from './telegramAccount/TelegramAccountPanel';
import { gatewayHasCapability } from '../../lib/gateway';

const GATEWAY_TABS = ['connection', 'providers', 'keys', 'usage', 'projects', 'assistant', 'telegram', 'telegram-chats', 'settings'] as const;
type GatewayTab = (typeof GATEWAY_TABS)[number];

interface GatewayConsoleViewProps {
  onOpenProjectModal: (project: GatewayProject | null) => void;
}

export const GatewayConsoleView: React.FC<GatewayConsoleViewProps> = ({
  onOpenProjectModal,
}) => {
  const { config, health, refresh: onRefreshAll } = useGateway();
  const { data: projects = [] } = useProjects();
  const { data: virtualKeys = [] } = useVirtualKeys();
  // Tab lives in the URL (/gateway/:tab) so it survives refresh and the back button.
  const params = useParams();
  const navigate = useNavigate();
  const tab: GatewayTab = GATEWAY_TABS.includes(params.tab as GatewayTab)
    ? (params.tab as GatewayTab)
    : 'connection';
  const setTab = (next: GatewayTab) => navigate(`/gateway/${next}`);
  const [notice, setNoticeRaw] = useState('');
  const setNotice = (msg: string) => {
    setNoticeRaw(msg);
    if (msg) emitToast(msg, /fail|error|offline/i.test(msg) ? 'error' : 'success');
  };


  const isConnected = health.status === 'ok';

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-canvas)] p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header & Sub-tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] m-0">
              Gateway & Routing Control
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-1 m-0">
              Direct interface to your eay-gateway daemon ({config.baseUrl}).
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-x-auto">
            {(
              [
                { id: 'connection', label: 'Connection & Routing' },
                { id: 'providers', label: 'Providers & Accounts' },
                { id: 'keys', label: `Virtual Keys (${virtualKeys.length})` },
                { id: 'usage', label: 'Usage' },
                { id: 'projects', label: `Projects (${projects.length})` },
                { id: 'assistant', label: 'Assistant' },
                { id: 'telegram', label: 'Telegram Bot' },
                { id: 'telegram-chats', label: 'Telegram Chats' },
                { id: 'settings', label: 'Workspace Controls' },
              ] as const
            )
              .filter((t) => t.id !== 'telegram' || gatewayHasCapability(health, 'telegram') === true)
              .filter((t) => t.id !== 'telegram-chats' || gatewayHasCapability(health, 'telegram_account') === true)
              .map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap shrink-0 ${tab === t.id
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {notice && (
          <div className="px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] flex items-center justify-between gap-3">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice('')}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* CONNECTION & ROUTING */}
        {tab === 'connection' && <ConnectionPanel onNotice={setNotice} />}

        {tab === 'providers' && <ProvidersPanel onNotice={setNotice} />}

        {/* VIRTUAL KEYS */}
        {tab === 'keys' && (
          <VirtualKeysPanel
            config={config}
            isConnected={isConnected}
            keys={virtualKeys}
            projects={projects}
            onRefresh={onRefreshAll}
            onNotice={setNotice}
          />
        )}

        {tab === 'usage' && <UsagePanel onNotice={setNotice} />}

        {tab === 'projects' && (
          <ProjectsPanel
            config={config}
            isConnected={isConnected}
            projects={projects}
            onRefresh={onRefreshAll}
            onOpenProjectModal={onOpenProjectModal}
            onNotice={setNotice}
          />
        )}

        {tab === 'assistant' && <AssistantSettingsPanel onNotice={setNotice} />}

        {tab === 'telegram' && <TelegramPanel onNotice={setNotice} />}

        {tab === 'telegram-chats' && <TelegramAccountPanel onNotice={setNotice} />}

        {/* WORKSPACE CONTROLS & AI UTILITY MODELS */}
        {tab === 'settings' && <WorkspaceSettingsPanel onNotice={setNotice} />}
      </div>

    </div>
  );
};
