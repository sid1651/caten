import { AnimatePresence, motion } from 'framer-motion';
import type { GameStateView } from '@catan/shared';
import { DiceOverlay } from '../../three/Dice3D';
import { useGame } from '../../stores/gameStore';

const PHASE_LABEL: Record<GameStateView['phase'], string> = {
  'setup-settlement': 'Place a settlement',
  'setup-road': 'Place a road',
  roll: 'Roll the dice',
  discard: 'Discarding cards',
  'robber-move': 'Moving the robber',
  'robber-steal': 'Choosing a victim',
  main: 'Build · Trade · Play',
};

export function TurnBanner({ game }: { game: GameStateView }): JSX.Element {
  const rolling = useGame((s) => s.rollingDice);
  const current = game.players.find((p) => p.playerId === game.currentPlayerId);
  const isMe = game.currentPlayerId === game.me.playerId;

  return (
    <div className="pointer-events-none flex flex-col items-center gap-2">
      <motion.div layout className="glass pointer-events-auto flex items-center gap-3 rounded-2xl px-4 py-2 sm:gap-4 sm:px-5">
        <span className="text-xs text-slate-500">Turn {Math.max(1, game.turnNumber)}</span>
        <span className="h-4 w-px bg-white/10" />
        <span className="flex items-center gap-2 text-sm font-semibold" style={{ color: isMe ? '#dfc178' : undefined }}>
          {isMe ? 'Your turn' : `${current?.username ?? '…'}'s turn`}
        </span>
        <span className="h-4 w-px bg-white/10" />
        <span className="text-xs text-slate-400">{PHASE_LABEL[game.phase]}</span>
        {game.dice && !rolling && (
          <>
            <span className="h-4 w-px bg-white/10" />
            <span className="flex items-center gap-1" title="Last roll">
              <DiePip v={game.dice.d1} />
              <DiePip v={game.dice.d2} />
            </span>
          </>
        )}
      </motion.div>

      <AnimatePresence>
        {rolling && (
          <motion.div
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.85 }}
            className="pointer-events-none h-32 w-56"
          >
            <DiceOverlay d1={rolling.d1} d2={rolling.d2} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DiePip({ v }: { v: number }): JSX.Element {
  const grid: Record<number, number[]> = {
    1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8],
  };
  return (
    <span className="grid h-6 w-6 grid-cols-3 place-items-center rounded-md bg-slate-100 p-0.5">
      {Array.from({ length: 9 }).map((_, i) => (
        <span key={i} className={`h-1 w-1 rounded-full ${grid[v]?.includes(i) ? 'bg-night-900' : 'bg-transparent'}`} />
      ))}
    </span>
  );
}
