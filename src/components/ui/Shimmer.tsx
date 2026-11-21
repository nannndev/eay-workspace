import React from 'react';

export const ShimmerBlock: React.FC<{ className?: string }> = ({ className = 'h-3 w-full' }) => (
  <div className={`shimmer rounded-[var(--radius-sm)] ${className}`} aria-hidden="true" />
);

export const MarketplaceCardShimmer: React.FC<{ count?: number; columns?: 1 | 2 }> = ({
  count = 6,
  columns = 2,
}) => (
  <div
    className={`grid grid-cols-1 ${columns === 2 ? 'md:grid-cols-2' : ''} gap-3`}
    role="status"
    aria-label="Loading marketplace skills"
  >
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col justify-between gap-3"
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <ShimmerBlock className="h-4 w-40" />
            <ShimmerBlock className="h-4 w-14 rounded-full" />
          </div>
          <ShimmerBlock className="h-3 w-full" />
          <ShimmerBlock className="h-3 w-2/3" />
        </div>
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]/60">
          <div className="flex items-center gap-2">
            <ShimmerBlock className="h-4 w-24" />
            <ShimmerBlock className="h-4 w-12" />
          </div>
          <div className="flex items-center gap-1.5">
            <ShimmerBlock className="h-7 w-16" />
            <ShimmerBlock className="h-7 w-16" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

export const MarkdownPreviewShimmer: React.FC = () => (
  <div className="space-y-3 py-1" role="status" aria-label="Loading markdown preview">
    <ShimmerBlock className="h-5 w-2/3" />
    <ShimmerBlock className="h-3 w-full" />
    <ShimmerBlock className="h-3 w-11/12" />
    <ShimmerBlock className="h-3 w-4/5" />
    <div className="pt-2 space-y-2">
      <ShimmerBlock className="h-4 w-40" />
      <ShimmerBlock className="h-24 w-full rounded-[var(--radius-sm)]" />
    </div>
    <div className="pt-1 space-y-2">
      <ShimmerBlock className="h-3 w-full" />
      <ShimmerBlock className="h-3 w-5/6" />
      <ShimmerBlock className="h-3 w-2/3" />
    </div>
  </div>
);

export const ListRowShimmer: React.FC<{ count?: number; compact?: boolean }> = ({
  count = 3,
  compact = false,
}) => (
  <div className="space-y-2" role="status" aria-label="Loading data">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className={`${
          compact ? 'p-2.5' : 'p-3.5'
        } rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 flex items-center justify-between gap-3`}
      >
        <div className="space-y-1.5 flex-1">
          <ShimmerBlock className="h-3.5 w-36" />
          <ShimmerBlock className="h-2.5 w-52" />
        </div>
        <ShimmerBlock className="h-6 w-16" />
      </div>
    ))}
  </div>
);
