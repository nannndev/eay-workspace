import rawCatalog from './mcpCatalog.json';

export type McpCategory =
  | 'all'
  | 'coding'
  | 'productivity'
  | 'data-analytics'
  | 'design'
  | 'research'
  | 'automation'
  | 'documents'
  | 'other';

export interface McpCatalogAuthField {
  id: string;
  label: string;
  env?: string;
  header?: string;
  prefix?: string;
  placeholder?: string;
  hint?: string;
}

export interface McpCatalogAuth {
  id: string;
  kind: 'link' | 'key' | 'local';
  label: string;
  fields?: McpCatalogAuthField[];
  steps?: string[];
  note?: string;
  docsUrl?: string;
  docsLabel?: string;
}

export interface McpCatalogItem {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  category: Exclude<McpCategory, 'all'>;
  iconUrl: string;
  featured: boolean;
  server: {
    name: string;
    transport: 'http' | 'stdio';
    url?: string;
    command?: string;
    args?: string[];
  };
  auth: McpCatalogAuth | null;
  websiteUrl?: string;
}

export const MCP_CATALOG: McpCatalogItem[] = rawCatalog as McpCatalogItem[];

export const MCP_CATEGORIES: Array<{ id: McpCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'coding', label: 'Coding' },
  { id: 'productivity', label: 'Productivity' },
  { id: 'data-analytics', label: 'Data & Analytics' },
  { id: 'design', label: 'Design' },
  { id: 'research', label: 'Research' },
  { id: 'automation', label: 'Automation' },
  { id: 'documents', label: 'Documents' },
  { id: 'other', label: 'Other' },
];
