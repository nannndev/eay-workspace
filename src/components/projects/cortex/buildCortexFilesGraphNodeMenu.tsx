import React from 'react';
import {
  Copy,
  ExternalLink,
  Eye,
  FolderOpen,
  GitFork,
  Layers,
  Maximize2,
  MessageSquarePlus,
  PinOff,
  Sparkles,
} from 'lucide-react';
import { CortexCodeGraphEdge } from '../../../lib/gateway';
import { SimGraphNode } from '../../../lib/projects/cortexFilesLayout';
import { ContextMenuPayload } from '../../ui/ContextMenuProvider';

export interface CortexFilesGraphNodeMenuOptions {
  level: 'folder' | 'file';
  visibleEdges: CortexCodeGraphEdge[];
  expandFolder: (folderPath: string) => void;
  panToNode: (path: string) => void;
  unpinNode: (id: string) => void;
  askImpactForPath: (path: string, importers: string[]) => void;
  copyText: (text: string) => Promise<void>;
  setSelectedFile: React.Dispatch<React.SetStateAction<string | null>>;
  setInspectorTab: React.Dispatch<React.SetStateAction<'deps' | 'code'>>;
  focusFile: (filePath: string) => void;
  onOpenProjectFile?: (path: string, options?: { split?: boolean }) => void;
}

/** Right-click menu for a folder or file node in the Cortex files graph. */
export function buildCortexFilesGraphNodeMenu(
  node: SimGraphNode,
  {
    level,
    visibleEdges,
    expandFolder,
    panToNode,
    unpinNode,
    askImpactForPath,
    copyText,
    setSelectedFile,
    setInspectorTab,
    focusFile,
    onOpenProjectFile,
  }: CortexFilesGraphNodeMenuOptions
): ContextMenuPayload {
  const isFolder = level === 'folder';
  const importers = visibleEdges.filter((edge) => edge.to === node.id).map((edge) => edge.from);
  const isPinned = node.fx != null || node.fy != null;

  return {
    title: node.label,
    subtitle: `${node.id} · ${node.data.in_degree} importers`,
    items: isFolder
      ? [
          {
            id: 'expand-folder',
            label: 'Expand folder into files',
            icon: <FolderOpen className="w-3.5 h-3.5" />,
            onSelect: () => expandFolder(node.id),
          },
          {
            id: 'center-folder',
            label: 'Center camera here',
            icon: <Maximize2 className="w-3.5 h-3.5" />,
            onSelect: () => panToNode(node.id),
          },
          ...(isPinned
            ? [
                {
                  id: 'unpin-node',
                  label: 'Unpin dragged position',
                  icon: <PinOff className="w-3.5 h-3.5" />,
                  onSelect: () => unpinNode(node.id),
                },
              ]
            : []),
          { type: 'separator', id: 'sep-1' },
          {
            id: 'ask-folder',
            label: 'Ask Agent about this folder',
            icon: <MessageSquarePlus className="w-3.5 h-3.5" />,
            onSelect: () => askImpactForPath(node.id, importers),
          },
          {
            id: 'copy-folder',
            label: 'Copy folder path',
            icon: <Copy className="w-3.5 h-3.5" />,
            onSelect: () => copyText(node.id),
          },
        ]
      : [
          {
            id: 'inspect-file',
            label: 'Inspect symbols & dependencies',
            icon: <GitFork className="w-3.5 h-3.5" />,
            onSelect: () => {
              setSelectedFile(node.id);
              setInspectorTab('deps');
            },
          },
          {
            id: 'peek-file',
            label: 'Peek source code',
            icon: <Eye className="w-3.5 h-3.5" />,
            onSelect: () => {
              setSelectedFile(node.id);
              setInspectorTab('code');
            },
          },
          {
            id: 'focus-neighborhood',
            label: 'Focus neighborhood around file',
            icon: <Sparkles className="w-3.5 h-3.5" />,
            onSelect: () => focusFile(node.id),
          },
          ...(onOpenProjectFile
            ? [
                {
                  id: 'open-editor',
                  label: 'Open in Workspace Editor',
                  icon: <ExternalLink className="w-3.5 h-3.5" />,
                  onSelect: () => onOpenProjectFile(node.id),
                },
                {
                  id: 'open-split',
                  label: 'Open in Split Pane',
                  icon: <Layers className="w-3.5 h-3.5" />,
                  onSelect: () => onOpenProjectFile(node.id, { split: true }),
                },
              ]
            : []),
          ...(isPinned
            ? [
                {
                  id: 'unpin-node',
                  label: 'Unpin dragged position',
                  icon: <PinOff className="w-3.5 h-3.5" />,
                  onSelect: () => unpinNode(node.id),
                },
              ]
            : []),
          { type: 'separator', id: 'sep-2' },
          {
            id: 'ask-impact',
            label: `Ask Agent impact (${importers.length} importers)`,
            icon: <MessageSquarePlus className="w-3.5 h-3.5" />,
            onSelect: () => askImpactForPath(node.id, importers),
          },
          {
            id: 'copy-path',
            label: 'Copy file path',
            icon: <Copy className="w-3.5 h-3.5" />,
            onSelect: () => copyText(node.id),
          },
        ],
  };
}
