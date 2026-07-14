import { motion } from 'framer-motion';
import type { GameStateView, PublicPlayerView } from '@catan/shared';
import { PLAYER_COLOR_HEX } from '../../three/palette';
import { useGame } from '../../stores/gameStore';

function StatIcon({ d, label, value, highlight = false }: { d: string; label: string; value: number; highlight?: boolean }): JSX.Element {
  return (
    <span className={`flex items-center gap-1 ${highlight ? 'text-gold-400' : 'text-slate-400'}`} title={label}>
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5">
        <path d={d} />
      </svg>
      <span className="text-xs font-semibold tabular-nums">{value}</span>
    </span>
  );
}

const ICONS = {
  cards: 'M4 4h12a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2zm4 2H4v12h12v-2H8a2 2 0 01-2-2V6zm2-2v10h10V6a2 2 0 00-2-2h-8z',
  dev: 'M12 2l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4L4.2 7.7l5.4-.8L12 2z',
  knight: 'M6 20h12v2H6v-2zm6-18l4 4-1 7H9L8 6l4-4zm-2 13h4l2 3H8l2-3z',
  vp: 'M5 16L3 5l5.5 4L12 3l3.5 6L21 5l-2 11H5zm0 2h14v2H5v-2z',
};

function PlayerCard({
  p,
  isCurrent,
  isMe,
  flightBundle,
}: {
  p: PublicPlayerView;
  isCurrent: boolean;
  isMe: boolean;
  flightBundle?: string;
}): JSX.Element {
  const color = PLAYER_COLOR_HEX[p.color];
  return (
    <motion.div
      layout
      className={`glass relative w-44 rounded-2xl p-3 transition-shadow duration-300 sm:w-52 ${
        isCurrent ? 'shadow-glow' : ''
      }`}
      style={isCurrent ? { borderColor: `${color}88` } : undefined}
    >
      {isCurrent && (
        <motion.span
          layoutId="turn-marker"
          className="absolute -left-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-gold-500 text-[10px] font-black text-night-950 shadow-glow"
          title="Current turn"
        >
          ▶
        </motion.span>
      )}
      <div className="flex items-center gap-2.5">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg ring-2"
          style={{ backgroundColor: `${color}22`, boxShadow: `inset 0 0 0 2px ${color}` } as React.CSSProperties}
        >
          {p.avatar}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-100">
            {p.username}
            {isMe && <span className="ml-1 text-[10px] font-normal text-slate-500">(you)</span>}
          </p>
          <p className="flex items-center gap-1 text-[10px] text-slate-500">
            <span className={`inline-block h-1.5 w-1.5 rounded-full ${p.isConnected ? 'bg-emerald-400' : 'bg-red-400'}`} />
            {p.isConnected ? 'online' : 'offline'} · {p.color}
          </p>
        </div>
        <span className="ml-auto flex flex-col items-center rounded-xl bg-white/5 px-2 py-1">
          <span className="font-display text-lg font-bold leading-none gold-text">{p.victoryPoints}</span>
          <span className="text-[9px] uppercase tracking-wide text-slate-500">VP</span>
        </span>
      </div>
      <div className="mt-2 flex items-center justify-between border-t border-white/5 pt-2">
        <StatIcon d={ICONS.cards} label="Resource cards" value={p.resourceCount} />
        <StatIcon d={ICONS.dev} label="Development cards" value={p.devCardCount} />
        <StatIcon d={ICONS.knight} label="Knights played" value={p.playedKnights} />
      </div>
      {flightBundle && (
        <motion.span
          initial={{ opacity: 0, y: 26, scale: 0.7 }}
          animate={{ opacity: [0, 1, 1, 0], y: [-2, -14, -20, -26] }}
          transition={{ duration: 2 }}
          className="pointer-events-none absolute -top-2 right-3 rounded-full bg-emerald-500/90 px-2 py-0.5 text-xs font-bold text-white shadow-lg"
        >
          {flightBundle}
        </motion.span>
      )}
    </motion.div>
  );
}

export function PlayerPanels({ game }: { game: GameStateView }): JSX.Element {
  const flights = useGame((s) => s.flights);
  const bundleFor = (pid: string): string | undefined => {
    const fs = flights.filter((f) => f.playerId === pid);
    if (fs.length === 0) return undefined;
    const latest = fs[fs.length - 1];
    const parts = Object.entries(latest.bundle)
      .filter(([, n]) => n > 0)
      .map(([r, n]) => `+${n} ${r}`);
    return parts.join('  ') || undefined;
  };

  return (
    <div className="pointer-events-auto flex w-fit flex-col gap-2.5">
      {game.players.map((p) => (
        <PlayerCard
          key={p.playerId}
          p={p}
          isCurrent={game.currentPlayerId === p.playerId && game.status !== 'finished'}
          isMe={p.playerId === game.me.playerId}
          flightBundle={bundleFor(p.playerId)}
        />
      ))}
    </div>
  );
}

export const ACHIEVEMENT_ICONS = ICONS;
