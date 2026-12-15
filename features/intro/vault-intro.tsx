'use client';

import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

const SESSION_KEY = 'vault_intro_seen';

export function VaultIntro() {
  const [visible, setVisible] = useState(false);

  const dismiss = useCallback(() => {
    setVisible(false);
    try {
      window.sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const alreadySeen = window.sessionStorage.getItem(SESSION_KEY) === '1';

      if (reducedMotion || alreadySeen) {
        if (!alreadySeen) {
          window.sessionStorage.setItem(SESSION_KEY, '1');
        }
        return;
      }

      setVisible(true);
      const timer = window.setTimeout(() => {
        dismiss();
      }, 2400);

      return () => window.clearTimeout(timer);
    } catch {
      return;
    }
  }, [dismiss]);

  useEffect(() => {
    if (!visible) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        dismiss();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, dismiss]);

  return (
    <AnimatePresence>
      {visible ? (
        <motion.div
          role="dialog"
          aria-label="VAULT brand introduction"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#070709] px-6 text-[#f5f0e8]"
        >
          {/* GPU-only transform & opacity cinematic sequence */}
          <div className="flex flex-col items-center text-center">
            <motion.div
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              className="mb-6 flex h-16 w-16 items-center justify-center rounded-full border border-[#d4b88c]/50"
            >
              <span className="font-editorial text-2xl tracking-widest text-[#d4b88c]">V</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="font-editorial text-5xl font-medium tracking-[0.28em] text-[#f5f0e8] sm:text-7xl"
            >
              VAULT
            </motion.h1>

            <motion.div
              initial={{ opacity: 0, scaleX: 0 }}
              animate={{ opacity: 1, scaleX: 1 }}
              transition={{ duration: 0.7, delay: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="my-5 h-px w-32 origin-center bg-[#d4b88c]/60"
            />

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="text-xs tracking-[0.34em] text-[#bab3a6] uppercase"
            >
              Private Family Atelier
            </motion.p>
          </div>

          <motion.button
            type="button"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.2 }}
            onClick={dismiss}
            className="mt-14 cursor-pointer rounded-full border border-white/15 px-5 py-2 text-xs tracking-[0.2em] text-[#bab3a6] uppercase transition-colors hover:border-[#d4b88c]/60 hover:text-[#f5f0e8] focus-visible:ring-2 focus-visible:ring-[#d4b88c] focus-visible:outline-none"
          >
            Skip Intro
          </motion.button>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
