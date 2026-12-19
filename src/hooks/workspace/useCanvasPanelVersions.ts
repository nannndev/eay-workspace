import React, { useEffect, useMemo, useRef } from 'react';
import { CanvasArtifact } from '../../types/gateway';
import { isBinaryPreviewFile } from '../../lib/files/fileIcons';
import { ArtifactVersionSnapshot } from '../../lib/workspace/canvasPanelUtils';

interface UseCanvasPanelVersionsArgs {
  artifacts: CanvasArtifact[];
  active: CanvasArtifact | null;
  versionsRef: React.MutableRefObject<Map<string, ArtifactVersionSnapshot[]>>;
  versionsTick: number;
  setVersionsTick: React.Dispatch<React.SetStateAction<number>>;
}

/** Per-artifact version snapshots: records v1 and auto-captures external (AI) revisions. */
export function useCanvasPanelVersions({
  artifacts,
  active,
  versionsRef,
  versionsTick,
  setVersionsTick,
}: UseCanvasPanelVersionsArgs) {
  // Record initial v1 snapshot and auto-capture external AI iterations per artifact
  const lastExternalTimestampRef = useRef<Map<string, number>>(new Map());
  const localEditFlagRef = useRef<boolean>(false);

  useEffect(() => {
    let changed = false;
    for (const art of artifacts) {
      if (isBinaryPreviewFile(art.title)) continue;
      const existing = versionsRef.current.get(art.id);
      if (!existing) {
        versionsRef.current.set(art.id, [
          {
            version: 1,
            content: art.content,
            savedAt: art.updatedAt || Date.now(),
            label: 'Initial',
          },
        ]);
        lastExternalTimestampRef.current.set(art.id, art.updatedAt || Date.now());
        changed = true;
      } else {
        const lastTs = lastExternalTimestampRef.current.get(art.id) || 0;
        const latest = existing[existing.length - 1];
        // If artifact was updated externally (e.g. AI generated a new revision) with different content
        if (
          !localEditFlagRef.current &&
          art.updatedAt > lastTs &&
          latest &&
          latest.content !== art.content
        ) {
          existing.push({
            version: existing.length + 1,
            content: art.content,
            savedAt: art.updatedAt,
            label: 'AI update',
          });
          if (existing.length > 20) existing.shift();
          lastExternalTimestampRef.current.set(art.id, art.updatedAt);
          changed = true;
        }
      }
    }
    localEditFlagRef.current = false;
    if (changed) setVersionsTick((t) => t + 1);
  }, [artifacts]);

  const activeVersions = useMemo(() => {
    void versionsTick;
    if (!active) return [] as ArtifactVersionSnapshot[];
    return versionsRef.current.get(active.id) || [];
  }, [active, versionsTick]);

  return { localEditFlagRef, activeVersions };
}
