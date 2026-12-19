import type { ProjectGitHubPR } from '../gateway';


export type SectionTab = 'overview' | 'prs' | 'issues' | 'branches' | 'actions';
export type PrStateFilter = 'all' | 'open' | 'merged' | 'closed' | 'draft';
export type IssueStateFilter = 'all' | 'open' | 'closed';
export type BranchFilter = 'all' | 'protected';
export type ActionFilter = 'all' | 'success' | 'failure' | 'active';

export function classifyPr(pr: ProjectGitHubPR): 'open' | 'merged' | 'closed' | 'draft' {
  if (pr.merged_at) return 'merged';
  if (pr.state === 'closed') return 'closed';
  if (pr.draft) return 'draft';
  return 'open';
}
