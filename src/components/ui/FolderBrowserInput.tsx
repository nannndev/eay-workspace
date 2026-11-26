import React, { useState } from 'react';
import { ChevronUp, Folder, FolderOpen } from 'lucide-react';
import { GatewayConfig } from '../../types/gateway';
import { listGatewayDirs, type GatewayDirListing } from '../../lib/gateway';

interface FolderBrowserInputProps {
  config: GatewayConfig;
  value: string;
  onChange: (nextPath: string) => void;
  placeholder?: string;
  label?: string;
}

export const FolderBrowserInput: React.FC<FolderBrowserInputProps> = ({
  config,
  value,
  onChange,
  placeholder = '/Users/you/Documents/P-Projects',
  label,
}) => {
  const [browser, setBrowser] = useState<GatewayDirListing | null>(null);
  const [browseError, setBrowseError] = useState('');

  const browse = async (targetPath?: string) => {
    setBrowseError('');
    try {
      const listing = await listGatewayDirs(config, targetPath);
      setBrowser(listing);
    } catch (err) {
      setBrowseError(err instanceof Error ? err.message : 'Cannot list folders.');
    }
  };

  return (
    <div className="space-y-1.5">
      {label && (
        <label className="block text-xs font-medium text-[var(--text-secondary)]">
          {label}
        </label>
      )}
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          spellCheck={false}
          className="flex-1 min-w-0 px-3 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
        />
        <button
          type="button"
          onClick={() => (browser ? setBrowser(null) : void browse(value.trim() || undefined))}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>{browser ? 'Close' : 'Browse'}</span>
        </button>
      </div>

      {browseError && <p className="text-xs text-rose-500 m-0">{browseError}</p>}

      {browser && (
        <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden">
          <div className="flex items-center gap-2 px-2.5 py-1.5 border-b border-[var(--border-subtle)] text-xs">
            <button
              type="button"
              disabled={!browser.parent}
              onClick={() => browser.parent && void browse(browser.parent)}
              aria-label="Parent folder"
              className="p-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <span
              className="flex-1 min-w-0 truncate font-mono text-[11px] text-[var(--text-secondary)]"
              title={browser.path}
            >
              {browser.path}
            </span>
            <button
              type="button"
              onClick={() => {
                onChange(browser.path);
                setBrowser(null);
              }}
              className="shrink-0 px-2.5 py-1 text-[11px] font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg,#fff)] hover:opacity-90 cursor-pointer"
            >
              Use this folder
            </button>
          </div>
          <ul className="max-h-44 overflow-y-auto m-0 p-1 list-none">
            {browser.dirs.length === 0 ? (
              <li className="px-2 py-1.5 text-xs text-[var(--text-muted)]">No subfolders</li>
            ) : (
              browser.dirs.map((d) => (
                <li key={d}>
                  <button
                    type="button"
                    onClick={() => void browse(`${browser.path.replace(/\/$/, '')}/${d}`)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-left rounded-[var(--radius-sm)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <Folder className="w-3.5 h-3.5 shrink-0 text-[var(--text-secondary)]" />
                    <span className="truncate">{d}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      )}
    </div>
  );
};
