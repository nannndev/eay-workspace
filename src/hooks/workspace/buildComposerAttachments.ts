import React from 'react';
import { GatewayConfig, MessageAttachment, WorkspaceSession } from '../../types/gateway';
import { ProjectTaskRecord } from '../../types/tasks';
import { ProjectWorkspaceFilesController } from '../files/useProjectWorkspaceFiles';
import { buildTaskMarkdown } from '../tasks/useProjectTasks';
import { getProjectFiles } from '../../lib/gateway';
import type { MentionItem } from '../../components/workspace/composer/ComposerPowerupsPopover';

interface BuildComposerAttachmentsArgs {
  session: WorkspaceSession;
  onUpdateSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  setInput: React.Dispatch<React.SetStateAction<string>>;
  setAttachments: React.Dispatch<React.SetStateAction<MessageAttachment[]>>;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  gatewayConfig?: GatewayConfig;
  workspaceFiles?: ProjectWorkspaceFilesController;
  projectTasks: ProjectTaskRecord[];
  setPopoverIndex: React.Dispatch<React.SetStateAction<number>>;
}

/** Composer handlers that attach mentioned items (task, skill, git diff, file) and picked files. Holds no React state. */
export function buildComposerAttachments({
  session,
  onUpdateSession,
  setInput,
  setAttachments,
  textareaRef,
  gatewayConfig,
  workspaceFiles,
  projectTasks,
  setPopoverIndex,
}: BuildComposerAttachmentsArgs) {
  const handleSelectMention = async (item: MentionItem) => {
    setPopoverIndex(0);
    if (item.kind === 'task' && item.taskId && item.taskKey) {
      const task = projectTasks.find((t) => t.id === item.taskId);
      setInput((prev) => prev.replace(/(^|\s)@[^\s@]*$/, `$1@${item.taskKey} `));
      if (task) {
        const md = buildTaskMarkdown(task);
        const attName = `task-${task.key}.md`;
        setAttachments((prev) => [
          ...prev.filter((a) => a.name !== attName),
          {
            id: `att_task_${task.id}`,
            name: attName,
            mimeType: 'text/markdown',
            kind: 'text',
            textContent: md,
            size: md.length,
          },
        ]);
      }
      requestAnimationFrame(() => textareaRef.current?.focus());
      return;
    }
    if (item.kind === 'skill' && item.skillName) {
      const skName = item.skillName;
      setInput((prev) => prev.replace(/(^|\s)@[^\s@]*$/, `$1@${skName} `));
      onUpdateSession((prev) => ({
        ...prev,
        skills: prev.skills.includes(skName) ? prev.skills : [...prev.skills, skName],
      }));
      requestAnimationFrame(() => textareaRef.current?.focus());
      return;
    }
    setInput((prev) => prev.replace(/(^|\s)@[^\s@]*$/, '$1'));
    if (item.kind === 'git-diff' && workspaceFiles) {
      const patch = workspaceFiles.buildCombinedPatch();
      if (patch) {
        setAttachments((prev) => [
          ...prev.filter((a) => a.name !== 'git-diff.patch'),
          {
            id: `att_git_diff_${Date.now()}`,
            name: 'git-diff.patch',
            mimeType: 'text/x-diff',
            kind: 'text',
            textContent: patch.slice(0, 120000),
            size: patch.length,
          },
        ]);
      }
      requestAnimationFrame(() => textareaRef.current?.focus());
      return;
    }
    if (item.kind === 'file' && item.path) {
      const openHit = workspaceFiles?.openFiles.find((f) => f.path === item.path);
      let text = openHit ? openHit.draftContent : '';
      if (!text && gatewayConfig && session.projectId) {
        try {
          const res = await getProjectFiles(gatewayConfig, session.projectId, item.path);
          text = res.content || '';
        } catch {
          text = '';
        }
      }
      if (text) {
        setAttachments((prev) => [
          ...prev.filter((a) => a.name !== item.path),
          {
            id: `att_file_${Date.now()}`,
            name: item.path!,
            mimeType: 'text/plain',
            kind: 'text',
            textContent: text.slice(0, 120000),
            size: text.length,
          },
        ]);
      } else {
        setInput((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}\`${item.path}\` `);
      }
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      const isImage = file.type.startsWith('image/');
      const isPdf = file.type === 'application/pdf' || file.name.endsWith('.pdf');
      if (isImage || isPdf) {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.readAsDataURL(file);
        });
        setAttachments((prev) => [
          ...prev,
          {
            id: `att_${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            mimeType: file.type || (isPdf ? 'application/pdf' : 'image/png'),
            kind: isImage ? 'image' : 'pdf',
            dataUrl,
            size: file.size,
          },
        ]);
      } else {
        const textContent = await file.text();
        setAttachments((prev) => [
          ...prev,
          {
            id: `att_${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            mimeType: file.type || 'text/plain',
            kind: 'text',
            textContent: textContent.slice(0, 120000),
            size: file.size,
          },
        ]);
      }
    }
    e.target.value = '';
  };

  return { handleSelectMention, handleFilePick };
}
