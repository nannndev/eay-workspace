import { useCallback, useEffect, useState } from 'react';
import type { EyaRoamPhase } from '../../components/assistant/EyaRoamer';

/** Eya's docked/roaming phase for the App shell, persisted in localStorage. */
export function useAppEyaRoaming() {
  const [eyaRoamPhase, setEyaRoamPhase] = useState<EyaRoamPhase>(() => {
    try {
      return localStorage.getItem('eay_eya_roaming_v1') === '1' ? 'roaming' : 'docked';
    } catch {
      return 'docked';
    }
  });
  useEffect(() => {
    if (eyaRoamPhase === 'returning') return;
    try {
      localStorage.setItem('eay_eya_roaming_v1', eyaRoamPhase === 'roaming' ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [eyaRoamPhase]);
  const toggleEyaRoaming = useCallback(() => {
    setEyaRoamPhase((cur) => (cur === 'docked' ? 'roaming' : 'returning'));
  }, []);
  const requestEyaReturn = useCallback(() => {
    setEyaRoamPhase((cur) => (cur === 'roaming' ? 'returning' : cur));
  }, []);
  const finishEyaDock = useCallback(() => {
    setEyaRoamPhase('docked');
  }, []);

  return { eyaRoamPhase, toggleEyaRoaming, requestEyaReturn, finishEyaDock };
}
