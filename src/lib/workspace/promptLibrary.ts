export interface PromptTemplate {
  id: string;
  command: string; // e.g. "/review"
  title: string;
  description: string;
  body: string;
  builtin?: boolean;
}

const STORAGE_KEY = 'eay_prompt_templates_v1';

export const BUILTIN_PROMPT_TEMPLATES: PromptTemplate[] = [
  {
    id: 'builtin_review',
    command: '/review',
    title: 'Code Review',
    description: 'Audit code or diff for bugs, edge cases, and security issues',
    body: 'Review the attached code/changes thoroughly. Identify potential bugs, race conditions, security vulnerabilities, and concrete refactoring suggestions with exact line references:',
    builtin: true,
  },
  {
    id: 'builtin_fix',
    command: '/fix',
    title: 'Diagnose & Fix',
    description: 'Root-cause an error and propose a minimal, verified fix',
    body: 'Diagnose the root cause of this issue, explain why it happens concisely, and apply the cleanest minimal fix:',
    builtin: true,
  },
  {
    id: 'builtin_test',
    command: '/test',
    title: 'Write Unit Tests',
    description: 'Generate focused unit & edge-case tests matching repo style',
    body: 'Write focused unit tests covering happy paths, boundary conditions, and error handling for the following code, matching the repository test conventions:',
    builtin: true,
  },
  {
    id: 'builtin_refactor',
    command: '/refactor',
    title: 'Refactor Cleanly',
    description: 'Improve modularity, readability, and typing without behavior changes',
    body: 'Refactor the following code to improve clarity, modularity, and type safety while preserving exact external behavior:',
    builtin: true,
  },
  {
    id: 'builtin_explain',
    command: '/explain',
    title: 'Explain Architecture',
    description: 'Walk through how a module works step by step',
    body: 'Explain how the following code works step by step, including data flow, key invariants, and any subtle gotchas:',
    builtin: true,
  },
  {
    id: 'builtin_docs',
    command: '/docs',
    title: 'Update Docs',
    description: 'Draft concise README / API documentation for recent changes',
    body: 'Write concise, developer-friendly documentation (usage examples, parameters, and caveats) for the following:',
    builtin: true,
  },
];

export function loadCustomPromptTemplates(): PromptTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PromptTemplate =>
        item &&
        typeof item.id === 'string' &&
        typeof item.command === 'string' &&
        typeof item.body === 'string'
    );
  } catch {
    return [];
  }
}

export function loadAllPromptTemplates(): PromptTemplate[] {
  return [...loadCustomPromptTemplates(), ...BUILTIN_PROMPT_TEMPLATES];
}

export function saveCustomPromptTemplate(input: {
  command: string;
  title: string;
  description?: string;
  body: string;
}): PromptTemplate[] {
  const cleanCmd = input.command.trim().replace(/^\/+/, '');
  const command = `/${cleanCmd.toLowerCase().replace(/\s+/g, '-')}`;
  const existing = loadCustomPromptTemplates().filter((t) => t.command !== command);
  const next: PromptTemplate[] = [
    {
      id: `custom_${Date.now()}`,
      command,
      title: input.title.trim() || cleanCmd,
      description: input.description?.trim() || 'Custom prompt template',
      body: input.body.trim(),
      builtin: false,
    },
    ...existing,
  ];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return [...next, ...BUILTIN_PROMPT_TEMPLATES];
}

export function deleteCustomPromptTemplate(id: string): PromptTemplate[] {
  const next = loadCustomPromptTemplates().filter((t) => t.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return [...next, ...BUILTIN_PROMPT_TEMPLATES];
}
