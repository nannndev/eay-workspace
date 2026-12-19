export interface OpenEditorFile {
  path: string;
  /** Baseline content from first load (or git HEAD original) for diffing */
  baselineContent: string;
  /** Latest content read from disk */
  diskContent: string;
  /** Current buffer in editor (may diverge from diskContent when user edits) */
  draftContent: string;
  /** Data URL for binary previews (images, PDFs) */
  dataUrl?: string;
  /** Resolved MIME type for preview/download */
  mimeType?: string;
  /** True when the file is binary (image, PDF, etc.) and shouldn't be text-edited */
  isBinary?: boolean;
  size?: number;
  truncated?: boolean;
  loading?: boolean;
  error?: string;
  /** Optional unified patch from git / agent when full before/after isn't available */
  patch?: string;
  changeSource?: 'git' | 'agent' | 'local' | 'disk';
  agentName?: string;
}

export type { FileExtensionAccent, FileExtensionAccentTone, FileIconMeta } from './fileIconsMeta';
export {
  getFileExtBadgeColor,
  getFileExtensionAccent,
  getFileIconMeta,
  getFileMimeType,
  isBinaryPreviewFile,
  isImageFile,
  isPdfFile,
} from './fileIconsMeta';
export { renderFileIcon } from './fileIconsRender';
