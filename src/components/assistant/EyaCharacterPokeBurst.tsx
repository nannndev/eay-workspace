import React from 'react';
import { AnimatePresence, motion } from 'motion/react';

export interface EyaCharacterPokeBurstProps {
  poked: boolean;
  reducedMotion: boolean;
  isDetailed: boolean;
  pokeNonce: number;
  tapStreak: number;
}

export const EyaCharacterPokeBurst: React.FC<EyaCharacterPokeBurstProps> = ({
  poked,
  reducedMotion,
  isDetailed,
  pokeNonce,
  tapStreak,
}) => {
  return (
    <>
        {/* Cozy floating sparkle / heart reaction burst when patted */}
        <AnimatePresence>
          {poked && !reducedMotion && isDetailed && (
            <motion.div
              key={`burst-${pokeNonce}`}
              aria-hidden="true"
              initial={{ opacity: 0, y: 4, scale: 0.65 }}
              animate={{ opacity: [0, 1, 1, 0], y: -22, scale: 1.05 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-none absolute -top-1 right-1 flex items-center gap-1 select-none"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path
                  d="M8 13.5C8 13.5 2.5 9.8 2.5 5.8C2.5 3.9 4 2.5 5.8 2.5C6.9 2.5 7.6 3.1 8 3.9C8.4 3.1 9.1 2.5 10.2 2.5C12 2.5 13.5 3.9 13.5 5.8C13.5 9.8 8 13.5 8 13.5Z"
                  fill="#FF8FA3"
                />
              </svg>
              {tapStreak >= 3 && (
                <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                  <path
                    d="M6 0.5L7.3 4.7L11.5 6L7.3 7.3L6 11.5L4.7 7.3L0.5 6L4.7 4.7L6 0.5Z"
                    fill="#FFD699"
                  />
                </svg>
              )}
            </motion.div>
          )}
        </AnimatePresence>
    </>
  );
};
