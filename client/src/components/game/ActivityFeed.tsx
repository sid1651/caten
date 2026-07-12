import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { GameStateView } from '@catan/shared';
import { PLAYER_COLOR_HEX } from '../../three/palette';

export function ActivityFeed({ game }: { game: GameStateView }): JSX.Element {
  const [open, setOpen] = useState(window.innerWidth > 900);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [game.log.length, open]);

  return (
    <div className="pointer-events-auto flex flex-col items-end gap-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="glass flex cursor-pointer items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-300 transition-colors hover:text-gold-400"
        aria-expanded={open}
      >
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
          <path d="M4 5h16v2H4V5zm0 6h16v2H4v-2zm0 6h10v2H4v-2z" />
        </svg>
        Activity
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            ref={listRef}
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 30 }}
            className="glass max-h-64 w-64 overflow-y-auto rounded-2xl p-2.5 scrollbar-thin sm:w-72"
          >
            {game.log.length === 0 && <li className="p-2 text-xs text-slate-500">The island awaits…</li>}
            {game.log.map((entry) => (
              <li key={entry.id} className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-xs leading-relaxed hover:bg-white/[0.03]">
                <span aria-hidden>{entry.icon}</span>
                <span
                  className="text-slate-300"
                  style={entry.color ? { color: `${PLAYER_COLOR_HEX[entry.color]}dd` } : undefined}
                >
                  {entry.text}
                </span>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
