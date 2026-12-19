import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  FolderSearch,
  HardDriveDownload,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { GatewayConfig } from '../../../types/gateway';
import {
  LocalDiscoveredSkill,
  LocalSkillsScanResponse,
  importLocalSkills,
  scanLocalSkills,
} from '../../../lib/gateway';

interface LocalSkillsImportModalProps {
  open: boolean;
  config: GatewayConfig;
  onClose: () => void;
  onImported: (summaryMsg: string) => Promise<void>;
}

export const LocalSkillsImportModal: React.FC<LocalSkillsImportModalProps> = ({
  open,
  config,
  onClose,
  onImported,
}) => {
  const [scanData, setScanData] = useState<LocalSkillsScanResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [customDir, setCustomDir] = useState('');
  const [search, setSearch] = useState('');
  const [selectedNames, setSelectedNames] = useState<Set<string>>(new Set());

  const runScan = useCallback(
    async (dirOverride?: string) => {
      setLoading(true);
      setError('');
      try {
        const res = await scanLocalSkills(config, dirOverride ?? customDir);
        setScanData(res);
        // Auto-select only brand-new skills so duplicates are never imported by default
        setSelectedNames(
          new Set(res.skills.filter((s) => s.status === 'new').map((s) => s.name))
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to scan local skills');
      } finally {
        setLoading(false);
      }
    },
    [config, customDir]
  );

  useEffect(() => {
    if (open) {
      void runScan();
    }
  }, [open, runScan]);

  const filteredSkills = useMemo(() => {
    if (!scanData) return [];
    const q = search.trim().toLowerCase();
    if (!q) return scanData.skills;
    return scanData.skills.filter(
      (sk) =>
        sk.name.toLowerCase().includes(q) ||
        sk.description.toLowerCase().includes(q) ||
        sk.sources.some((src) => src.toLowerCase().includes(q))
    );
  }, [scanData, search]);

  const toggleSelect = (sk: LocalDiscoveredSkill) => {
    if (sk.status === 'installed') return;
    setSelectedNames((prev) => {
      const next = new Set(prev);
      if (next.has(sk.name)) next.delete(sk.name);
      else next.add(sk.name);
      return next;
    });
  };

  const selectedHasUpdated = useMemo(() => {
    if (!scanData) return false;
    return scanData.skills.some((s) => s.status === 'updated' && selectedNames.has(s.name));
  }, [scanData, selectedNames]);

  const handleImport = async () => {
    if (selectedNames.size === 0 || importing) return;
    setImporting(true);
    setError('');
    try {
      const res = await importLocalSkills(config, {
        names: Array.from(selectedNames),
        overwrite: selectedHasUpdated,
        dir: customDir.trim() || undefined,
      });
      const parts: string[] = [];
      if (res.imported.length > 0) parts.push(`${res.imported.length} imported`);
      if (res.updated.length > 0) parts.push(`${res.updated.length} updated`);
      if (res.skipped.length > 0) parts.push(`${res.skipped.length} skipped`);
      await onImported(
        parts.length > 0 ? `Local skills synced (${parts.join(', ')})` : 'No new skills imported'
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import local skills');
    } finally {
      setImporting(false);
    }
  };

  if (!open) return null;

  const activeDirs = scanData?.scanned_dirs.filter((d) => d.exists) || [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[84vh] flex flex-col rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 min-w-0">
            <HardDriveDownload className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold m-0 truncate">Import Skills from Device</h3>
              <p className="text-[11px] text-[var(--text-muted)] m-0">
                Scans local agent directories and deduplicates against installed skills.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scan controls & detected folders */}
        <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter discovered skills..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="relative w-56">
              <FolderSearch className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={customDir}
                onChange={(e) => setCustomDir(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void runScan(customDir);
                }}
                placeholder="Extra folder (optional)..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
              />
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => void runScan(customDir)}
              title="Rescan device folders"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50 cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Rescan</span>
            </button>
          </div>

          {scanData && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono">
              <div className="flex flex-wrap items-center gap-1 text-[var(--text-muted)]">
                <span>Folders:</span>
                {activeDirs.length === 0 ? (
                  <span>none found</span>
                ) : (
                  activeDirs.map((d) => (
                    <span
                      key={d.path}
                      title={d.path}
                      className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                    >
                      {d.label}
                    </span>
                  ))
                )}
              </div>
              <div className="flex items-center gap-2 tabular-nums">
                <span className="text-emerald-400">{scanData.summary.new} new</span>
                {scanData.summary.updated > 0 && (
                  <span className="text-amber-400">{scanData.summary.updated} updated</span>
                )}
                <span className="text-[var(--text-muted)]">
                  {scanData.summary.installed} installed
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Discovered Skills List */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1.5">
          {error && (
            <div className="p-2.5 rounded-[var(--radius-sm)] border border-red-500/40 bg-red-500/10 text-xs text-red-300">
              {error}
            </div>
          )}

          {loading && !scanData ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Scanning local skill directories...</span>
            </div>
          ) : filteredSkills.length === 0 ? (
            <div className="py-10 text-center space-y-1">
              <p className="text-xs font-medium text-[var(--text-secondary)] m-0">
                No local skills found
              </p>
              <p className="text-[11px] text-[var(--text-muted)] m-0">
                Checked ~/.agents/skills, ~/.claude/skills, ~/.cursor/skills, ~/.codex/skills, and
                more.
              </p>
            </div>
          ) : (
            filteredSkills.map((sk) => {
              const isInstalled = sk.status === 'installed';
              const isSelected = selectedNames.has(sk.name);
              return (
                <button
                  key={sk.name}
                  type="button"
                  disabled={isInstalled}
                  onClick={() => toggleSelect(sk)}
                  className={`w-full flex items-start gap-2.5 px-3 py-2 rounded-[var(--radius-sm)] border text-left transition-colors ${
                    isInstalled
                      ? 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/40 opacity-65 cursor-default'
                      : isSelected
                      ? 'border-[var(--accent)]/70 bg-[var(--accent-soft)]/40 cursor-pointer'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] cursor-pointer'
                  }`}
                >
                  <div
                    className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                      isInstalled
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                        : isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    {(isSelected || isInstalled) && <Check className="w-3 h-3" />}
                  </div>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono text-xs font-semibold text-[var(--text-primary)] truncate">
                          {sk.name}
                        </span>
                        {sk.sources.map((src) => (
                          <span
                            key={src}
                            className="px-1.5 py-0.2 rounded text-[9.5px] font-mono bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)] shrink-0"
                          >
                            {src}
                          </span>
                        ))}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-mono shrink-0 ${
                          sk.status === 'new'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : sk.status === 'updated'
                            ? 'bg-amber-500/15 text-amber-400'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                        }`}
                      >
                        {sk.status === 'installed' && <CheckCircle2 className="w-2.5 h-2.5" />}
                        <span>
                          {sk.status === 'new'
                            ? 'New'
                            : sk.status === 'updated'
                            ? 'Updated on disk'
                            : 'Installed'}
                        </span>
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] m-0 line-clamp-2">
                      {sk.description}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50">
          <div className="flex items-center gap-2">
            {scanData && scanData.summary.new > 0 && (
              <button
                type="button"
                onClick={() =>
                  setSelectedNames(
                    new Set(scanData.skills.filter((s) => s.status === 'new').map((s) => s.name))
                  )
                }
                className="text-[11px] font-mono text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer"
              >
                Select all new ({scanData.summary.new})
              </button>
            )}
            {selectedNames.size > 0 && (
              <button
                type="button"
                onClick={() => setSelectedNames(new Set())}
                className="text-[11px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedNames.size === 0 || importing}
              onClick={() => void handleImport()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 cursor-pointer"
            >
              {importing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <HardDriveDownload className="w-3.5 h-3.5" />
              )}
              <span>
                Import {selectedNames.size} {selectedNames.size === 1 ? 'Skill' : 'Skills'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
