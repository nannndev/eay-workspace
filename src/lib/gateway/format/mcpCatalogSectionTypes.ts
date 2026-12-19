/** Shared filter types and page size for McpCatalogSection and its pieces. */
export type AuthFilter = 'all' | 'installed' | 'link' | 'key' | 'local' | 'none';
export const CATALOG_PAGE_SIZE = 36;

/** Live probe result per installed MCP server, keyed by lower-cased server name. */
export type McpLiveStatus = Record<
  string,
  { state: 'checking' | 'connected' | 'disconnected'; toolCount?: number; error?: string }
>;
