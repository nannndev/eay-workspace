import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Layers, Search, Sparkles } from 'lucide-react';
import { GatewayModel, GatewayProvider } from '../../types/gateway';
import { ProviderIcon } from '../gateway/ProviderIcon';

interface GatewayModelComboboxProps {
  value: string;
  onChange: (value: string) => void;
  models: GatewayModel[];
  combos: Record<string, string[]>;
  providers: GatewayProvider[];
  isConnected: boolean;
}

interface ModelOption {
  id: string;
  group: string;
  detail?: string;
  connected?: boolean;
}

export const GatewayModelCombobox: React.FC<GatewayModelComboboxProps> = ({
  value,
  onChange,
  models,
  combos,
  providers,
  isConnected,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const connectedProviderIds = useMemo(
    () => new Set(providers.filter((p) => p.connected && p.enabled).map((p) => p.id)),
    [providers]
  );

  const connectedProviders = useMemo(
    () => providers.filter((p) => p.connected && p.enabled && p.id !== 'custom'),
    [providers]
  );

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: ModelOption[] = [
      {
        id: 'auto',
        group: 'Auto Routing',
        detail: 'Smart failover across connected providers',
        connected: connectedProviders.length > 0,
      },
      ...Object.entries(combos).map(([name, targets]) => ({
        id: `auto/${name}`,
        group: 'Gateway Combos',
        detail: targets.join(' → '),
        connected: true,
      })),
      ...connectedProviders
        .filter((p) => p.alias)
        .map((p) => ({
          id: `${p.alias}/auto`,
          group: 'Connected Providers',
          detail: `${p.name || p.id} auto`,
          connected: true,
        })),
    ];

    const seen = new Set(list.map((o) => o.id));
    const connectedModels: ModelOption[] = [];
    const catalogModels: ModelOption[] = [];

    for (const m of models) {
      if (m.enabled === false || seen.has(m.id) || m.id === 'auto' || m.id.startsWith('auto/')) {
        continue;
      }
      seen.add(m.id);
      const isConn = connectedProviderIds.has(m.owned_by);
      const item: ModelOption = {
        id: m.id,
        group: isConn ? `Connected · ${m.owned_by}` : m.owned_by || 'Catalog',
        connected: isConn,
      };
      if (isConn) connectedModels.push(item);
      else catalogModels.push(item);
    }

    const all = [...list, ...connectedModels, ...catalogModels];
    if (!q) return all;
    return all.filter(
      (o) =>
        o.id.toLowerCase().includes(q) ||
        o.group.toLowerCase().includes(q) ||
        (o.detail && o.detail.toLowerCase().includes(q))
    );
  }, [models, combos, connectedProviders, connectedProviderIds, query]);

  // Group filtered options while preserving order
  const grouped = useMemo(() => {
    const map = new Map<string, ModelOption[]>();
    for (const opt of options.slice(0, 120)) {
      const arr = map.get(opt.group) || [];
      arr.push(opt);
      map.set(opt.group, arr);
    }
    return Array.from(map.entries());
  }, [options]);

  // Live gateway routing hint for current value
  const hint = useMemo(() => {
    const trimmed = value.trim();
    if (!isConnected || !trimmed) return null;
    if (trimmed === 'auto') {
      return connectedProviders.length > 0
        ? {
            tone: 'ok' as const,
            text: `Routes across ${connectedProviders.length} connected provider${connectedProviders.length > 1 ? 's' : ''}`,
          }
        : {
            tone: 'warn' as const,
            text: 'No providers connected yet — connect one in Gateway & Routing',
          };
    }
    if (trimmed.startsWith('auto/')) {
      const comboName = trimmed.slice(5);
      const targets = combos[comboName];
      if (targets && targets.length > 0) {
        return { tone: 'ok' as const, text: `Combo: ${targets.join(' → ')}` };
      }
      return {
        tone: 'warn' as const,
        text: `Combo "${comboName}" not found in gateway — falls back to auto`,
      };
    }
    const matched = models.find((m) => m.id === trimmed);
    if (matched) {
      const isConn = connectedProviderIds.has(matched.owned_by);
      return isConn
        ? { tone: 'ok' as const, text: `Ready via ${matched.owned_by}` }
        : { tone: 'muted' as const, text: `Catalog model (${matched.owned_by} not connected)` };
    }
    return null;
  }, [value, isConnected, connectedProviders.length, combos, models, connectedProviderIds]);

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <span className="absolute left-2.5 pointer-events-none flex items-center">
          <ProviderIcon value={value} size={13} />
        </span>
        <input
          type="text"
          value={value}
          onFocus={() => {
            setQuery('');
            setOpen(true);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="auto, auto/coding, or provider/model"
          title={value}
          className="w-full pl-8 pr-8 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
        />
        <button
          type="button"
          onClick={() => {
            setQuery('');
            setOpen((v) => !v);
          }}
          aria-label="Browse gateway models"
          className="absolute right-1.5 p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {hint && (
        <div
          className={`mt-1 flex items-center gap-1 text-[10px] font-mono leading-tight ${
            hint.tone === 'ok'
              ? 'text-emerald-400/90'
              : hint.tone === 'warn'
              ? 'text-amber-400/90'
              : 'text-[var(--text-muted)]'
          }`}
        >
          {hint.tone === 'warn' ? (
            <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
          ) : hint.tone === 'ok' ? (
            <Sparkles className="w-2.5 h-2.5 shrink-0" />
          ) : (
            <Layers className="w-2.5 h-2.5 shrink-0" />
          )}
          <span className="truncate">{hint.text}</span>
        </div>
      )}

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 z-40 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden">
          <div className="p-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter gateway models or combos..."
              className="w-full bg-transparent text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
            />
          </div>

          <div className="max-h-60 overflow-y-auto py-1">
            {grouped.length === 0 ? (
              <div className="px-3 py-3 text-[11px] font-mono text-[var(--text-muted)] text-center">
                No matching gateway models. Press Enter to use custom ID.
              </div>
            ) : (
              grouped.map(([group, items]) => (
                <div key={group} className="py-1">
                  <div className="px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] flex items-center justify-between">
                    <span>{group}</span>
                    <span>{items.length}</span>
                  </div>
                  {items.map((opt) => {
                    const selected = value.trim() === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.id}
                        onClick={() => {
                          onChange(opt.id);
                          setOpen(false);
                        }}
                        className={`w-full px-3 py-1.5 text-left flex items-start justify-between gap-2 text-xs font-mono transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <div className="min-w-0 flex items-start gap-2">
                          <ProviderIcon value={opt.id} size={13} />
                          <span
                            className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${
                              opt.connected ? 'bg-emerald-400' : 'bg-[var(--border-strong)]'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="break-all text-[var(--text-primary)]">{opt.id}</div>
                            {opt.detail && (
                              <div className="text-[10px] text-[var(--text-muted)] break-all">
                                {opt.detail}
                              </div>
                            )}
                          </div>
                        </div>
                        {selected && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 mt-0.5" />}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
