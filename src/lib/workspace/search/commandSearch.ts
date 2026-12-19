// Pure helpers for the command palette: fuzzy ranking and the recent-commands list.

const RECENT_STORAGE_KEY = 'eay_workspace_cmd_recent_v1';

/** The fields ranking looks at; CommandItem in CommandPalette satisfies this. */
export interface Searchable {
  title: string;
  subtitle?: string;
  category: string;
  keywords?: string[];
}

export function loadRecentIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string').slice(0, 5) : [];
  } catch {
    return [];
  }
}

export function saveRecentId(id: string): string[] {
  const prev = loadRecentIds();
  const next = [id, ...prev.filter((x) => x !== id)].slice(0, 5);
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

/** 100 exact title · 85 prefix · 70 substring · 45+ all tokens anywhere · 30 title subsequence · 0 no match. */
export function scoreMatch(item: Searchable, query: string): number {
  if (!query) return 1;
  const q = query.toLowerCase();
  const title = item.title.toLowerCase();
  const subtitle = (item.subtitle || '').toLowerCase();
  const category = item.category.toLowerCase();
  const keywords = (item.keywords || []).join(' ').toLowerCase();

  if (title === q) return 100;
  if (title.startsWith(q)) return 85;
  if (title.includes(q)) return 70;

  const tokens = q.split(/\s+/).filter(Boolean);
  const haystack = `${title} ${subtitle} ${category} ${keywords}`;
  if (tokens.every((t) => haystack.includes(t))) {
    const titleMatches = tokens.filter((t) => title.includes(t)).length;
    return 45 + titleMatches * 12;
  }

  // Subsequence fuzzy match on title
  let ti = 0;
  let qi = 0;
  while (ti < title.length && qi < q.length) {
    if (title[ti] === q[qi]) qi++;
    ti++;
  }
  if (qi === q.length) return 30;

  return 0;
}
