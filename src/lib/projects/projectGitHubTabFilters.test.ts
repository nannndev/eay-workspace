import { describe, expect, it } from 'vitest';
import type { ProjectGitHubPR } from '../gateway';
import { classifyPr } from './projectGitHubTabFilters';

const pr = (over: Partial<ProjectGitHubPR>) => ({ state: 'open', draft: false, merged_at: null, ...over }) as ProjectGitHubPR;

describe('classifyPr', () => {
  it('prefers merged over closed, then closed, then draft, else open', () => {
    expect(classifyPr(pr({ state: 'closed', merged_at: '2024-01-01T00:00:00Z' }))).toBe('merged');
    expect(classifyPr(pr({ state: 'closed' }))).toBe('closed');
    expect(classifyPr(pr({ draft: true }))).toBe('draft');
    expect(classifyPr(pr({}))).toBe('open');
  });
});
