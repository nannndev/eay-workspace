import React, { useEffect } from 'react';
import { CortexSearchHit, getProjectFiles, searchCortex } from '../../lib/gateway';
import { GatewayConfig } from '../../types/gateway';

interface UseCortexFilesGraphSearchPeekArgs {
  config: GatewayConfig;
  isConnected: boolean;
  projectId: string;
  canQueryGraph: boolean;
  searchText: string;
  setSearchResults: React.Dispatch<React.SetStateAction<CortexSearchHit[]>>;
  selectedFile: string | null;
  inspectorTab: 'deps' | 'code';
  peekContent: string | null;
  setPeekContent: React.Dispatch<React.SetStateAction<string | null>>;
  setPeekLoading: React.Dispatch<React.SetStateAction<boolean>>;
  peekLine: number | null;
  peekLineRef: React.MutableRefObject<HTMLDivElement | null>;
}

/** Debounced file search plus loading/scrolling the Source Peek for the selected file. */
export function useCortexFilesGraphSearchPeek({
  config,
  isConnected,
  projectId,
  canQueryGraph,
  searchText,
  setSearchResults,
  selectedFile,
  inspectorTab,
  peekContent,
  setPeekContent,
  setPeekLoading,
  peekLine,
  peekLineRef,
}: UseCortexFilesGraphSearchPeekArgs) {
  // Debounced file search
  useEffect(() => {
    const q = searchText.trim();
    if (!q || !isConnected || !canQueryGraph) {
      setSearchResults([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      searchCortex(config, projectId, q, 20)
        .then((hits) => {
          if (cancelled) return;
          const seen = new Set<string>();
          const fileHits = hits.filter((h) => {
            if (h.kind !== 'file' && h.kind !== 'symbol') return false;
            if (seen.has(h.path)) return false;
            seen.add(h.path);
            return true;
          });
          setSearchResults(fileHits.slice(0, 10));
        })
        .catch(() => {
          if (!cancelled) setSearchResults([]);
        });
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchText, isConnected, canQueryGraph, config, projectId]);

  // Load file source when `Source Peek` tab is active
  useEffect(() => {
    if (!selectedFile || inspectorTab !== 'code' || !isConnected) {
      return;
    }
    let cancelled = false;
    setPeekLoading(true);
    getProjectFiles(config, projectId, selectedFile)
      .then((res) => {
        if (!cancelled) setPeekContent(typeof res.content === 'string' ? res.content : '');
      })
      .catch(() => {
        if (!cancelled) setPeekContent(null);
      })
      .finally(() => {
        if (!cancelled) setPeekLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedFile, inspectorTab, isConnected, config, projectId]);

  useEffect(() => {
    if (inspectorTab === 'code' && peekLine && peekLineRef.current) {
      peekLineRef.current.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    }
  }, [inspectorTab, peekLine, peekContent]);
}
