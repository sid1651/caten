import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../stores/authStore';

// The board finishes assembling near the end of the 5s clip; the title card
// fades in just before that so the reveal lands on the completed island.
const TITLE_AT_SECONDS = 3.4;
const HOLD_AFTER_END_MS = 1500;

/**
 * Cinematic intro: plays the board-assembly film every time the landing page
 * loads, then fades into the hero underneath.
 */
export function IntroSplash(): JSX.Element | null {
  const session = useAuth((s) => s.session);
  const [active, setActive] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [showTitle, setShowTitle] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const doneRef = useRef(false);

  const dismiss = useCallback((): void => {
    if (doneRef.current) return;
    doneRef.current = true;
    setActive(false);
  }, []);

  // If playback never starts (slow network, unsupported codec), get out of
  // the way instead of holding the player on a black screen.
  useEffect(() => {
    if (!active) return;
    const guard = window.setTimeout(() => {
      const v = videoRef.current;
      if (!v || v.currentTime === 0) dismiss();
    }, 4000);
    return () => window.clearTimeout(guard);
  }, [active, dismiss]);

  // Keep the page from scrolling behind the film.
  useEffect(() => {
    if (!active) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [active]);

  if (!active && !doneRef.current) return null;

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key="intro"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black"
          exit={{ opacity: 0, transition: { duration: 0.9, ease: 'easeInOut' } }}
        >
          <motion.video
            ref={videoRef}
            src="/intro.mp4"
            className="h-full w-full object-contain"
            muted
            playsInline
            autoPlay
            preload="auto"
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1.1, ease: 'easeOut' }}
            onError={dismiss}
            onTimeUpdate={(e) => {
              if (!showTitle && e.currentTarget.currentTime >= TITLE_AT_SECONDS) setShowTitle(true);
            }}
            onEnded={() => {
              setShowTitle(true);
              window.setTimeout(dismiss, HOLD_AFTER_END_MS);
            }}
          />

          {/* Soft vignette so the film sits in the page's night palette */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-night-950/70 via-transparent to-night-950/80" />

          {/* Title card revealed as the island completes */}
          <motion.div
            initial={{ opacity: 0, y: 26 }}
            animate={showTitle ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.9, ease: 'easeOut' }}
            className="pointer-events-none absolute inset-x-0 bottom-[14%] px-4 text-center"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.45em] text-gold-400/90 text-shadow">
              {session ? `Welcome back, ${session.username}` : 'The island awaits'}
            </p>
            <h1 className="mt-3 font-display text-4xl font-bold tracking-wide text-shadow sm:text-6xl">
              <span className="gold-text">SETTLERS 3D</span>
            </h1>
          </motion.div>

          <button
            type="button"
            onClick={dismiss}
            className="absolute bottom-6 right-6 cursor-pointer rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-slate-300 backdrop-blur transition-colors duration-200 hover:border-white/30 hover:text-white"
          >
            Skip
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
