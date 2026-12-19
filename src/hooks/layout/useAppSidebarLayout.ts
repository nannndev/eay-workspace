import { useCallback, useEffect, useRef, useState } from 'react';
import { useResizablePanel } from '../ui/useResizablePanel';
import type { AppSetState } from '../../lib/layout/appTypes';

interface UseAppSidebarLayoutOptions {
  sidebarOpen: boolean;
  setSidebarOpen: AppSetState<boolean>;
}

/** Canvas/files panel visibility, sidebar swap / IDE layout, and the resizable side panels of the App shell. */
export function useAppSidebarLayout({ sidebarOpen, setSidebarOpen }: UseAppSidebarLayoutOptions) {
  const [showCanvas, setShowCanvas] = useState(false);
  const [showFiles, setShowFiles] = useState(false);
  const [sidebarsSwapped, setSidebarsSwapped] = useState<boolean>(() => {
    try {
      return localStorage.getItem('eay_sidebars_swapped') === '1';
    } catch {
      return false;
    }
  });
  const ideLayout = sidebarsSwapped && showFiles && !sidebarOpen;
  const toggleIdeLayout = useCallback(() => {
    if (ideLayout) {
      setSidebarsSwapped(false);
      setSidebarOpen(true);
    } else {
      setSidebarsSwapped(true);
      setShowFiles(true);
      setSidebarOpen(false);
    }
  }, [ideLayout]);
  useEffect(() => {
    try {
      localStorage.setItem('eay_sidebars_swapped', sidebarsSwapped ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [sidebarsSwapped]);
  const toggleSwapSidebars = useCallback(() => setSidebarsSwapped((v) => !v), []);

  const sidebarShellRef = useRef<HTMLElement | null>(null);
  const viewStageRef = useRef<HTMLDivElement | null>(null);
  const sidebarResize = useResizablePanel({
    storageKey: 'sidebar',
    defaultSize: 264,
    min: 200,
    max: 440,
    edge: sidebarsSwapped ? 'left' : 'right',
  });
  const filesResize = useResizablePanel({
    storageKey: 'files',
    defaultSize: 288,
    min: 220,
    max: 540,
    edge: sidebarsSwapped ? 'right' : 'left',
  });

  return {
    showCanvas,
    setShowCanvas,
    showFiles,
    setShowFiles,
    sidebarsSwapped,
    ideLayout,
    toggleIdeLayout,
    toggleSwapSidebars,
    sidebarShellRef,
    viewStageRef,
    sidebarResize,
    filesResize,
  };
}
