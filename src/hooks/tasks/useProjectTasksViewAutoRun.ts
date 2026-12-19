import { useEffect, useState } from 'react';
import { GatewayConfig, GatewayProject } from '../../types/gateway';
import { useToast } from '../../components/ui/ToastProvider';
import { updateProject } from '../../lib/gateway/projects';

type ToastFn = ReturnType<typeof useToast>['toast'];

export function useProjectTasksViewAutoRun(
  project: GatewayProject | null,
  projectId: string | null,
  config: GatewayConfig,
  toast: ToastFn
) {
  // Auto-run frontier preference stored in project metadata
  const taskMeta = ((project?.metadata as Record<string, unknown> | undefined)?.tasks || {}) as {
    auto_run_frontier?: boolean;
    max_concurrent_runs?: number;
  };
  const [autoRunLocal, setAutoRunLocal] = useState<boolean | null>(null);
  const autoRunEnabled = autoRunLocal ?? Boolean(taskMeta.auto_run_frontier);

  // Reset local override when switching projects
  useEffect(() => {
    setAutoRunLocal(null);
  }, [projectId]);

  const toggleAutoRun = async () => {
    if (!project) return;
    const next = !autoRunEnabled;
    setAutoRunLocal(next);
    try {
      const nextMeta = {
        ...(project.metadata || {}),
        tasks: {
          ...taskMeta,
          auto_run_frontier: next,
          max_concurrent_runs: taskMeta.max_concurrent_runs || 2,
        },
      };
      await updateProject(config, project.id, {
        name: project.name,
        instructions: project.instructions,
        root: project.root,
        metadata: nextMeta,
      });
      toast(
        next
          ? 'Auto-run Frontier enabled — approving a ticket dispatches unblocked ready tasks.'
          : 'Auto-run Frontier paused.',
        'success'
      );
    } catch (err) {
      setAutoRunLocal(!next);
      toast(err instanceof Error ? err.message : 'Failed to update auto-run', 'error');
    }
  };

  return { autoRunEnabled, toggleAutoRun };
}
