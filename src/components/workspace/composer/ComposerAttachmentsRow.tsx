import React from 'react';
import { FileText, Paperclip, X } from 'lucide-react';
import { MessageAttachment } from '../../../types/gateway';

interface ComposerAttachmentsRowProps {
  attachments: MessageAttachment[];
  setAttachments: React.Dispatch<React.SetStateAction<MessageAttachment[]>>;
}

/** Chips for files attached to the next Composer message. */
export const ComposerAttachmentsRow: React.FC<ComposerAttachmentsRowProps> = ({
  attachments,
  setAttachments,
}) => (
<div className="flex flex-wrap items-center gap-2 px-3.5 pt-3">
  {attachments.map((att) => (
    <div
      key={att.id}
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-secondary)]"
    >
      {att.kind === 'text' ? (
        <FileText className="w-3 h-3" />
      ) : (
        <Paperclip className="w-3 h-3" />
      )}
      <span className="max-w-[150px] truncate">{att.name}</span>
      <button
        type="button"
        onClick={() =>
          setAttachments((prev) => prev.filter((item) => item.id !== att.id))
        }
        aria-label={`Remove ${att.name}`}
        className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  ))}
</div>
);
