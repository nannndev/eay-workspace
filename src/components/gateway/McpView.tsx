import React, { useState } from 'react';
import { X } from 'lucide-react';
import { McpPanel } from './McpPanel';

export const McpView: React.FC = () => {
  const [notice, setNotice] = useState('');

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-canvas)] p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="pb-4 border-b border-[var(--border-subtle)]">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] m-0">
            MCP Servers &amp; Marketplace
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1 m-0">
            Connect remote OAuth apps, local stdio/HTTP MCP servers, verify live tool counts, and manage accounts.
          </p>
        </div>

        {notice && (
          <div className="px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] flex items-center justify-between gap-3">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice('')}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <McpPanel onNotice={setNotice} />
      </div>
    </div>
  );
};
