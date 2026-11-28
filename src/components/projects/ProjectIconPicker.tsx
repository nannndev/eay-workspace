import React, { useRef, useState } from 'react';
import {
  Folder,
  Loader2,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { GatewayConfig, GatewayProject } from '../../types/gateway';
import {
  PROJECT_ICON_COLORS,
  PROJECT_ICON_PRESETS,
  ProjectIconConfig,
  ProjectIconPresetId,
  clearDetectedProjectIconCache,
  detectProjectDefaultIcon,
  processUploadedProjectIcon,
} from '../../lib/projects/projectIcon';
import { ProjectIcon, renderPresetIcon } from './ProjectIcon';

interface ProjectIconPickerProps {
  project?: GatewayProject | null;
  config?: GatewayConfig;
  value: ProjectIconConfig | null;
  onChange: (next: ProjectIconConfig | null) => void;
  /** Compact mode for inline popover menus (e.g. ProjectDetailView header). */
  compact?: boolean;
}

export const ProjectIconPicker: React.FC<ProjectIconPickerProps> = ({
  project,
  config,
  value,
  onChange,
  compact = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; kind: 'info' | 'error' } | null>(null);

  const activePresetId: ProjectIconPresetId | null =
    value?.kind === 'preset' ? value.presetId : null;
  const activeColor: string | undefined =
    value?.kind === 'preset' ? value.color : undefined;

  const canAutoDetect = Boolean(config && project?.id && project?.root);

  const handleAutoDetect = async () => {
    if (!config || !project?.id) return;
    setDetecting(true);
    setStatusMsg(null);
    try {
      clearDetectedProjectIconCache(project.id, project.root);
      const res = await detectProjectDefaultIcon(config, project.id, project.root, {
        force: true,
      });
      if (res.status === 'found' && res.dataUrl && res.sourcePath) {
        onChange({
          kind: 'detected',
          dataUrl: res.dataUrl,
          sourcePath: res.sourcePath,
        });
        setStatusMsg({ text: `Detected ${res.sourcePath}`, kind: 'info' });
      } else {
        setStatusMsg({
          text: 'No favicon or logo found in project root. Pick an icon, upload one, or use system default.',
          kind: 'info',
        });
      }
    } catch (err) {
      setStatusMsg({
        text: err instanceof Error ? err.message : 'Auto-detect failed.',
        kind: 'error',
      });
    } finally {
      setDetecting(false);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setStatusMsg(null);
    try {
      const processed = await processUploadedProjectIcon(file);
      onChange({
        kind: 'upload',
        dataUrl: processed.dataUrl,
        fileName: processed.fileName,
      });
      setStatusMsg({ text: `Uploaded ${processed.fileName}`, kind: 'info' });
    } catch (err) {
      setStatusMsg({
        text: err instanceof Error ? err.message : 'Failed to process icon image.',
        kind: 'error',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleSelectPreset = (presetId: ProjectIconPresetId) => {
    setStatusMsg(null);
    onChange({
      kind: 'preset',
      presetId,
      color: activeColor,
    });
  };

  const handleSelectColor = (color?: string) => {
    setStatusMsg(null);
    onChange({
      kind: 'preset',
      presetId: activePresetId || 'folder',
      color,
    });
  };

  const handleUseSystemDefault = () => {
    setStatusMsg(null);
    onChange({ kind: 'system' });
  };

  const handleResetAuto = () => {
    setStatusMsg(null);
    onChange(null);
  };

  const sourceSummary =
    value?.kind === 'upload'
      ? `Uploaded${value.fileName ? ` · ${value.fileName}` : ''}`
      : value?.kind === 'detected'
      ? `Auto-detected · ${value.sourcePath}`
      : value?.kind === 'preset'
      ? `Custom icon · ${PROJECT_ICON_PRESETS.find((p) => p.id === value.presetId)?.label || value.presetId}`
      : value?.kind === 'system'
      ? 'System default folder'
      : 'Auto (project default or system folder)';

  return (
    <div
      className={`rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 ${
        compact ? 'p-3 space-y-3' : 'p-3.5 space-y-3'
      }`}
    >
      {/* Top Preview + Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] flex items-center justify-center shrink-0">
            <ProjectIcon
              project={project}
              config={config}
              iconOverride={value}
              className="w-5 h-5"
              disableAutoDetect={!canAutoDetect}
            />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-[var(--text-primary)] leading-tight">
              Project Icon
            </div>
            <div className="text-[10.5px] font-mono text-[var(--text-muted)] truncate mt-0.5">
              {sourceSummary}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {canAutoDetect && (
            <button
              type="button"
              disabled={detecting}
              onClick={() => void handleAutoDetect()}
              title="Scan project root and public/assets for favicon or logo"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {detecting ? (
                <Loader2 className="w-3 h-3 animate-spin text-[var(--accent)]" />
              ) : (
                <Sparkles className="w-3 h-3 text-[var(--accent)]" />
              )}
              <span>Auto-detect</span>
            </button>
          )}

          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            title="Upload PNG, SVG, JPG, WebP, or ICO"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {uploading ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Upload className="w-3 h-3" />
            )}
            <span>Upload</span>
          </button>

          <button
            type="button"
            onClick={value?.kind === 'system' ? handleResetAuto : handleUseSystemDefault}
            aria-pressed={value?.kind === 'system'}
            title={
              value?.kind === 'system'
                ? 'Switch back to auto-detect mode'
                : 'Use default system folder icon'
            }
            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
              value?.kind === 'system'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
            }`}
          >
            {value?.kind === 'system' ? (
              <>
                <RotateCcw className="w-3 h-3 text-[var(--accent)]" />
                <span>Auto</span>
              </>
            ) : (
              <>
                <Folder className="w-3 h-3" style={{ color: 'var(--icon-folder)' }} />
                <span>System</span>
              </>
            )}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/x-icon,.svg,.ico,.png,.jpg,.jpeg,.webp"
            aria-label="Upload custom project icon"
            onChange={(e) => void handleUploadFile(e)}
            className="hidden"
          />
        </div>
      </div>

      {/* Curated Icon Preset Grid */}
      <div className="space-y-2">
        <div
          role="radiogroup"
          aria-label="Choose preset project icon"
          className={`grid gap-1 ${compact ? 'grid-cols-10' : 'grid-cols-10'}`}
        >
          {PROJECT_ICON_PRESETS.map((preset) => {
            const selected = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`Icon ${preset.label}`}
                title={preset.label}
                onClick={() => handleSelectPreset(preset.id)}
                className={`h-7 rounded-[var(--radius-sm)] border flex items-center justify-center transition-colors cursor-pointer ${
                  selected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-transparent bg-[var(--bg-surface)]/70 hover:bg-[var(--bg-hover)] hover:border-[var(--border-subtle)]'
                }`}
              >
                {renderPresetIcon(
                  preset.id,
                  'w-3.5 h-3.5',
                  selected ? activeColor : activeColor || 'var(--text-secondary)'
                )}
              </button>
            );
          })}
        </div>

        {/* Color Tint Row */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[10.5px] text-[var(--text-muted)]">Icon tint</span>
          <div className="flex items-center gap-1.5" role="group" aria-label="Project icon tint color">
            {PROJECT_ICON_COLORS.map((c) => {
              const isSelected = activePresetId !== null && activeColor === c.value;
              return (
                <button
                  key={c.id}
                  type="button"
                  title={c.label}
                  aria-label={`Tint ${c.label}`}
                  aria-pressed={isSelected}
                  onClick={() => handleSelectColor(c.value)}
                  className={`w-4 h-4 rounded-full border transition-transform cursor-pointer flex items-center justify-center ${
                    isSelected
                      ? 'scale-115 border-[var(--text-primary)] ring-1 ring-[var(--accent)]'
                      : 'border-[var(--border-strong)] hover:scale-110'
                  }`}
                  style={{
                    backgroundColor: c.value || 'var(--accent)',
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>

      {statusMsg && (
        <p
          className={`text-[11px] font-mono m-0 ${
            statusMsg.kind === 'error' ? 'text-red-400' : 'text-[var(--text-secondary)]'
          }`}
        >
          {statusMsg.text}
        </p>
      )}
    </div>
  );
};
