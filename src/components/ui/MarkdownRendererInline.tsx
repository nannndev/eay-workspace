import React, { useMemo, useState } from 'react';
import { Check, Globe, Terminal } from 'lucide-react';
import { renderFileIcon } from '../../lib/files/fileIcons';
import {
  formatUrlHost,
  isInlineShellCommand,
  isLocalhostUrl,
  parseFilePathRef,
} from '../../lib/workspace/text/markdownEntities';
import type { InlineRenderContext } from '../../lib/ui/markdownRendererBlocks';

/** Interactive inline chip for workspace file paths or copyable CLI commands. */
const InlineSmartCodeToken: React.FC<{
  rawText: string;
  onOpenFile?: (path: string, preferDiff?: boolean) => void;
}> = ({ rawText, onOpenFile }) => {
  const [copied, setCopied] = useState(false);

  const fileRef = useMemo(() => parseFilePathRef(rawText), [rawText]);
  const isCommand = useMemo(() => !fileRef && isInlineShellCommand(rawText), [fileRef, rawText]);

  if (fileRef) {
    const label = fileRef.line
      ? `${fileRef.path}:${fileRef.line}${fileRef.col ? `:${fileRef.col}` : ''}`
      : fileRef.path;
    return (
      <button
        type="button"
        onClick={() => {
          if (onOpenFile) {
            onOpenFile(fileRef.path, false);
          } else {
            navigator.clipboard?.writeText(fileRef.path).catch(() => {});
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1400);
          }
        }}
        title={onOpenFile ? `Open ${fileRef.path} in Files` : `Copy path ${fileRef.path}`}
        className="inline-flex items-center gap-1 align-baseline font-mono text-[0.85em] px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)]/70 hover:text-[var(--accent)] text-[var(--syn-property)] transition-colors cursor-pointer"
      >
        {renderFileIcon(fileRef.path, 'w-3 h-3 shrink-0 inline')}
        <span>{label}</span>
        {copied && <Check className="w-2.5 h-2.5 text-emerald-400 shrink-0" />}
      </button>
    );
  }

  if (isCommand) {
    return (
      <button
        type="button"
        onClick={() => {
          navigator.clipboard?.writeText(rawText).catch(() => {});
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1400);
        }}
        title="Click to copy command"
        className="inline-flex items-center gap-1 align-baseline font-mono text-[0.85em] px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)]/70 text-[var(--text-primary)] transition-colors cursor-pointer"
      >
        {copied ? (
          <Check className="w-3 h-3 text-emerald-400 shrink-0" />
        ) : (
          <Terminal className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
        )}
        <span>{rawText}</span>
      </button>
    );
  }

  return (
    <code className="font-mono text-[0.86em] px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--syn-property)]">
      {rawText}
    </code>
  );
};

/** Interactive URL token with external open + optional 1-click Canvas Live Preview button. */
const InlineSmartUrl: React.FC<{
  href: string;
  children: React.ReactNode;
  onPreviewUrl?: (url: string) => void;
}> = ({ href, children, onPreviewUrl }) => {
  const local = isLocalhostUrl(href);
  return (
    <span className="inline-flex items-baseline gap-1 max-w-full">
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="underline decoration-[var(--border-strong)] underline-offset-4 text-[var(--accent)] hover:opacity-80 transition-opacity break-all cursor-pointer"
      >
        {children}
      </a>
      {onPreviewUrl && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onPreviewUrl(href);
          }}
          title={local ? `Open ${href} in Canvas Live Preview` : `Preview ${formatUrlHost(href)} in Canvas`}
          aria-label={`Preview ${href} in Canvas`}
          className={`inline-flex items-center gap-0.5 align-middle px-1 py-0.5 rounded-[4px] text-[10px] font-mono leading-none transition-colors cursor-pointer shrink-0 ${
            local
              ? 'bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg,#fff)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <Globe className="w-2.5 h-2.5 shrink-0" />
          {local && <span>Preview</span>}
        </button>
      )}
    </span>
  );
};

export function renderInline(
  text: string,
  ctx: InlineRenderContext,
  depth = 0
): React.ReactNode[] {
  if (depth > 4) return [text];
  const tokens: React.ReactNode[] = [];
  const regex =
    /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|\[\d{1,2}\]|\*[^*]+\*|https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**') && raw.length > 4) {
      tokens.push(
        <strong key={key++} className="font-semibold text-[var(--text-primary)]">
          {renderInline(raw.slice(2, -2), ctx, depth + 1)}
        </strong>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`') && raw.length > 2) {
      tokens.push(
        <InlineSmartCodeToken
          key={key++}
          rawText={raw.slice(1, -1)}
          onOpenFile={ctx.onOpenFile}
        />
      );
    } else if (raw.startsWith('[') && raw.includes('](')) {
      const linkMatch = raw.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      if (linkMatch) {
        const href = linkMatch[2];
        const isWeb = /^https?:\/\//i.test(href);
        if (isWeb) {
          tokens.push(
            <InlineSmartUrl key={key++} href={href} onPreviewUrl={ctx.onPreviewUrl}>
              {renderInline(linkMatch[1], ctx, depth + 1)}
            </InlineSmartUrl>
          );
        } else {
          const maybeFile = parseFilePathRef(href);
          if (maybeFile && ctx.onOpenFile) {
            tokens.push(
              <button
                key={key++}
                type="button"
                onClick={() => ctx.onOpenFile?.(maybeFile.path, false)}
                className="underline decoration-[var(--border-strong)] underline-offset-4 text-[var(--accent)] hover:opacity-80 transition-opacity cursor-pointer"
              >
                {renderInline(linkMatch[1], ctx, depth + 1)}
              </button>
            );
          } else {
            tokens.push(
              <a
                key={key++}
                href={href}
                target="_blank"
                rel="noreferrer"
                className="underline decoration-[var(--border-strong)] underline-offset-4 text-[var(--accent)] hover:opacity-80 transition-opacity cursor-pointer"
              >
                {renderInline(linkMatch[1], ctx, depth + 1)}
              </a>
            );
          }
        }
      }
    } else if (/^\[\d{1,2}\]$/.test(raw)) {
      const idx = Number(raw.slice(1, -1));
      const src = ctx.sourcesMap.get(idx);
      if (src) {
        tokens.push(
          <a
            key={key++}
            href={src.url}
            target="_blank"
            rel="noreferrer"
            title={`${src.title} (${src.host})`}
            className="inline-flex items-center justify-center align-super text-[10px] font-mono font-semibold text-[var(--accent)] hover:underline px-0.5 no-underline cursor-pointer"
          >
            {raw}
          </a>
        );
      } else {
        tokens.push(raw);
      }
    } else if (raw.startsWith('http://') || raw.startsWith('https://')) {
      tokens.push(
        <InlineSmartUrl key={key++} href={raw} onPreviewUrl={ctx.onPreviewUrl}>
          {raw}
        </InlineSmartUrl>
      );
    } else if (/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(raw)) {
      tokens.push(
        <a
          key={key++}
          href={`mailto:${raw}`}
          className="underline decoration-[var(--border-strong)] underline-offset-4 text-[var(--accent)] hover:opacity-80 transition-opacity cursor-pointer"
        >
          {raw}
        </a>
      );
    } else if (raw.startsWith('*') && raw.endsWith('*') && raw.length > 2) {
      tokens.push(
        <em key={key++} className="italic">
          {renderInline(raw.slice(1, -1), ctx, depth + 1)}
        </em>
      );
    }
    lastIndex = match.index + raw.length;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}
