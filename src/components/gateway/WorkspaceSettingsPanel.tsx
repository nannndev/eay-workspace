import React, { useMemo } from 'react';
import {
  Cpu,
  FileCode2,
  GitCommitHorizontal,
  KanbanSquare,
  ListTree,
  MessageSquareQuote,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useCombos, useModels, useSkills } from '../../hooks/gateway/gatewayQueries';
import { useWorkspaceAiSettings } from '../../lib/workspace/aiSettings';
import { CustomSelect, SelectOption } from '../ui/CustomSelect';
import { TaskStatusGlyph } from '../tasks/TaskPrimitives';

interface WorkspaceSettingsPanelProps {
  onNotice?: (msg: string) => void;
}

const STANDARD_SKILLS = [
  {
    name: 'to-tickets',
    sublabel: 'Matt Pocock · Tracer-bullet vertical slices & DAG blockers',
    icon: <ListTree className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />,
  },
  {
    name: 'to-spec',
    sublabel: 'Matt Pocock · Synthesize spec & architectural decisions',
    icon: <FileCode2 className="w-3.5 h-3.5 text-[#38bdf8]" />,
  },
  {
    name: 'grill-with-docs',
    sublabel: 'Matt Pocock · Design stress-test + ADR/glossary docs',
    icon: <MessageSquareQuote className="w-3.5 h-3.5 text-[var(--status-warn)]" />,
  },
  {
    name: 'implement-spec',
    sublabel: 'Matt Pocock · Step-by-step execution tickets',
    icon: <Wrench className="w-3.5 h-3.5 text-[var(--status-ok)]" />,
  },
];

export const WorkspaceSettingsPanel: React.FC<WorkspaceSettingsPanelProps> = ({ onNotice }) => {
  const { settings, updateSettings, resetSettings } = useWorkspaceAiSettings();
  const { data: models = [] } = useModels();
  const { data: combos = {} } = useCombos();
  const { data: skills = [] } = useSkills();

  const modelOptions: SelectOption[] = useMemo(() => {
    const opts: SelectOption[] = [
      {
        value: 'auto',
        label: 'auto (Gateway Default)',
        sublabel: 'Uses your active gateway routing preset',
        icon: <Sparkles className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />,
      },
    ];
    for (const comboName of Object.keys(combos)) {
      opts.push({
        value: `auto/${comboName}`,
        label: `auto/${comboName}`,
        sublabel: 'Saved Model Combo',
        icon: <SlidersHorizontal className="w-3.5 h-3.5 text-[#38bdf8]" />,
      });
    }
    for (const m of models) {
      if (m.enabled === false) continue;
      opts.push({
        value: m.id,
        label: m.id,
        sublabel: m.owned_by || 'Provider model',
        icon: <Cpu className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
      });
    }
    return opts;
  }, [models, combos]);

  const skillOptions: SelectOption[] = useMemo(() => {
    const std = new Set(STANDARD_SKILLS.map((s) => s.name));
    return [
      ...STANDARD_SKILLS.map((s) => ({
        value: s.name,
        label: s.name,
        sublabel: s.sublabel,
        icon: s.icon,
      })),
      ...skills
        .filter((s) => !std.has(s.name))
        .map((s) => ({
          value: s.name,
          label: s.name,
          sublabel: s.description || s.source || 'Installed skill',
          icon: <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />,
        })),
    ];
  }, [skills]);

  const statusOptions: SelectOption[] = useMemo(
    () => [
      {
        value: 'ready',
        label: 'Ready',
        sublabel: 'Immediately eligible for Frontier execution',
        icon: <TaskStatusGlyph status="ready" size={13} />,
      },
      {
        value: 'backlog',
        label: 'Backlog',
        sublabel: 'Stage for triage before agents pick it up',
        icon: <TaskStatusGlyph status="backlog" size={13} />,
      },
    ],
    []
  );

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)] m-0">
            Workspace Controls &amp; AI Generators
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-1 m-0">
            Configure default models and workflow behavior for built-in AI utilities across EAY
            Workspace. All settings default to <code className="font-mono">auto</code> routing.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetSettings();
            onNotice?.('Workspace controls reset to defaults.');
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Defaults
        </button>
      </div>

      {/* Card 1: AI Utility Models */}
      <section className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
        <div className="flex items-center gap-2 pb-3 border-b border-[var(--border-subtle)]">
          <Sparkles className="w-4 h-4 text-[var(--accent-secondary)]" />
          <div>
            <h3 className="text-[13.5px] font-semibold text-[var(--text-primary)] m-0">
              AI Utility Models
            </h3>
            <p className="text-[11.5px] text-[var(--text-muted)] m-0">
              Pick a specific provider/model or keep <code className="font-mono">auto</code> to
              follow your Gateway routing strategy.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Commit Generator Model */}
          <div className="space-y-2 p-3.5 rounded-[10px] bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)]">
            <div className="flex items-center gap-2">
              <GitCommitHorizontal className="w-4 h-4 text-[#38bdf8]" />
              <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                Git Commit Message Generator
              </span>
            </div>
            <p className="text-[11.5px] text-[var(--text-muted)] leading-relaxed m-0">
              Used when clicking the AI sparkle button in the Git Changes panel to synthesize
              Conventional Commit messages from your diff.
            </p>
            <CustomSelect
              value={settings.commitModel}
              onChange={(v) => {
                updateSettings({ commitModel: v });
                onNotice?.(`Commit generator model set to ${v}`);
              }}
              options={modelOptions}
              mono
              ariaLabel="Git Commit Message Model"
            />
          </div>

          {/* Task Generator Model */}
          <div className="space-y-2 p-3.5 rounded-[10px] bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)]">
            <div className="flex items-center gap-2">
              <ListTree className="w-4 h-4 text-[var(--accent-secondary)]" />
              <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                AI Ticket / Task Generator
              </span>
            </div>
            <p className="text-[11.5px] text-[var(--text-muted)] leading-relaxed m-0">
              Used in Project Tasks → Generate with AI to decompose specs into structured JSON
              vertical-slice tickets and DAG blockers.
            </p>
            <CustomSelect
              value={settings.taskGeneratorModel}
              onChange={(v) => {
                updateSettings({ taskGeneratorModel: v });
                onNotice?.(`AI Task generator model set to ${v}`);
              }}
              options={modelOptions}
              mono
              ariaLabel="AI Task Generator Model"
            />
          </div>
        </div>
      </section>

      {/* Card 2: Tasks & Planning Defaults */}
      <section className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
        <div className="flex items-center gap-2 pb-3 border-b border-[var(--border-subtle)]">
          <KanbanSquare className="w-4 h-4 text-[var(--accent-secondary)]" />
          <div>
            <h3 className="text-[13.5px] font-semibold text-[var(--text-primary)] m-0">
              Project Tasks &amp; Planning Defaults
            </h3>
            <p className="text-[11.5px] text-[var(--text-muted)] m-0">
              Standard workflow presets powered by Matt Pocock&apos;s skills.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2 p-3.5 rounded-[10px] bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)]">
            <span className="text-[12.5px] font-semibold text-[var(--text-primary)] block">
              Default Planning Skill
            </span>
            <p className="text-[11.5px] text-[var(--text-muted)] m-0">
              Pre-selected skill when opening Generate Tickets with AI.
            </p>
            <CustomSelect
              value={settings.defaultTaskPlanningSkill}
              onChange={(v) => {
                updateSettings({ defaultTaskPlanningSkill: v });
                onNotice?.(`Default planning skill set to ${v}`);
              }}
              options={skillOptions}
              ariaLabel="Default Planning Skill"
            />
          </div>

          <div className="space-y-2 p-3.5 rounded-[10px] bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)]">
            <span className="text-[12.5px] font-semibold text-[var(--text-primary)] block">
              Default New Ticket Status
            </span>
            <p className="text-[11.5px] text-[var(--text-muted)] m-0">
              Initial column for manually created tickets in the New Task modal.
            </p>
            <CustomSelect
              value={settings.defaultTaskStatus}
              onChange={(v) => {
                updateSettings({ defaultTaskStatus: v as 'backlog' | 'ready' });
                onNotice?.(`Default ticket status set to ${v}`);
              }}
              options={statusOptions}
              ariaLabel="Default New Ticket Status"
            />
          </div>
        </div>
      </section>
    </div>
  );
};
