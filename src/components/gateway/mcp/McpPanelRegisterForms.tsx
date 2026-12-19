import React from 'react';
import { CustomSelect } from '../../ui/CustomSelect';

interface McpPanelRegisterFormsProps {
  isConnected: boolean;
  handleSaveMcp: (e: React.FormEvent) => Promise<void>;
  handleImportMcp: () => Promise<void>;
  mcpName: string;
  setMcpName: (value: string) => void;
  mcpTransport: 'http' | 'stdio';
  setMcpTransport: (value: 'http' | 'stdio') => void;
  mcpUrl: string;
  setMcpUrl: (value: string) => void;
  mcpCommand: string;
  setMcpCommand: (value: string) => void;
  mcpArgs: string;
  setMcpArgs: (value: string) => void;
  mcpImportJson: string;
  setMcpImportJson: (value: string) => void;
}

/** Register-MCP-server form and Claude / Cursor mcpServers JSON import card. */
export const McpPanelRegisterForms: React.FC<McpPanelRegisterFormsProps> = ({
  isConnected,
  handleSaveMcp,
  handleImportMcp,
  mcpName,
  setMcpName,
  mcpTransport,
  setMcpTransport,
  mcpUrl,
  setMcpUrl,
  mcpCommand,
  setMcpCommand,
  mcpArgs,
  setMcpArgs,
  mcpImportJson,
  setMcpImportJson,
}) => {
  return (
    <>
      <form
        onSubmit={handleSaveMcp}
        className="p-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3.5"
      >
        <div className="text-sm font-semibold text-[var(--text-primary)]">
          Register MCP Server
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="mcp-name" className="block text-xs text-[var(--text-secondary)] mb-1">Name</label>
            <input
              id="mcp-name"
              type="text"
              value={mcpName}
              onChange={(e) => setMcpName(e.target.value)}
              placeholder="filesystem"
              className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
            />
          </div>
          <div>
            <label htmlFor="mcp-transport" className="block text-xs text-[var(--text-secondary)] mb-1">
              Transport
            </label>
            <CustomSelect
              id="mcp-transport"
              mono
              value={mcpTransport}
              onChange={(val) => setMcpTransport(val as 'http' | 'stdio')}
              options={[
                { value: 'http', label: 'http (Streamable)' },
                { value: 'stdio', label: 'stdio (Local process)' },
              ]}
            />
          </div>
        </div>

        {mcpTransport === 'http' ? (
          <div>
            <label htmlFor="mcp-url" className="block text-xs text-[var(--text-secondary)] mb-1">URL</label>
            <input
              id="mcp-url"
              type="text"
              value={mcpUrl}
              onChange={(e) => setMcpUrl(e.target.value)}
              placeholder="https://mcp.example.com/mcp"
              className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
            />
          </div>
        ) : (
          <>
            <div>
              <label htmlFor="mcp-command" className="block text-xs text-[var(--text-secondary)] mb-1">
                Command
              </label>
              <input
                id="mcp-command"
                type="text"
                value={mcpCommand}
                onChange={(e) => setMcpCommand(e.target.value)}
                placeholder="npx"
                className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
              />
            </div>
            <div>
              <label htmlFor="mcp-args" className="block text-xs text-[var(--text-secondary)] mb-1">
                Arguments (space separated)
              </label>
              <input
                id="mcp-args"
                type="text"
                value={mcpArgs}
                onChange={(e) => setMcpArgs(e.target.value)}
                placeholder="-y @modelcontextprotocol/server-filesystem /workspace"
                className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
              />
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={!isConnected || !mcpName.trim()}
          className="w-full py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
        >
          Save MCP Server
        </button>
      </form>

      <div className="p-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
        <div className="text-xs font-semibold text-[var(--text-primary)]">
          Import Claude / Cursor mcpServers JSON
        </div>
        <textarea
          value={mcpImportJson}
          onChange={(e) => setMcpImportJson(e.target.value)}
          rows={4}
          placeholder='{"mcpServers":{"github":{"url":"..."}}}'
          className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
        />
        <button
          type="button"
          onClick={handleImportMcp}
          disabled={!isConnected || !mcpImportJson.trim()}
          className="w-full py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
        >
          Import JSON
        </button>
      </div>
    </>
  );
};
