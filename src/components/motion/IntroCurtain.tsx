import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useSiteContent } from '../../context/SiteContentContext';
import { useEffectiveReducedMotion } from '../../hooks/useEffectiveReducedMotion';

const INTRO_STORAGE_KEY = 'sri_intro_seen_v1';

export function IntroCurtain() {
  const { hotelConfig } = useSiteContent();
  const reduceMotion = useEffectiveReducedMotion();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (reduceMotion) {
      setVisible(false);
      return;
    }

    try {
      if (window.sessionStorage.getItem(INTRO_STORAGE_KEY) === '1') {
        return;
      }
      window.sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
    } catch {
      return;
    }

    setVisible(true);

    const dismissTimer = window.setTimeout(() => {
      setVisible(false);
    }, 1050);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setVisible(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(dismissTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [reduceMotion]);

  if (reduceMotion) {
    return null;
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="sri-intro-curtain"
          initial={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => setVisible(false)}
          role="presentation"
          aria-hidden="true"
          className="fixed inset-0 z-[70] bg-[#16201D] text-[#FCFAF6] flex items-center justify-center px-6 cursor-pointer select-none"
        >
          <div className="flex flex-col items-center text-center max-w-md">
            <motion.img
              src={hotelConfig.brandLogo}
              alt=""
              width={64}
              height={64}
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.44, ease: [0.22, 1, 0.36, 1] }}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-sm shadow-xl ring-1 ring-[#A88A5C]/40"
            />

            <motion.div
              initial={{ scaleX: 0, opacity: 0.5 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={{ duration: 0.58, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="w-32 h-[1px] bg-gradient-to-r from-transparent via-[#D6BE96] to-transparent origin-center my-5"
            />

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.44, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="font-display text-lg sm:text-xl tracking-wide text-[#FCFAF6]"
            >
              {hotelConfig.name}
            </motion.p>

            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="font-accent italic text-sm sm:text-base text-[#D6BE96] mt-1"
            >
              {hotelConfig.subtitle}
            </motion.p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
