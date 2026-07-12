import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import type { GameStateView, MatchResult } from '@catan/shared';
import { PLAYER_COLOR_HEX } from '../../three/palette';
import { useGame } from '../../stores/gameStore';

function Confetti(): JSX.Element {
  const pieces = useMemo(
    () =>
      Array.from({ length: 90 }, (_, i) => ({
        id: i,
        x: Math.random() * 100,
        delay: Math.random() * 2.2,
        duration: 3 + Math.random() * 2.5,
        size: 5 + Math.random() * 7,
        color: ['#cfa84e', '#e2504c', '#3b82d6', '#f59e2b', '#e8e4da', '#7cb356'][i % 6],
        rotate: Math.random() * 720 - 360,
      })),
    [],
  );
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          initial={{ y: '-8vh', x: 0, rotate: 0, opacity: 1 }}
          animate={{ y: '110vh', rotate: p.rotate, opacity: [1, 1, 0.7] }}
          transition={{ duration: p.duration, delay: p.delay, repeat: Infinity, ease: 'linear' }}
          className="absolute rounded-sm"
          style={{ left: `${p.x}%`, width: p.size, height: p.size * 0.5, backgroundColor: p.color }}
        />
      ))}
    </div>
  );
}

export function VictoryOverlay({ game, result }: { game: GameStateView; result: MatchResult }): JSX.Element {
  const navigate = useNavigate();
  const { setReady, leaveRoom, clearRoom } = useGame();
  const winner = result.players.find((p) => p.playerId === result.winnerId);
  const isMe = result.winnerId === game.me.playerId;
  const minutes = Math.floor(result.durationMs / 60000);
  const seconds = Math.floor((result.durationMs % 60000) / 1000);
  const sorted = [...result.players].sort((a, b) => b.victoryPoints - a.victoryPoints);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-night-950/85 p-4 backdrop-blur-md"
    >
      <Confetti />
      <motion.div
        initial={{ scale: 0.85, y: 40, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 200, damping: 24, delay: 0.3 }}
        className="glass relative w-full max-w-2xl rounded-3xl p-8 text-center"
      >
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.7 }}
          className="text-xs font-bold uppercase tracking-[0.4em] text-gold-500"
        >
          Victory
        </motion.p>
        <motion.h1
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.85 }}
          className="mt-2 font-display text-4xl font-bold sm:text-5xl"
          style={{ color: winner ? PLAYER_COLOR_HEX[winner.color] : '#dfc178' }}
        >
          {isMe ? 'You conquered the island!' : `${winner?.username} wins!`}
        </motion.h1>
        <p className="mt-2 text-sm text-slate-400">
          Match duration {minutes}m {seconds}s · {game.turnNumber} turns
        </p>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-500">
                <th className="py-2 pr-2">Player</th>
                <th className="px-2 text-center">VP</th>
                <th className="px-2 text-center">Roads</th>
                <th className="px-2 text-center">Settl.</th>
                <th className="px-2 text-center">Cities</th>
                <th className="px-2 text-center">Trades</th>
                <th className="px-2 text-center">Dev</th>
                <th className="px-2 text-center">Knights</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((p, i) => (
                <motion.tr
                  key={p.playerId}
                  initial={{ opacity: 0, x: -18 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 1 + i * 0.12 }}
                  className={`border-b border-white/5 ${p.playerId === result.winnerId ? 'bg-gold-500/10' : ''}`}
                >
                  <td className="flex items-center gap-2 py-2.5 pr-2 font-semibold" style={{ color: PLAYER_COLOR_HEX[p.color] }}>
                    {i === 0 ? '👑' : `${i + 1}.`} {p.username}
                  </td>
                  <td className="px-2 text-center font-display text-lg font-bold gold-text">{p.victoryPoints}</td>
                  <td className="px-2 text-center tabular-nums text-slate-300">{p.stats.roadsBuilt}</td>
                  <td className="px-2 text-center tabular-nums text-slate-300">{p.stats.settlementsBuilt}</td>
                  <td className="px-2 text-center tabular-nums text-slate-300">{p.stats.citiesBuilt}</td>
                  <td className="px-2 text-center tabular-nums text-slate-300">{p.stats.tradesCompleted}</td>
                  <td className="px-2 text-center tabular-nums text-slate-300">{p.stats.devCardsPlayed}</td>
                  <td className="px-2 text-center tabular-nums text-slate-300">{p.playedKnights}</td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <button
            type="button"
            className="btn-gold px-6 py-2.5"
            onClick={() => {
              // Re-ready flips the room back to lobby on the server
              void setReady(false).catch(() => undefined);
              navigate(`/lobby/${game.roomCode}`);
            }}
          >
            Play Again
          </button>
          <button
            type="button"
            className="btn-ghost px-6 py-2.5"
            onClick={() => {
              void setReady(false).catch(() => undefined);
              navigate(`/lobby/${game.roomCode}`);
            }}
          >
            Return to Lobby
          </button>
          <button
            type="button"
            className="btn-danger px-6 py-2.5"
            onClick={() => {
              void leaveRoom().catch(() => clearRoom());
              navigate('/');
            }}
          >
            Exit
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
