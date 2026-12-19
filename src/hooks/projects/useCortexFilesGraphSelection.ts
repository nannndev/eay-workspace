import { useMemo } from 'react';
import { CortexCodeGraphEdge } from '../../lib/gateway';
import { SimGraphNode } from '../../lib/projects/cortexFilesLayout';

interface UseCortexFilesGraphSelectionArgs {
  selectedFile: string | null;
  hoveredPath: string | null;
  focus: string | undefined;
  nodeMap: Map<string, SimGraphNode>;
  visibleEdges: CortexCodeGraphEdge[];
}

/** Values derived from the selected / hovered node: dependency lists, highlight cone, breadcrumbs. */
export function useCortexFilesGraphSelection({
  selectedFile,
  hoveredPath,
  focus,
  nodeMap,
  visibleEdges,
}: UseCortexFilesGraphSelectionArgs) {
  const selectedFileNode = selectedFile ? nodeMap.get(selectedFile) || null : null;

  const selectedImports = useMemo(() => {
    if (!selectedFile) return [];
    return visibleEdges
      .filter((e) => e.from === selectedFile)
      .map((e) => e.to)
      .sort();
  }, [selectedFile, visibleEdges]);

  const selectedImporters = useMemo(() => {
    if (!selectedFile) return [];
    return visibleEdges
      .filter((e) => e.to === selectedFile)
      .map((e) => e.from)
      .sort();
  }, [selectedFile, visibleEdges]);

  const activeHighlight = hoveredPath || selectedFile;

  // Neighborhood lookup for highlight dimming
  const connectedToHighlight = useMemo(() => {
    if (!activeHighlight) return null;
    const set = new Set<string>([activeHighlight]);
    for (const e of visibleEdges) {
      if (e.from === activeHighlight) set.add(e.to);
      if (e.to === activeHighlight) set.add(e.from);
    }
    return set;
  }, [activeHighlight, visibleEdges]);

  const hoveredNode = hoveredPath ? nodeMap.get(hoveredPath) || null : null;
  const hoveredStats = useMemo(() => {
    if (!hoveredPath) return { out: 0, inc: 0 };
    let out = 0;
    let inc = 0;
    for (const e of visibleEdges) {
      if (e.from === hoveredPath) out += e.weight;
      if (e.to === hoveredPath) inc += e.weight;
    }
    return { out, inc };
  }, [hoveredPath, visibleEdges]);

  // Interactive breadcrumb segments
  const focusSegments = useMemo(() => {
    if (!focus) return [];
    const parts = focus.split('/').filter(Boolean);
    return parts.map((seg, idx) => ({
      label: seg,
      fullPath: parts.slice(0, idx + 1).join('/'),
    }));
  }, [focus]);

  return {
    selectedFileNode,
    selectedImports,
    selectedImporters,
    activeHighlight,
    connectedToHighlight,
    hoveredNode,
    hoveredStats,
    focusSegments,
  };
}
