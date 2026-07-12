import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate, useParams } from 'react-router-dom';
import { PLAYER_COLORS } from '@catan/shared';
import type { PlayerColor } from '@catan/shared';
import { HexLogo } from './Landing';
import { ColorDot } from '../components/ui/primitives';
import { useAuth } from '../stores/authStore';
import { useGame } from '../stores/gameStore';
import { toast } from '../stores/toastStore';

export function LobbyPage(): JSX.Element {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const session = useAuth((s) => s.session);
  const { room, connected, joinRoom, leaveRoom, selectColor, setReady, startGame } = useGame();
  const [copied, setCopied] = useState(false);
  const [joinFailed, setJoinFailed] = useState(false);

  // Rejoin on refresh/direct navigation
  useEffect(() => {
    if (!session) {
      navigate('/', { replace: true });
      return;
    }
    if (!room && code && connected && !joinFailed) {
      joinRoom(code).catch(() => setJoinFailed(true));
    }
  }, [session, room, code, connected, joinRoom, navigate, joinFailed]);

  const me = room?.players.find((p) => p.playerId === session?.userId);
  const isHost = room?.hostId === session?.userId;
  const availableColors: PlayerColor[] = PLAYER_COLORS.slice(0, room?.mode === 3 ? 3 : 4);
  const allReady = !!room && room.players.length === room.mode && room.players.every((p) => p.isReady);

  const copyCode = async (): Promise<void> => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast('info', `Room code: ${room.roomCode}`);
    }
  };

  if (joinFailed) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 px-4 text-center">
        <HexLogo className="h-12 w-12 opacity-60" />
        <h1 className="font-display text-2xl text-slate-200">That room is unavailable</h1>
        <p className="text-sm text-slate-400">It may have finished, filled up, or never existed.</p>
        <button type="button" className="btn-gold" onClick={() => navigate('/')}>
          Back to Home
        </button>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="glass animate-pulse-slow rounded-2xl px-8 py-6 font-display text-slate-300">
          Entering the harbor…
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-full max-w-3xl flex-col px-4 py-8 sm:px-6">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <HexLogo className="h-7 w-7" />
          <span className="font-display text-lg font-semibold gold-text">SETTLERS 3D</span>
        </div>
        <div className={`flex items-center gap-2 text-xs ${connected ? 'text-emerald-400' : 'text-red-400'}`}>
          <span className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-red-400'}`} />
          {connected ? 'Connected' : 'Reconnecting…'}
        </div>
      </header>

      <motion.main
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass mt-8 flex-1 rounded-3xl p-6 sm:p-8"
      >
        <div className="flex flex-col items-center gap-2 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400">
            {room.mode}-player room · waiting for settlers
          </p>
          <button
            type="button"
            onClick={copyCode}
            className="group flex cursor-pointer items-center gap-3 rounded-2xl border border-gold-500/30 bg-night-800/70 px-6 py-3 transition-colors hover:border-gold-400/60"
            aria-label="Copy room code"
          >
            <span className="font-display text-3xl font-bold tracking-[0.35em] gold-text sm:text-4xl">
              {room.roomCode}
            </span>
            <span className="text-slate-400 transition-colors group-hover:text-gold-400">
              {copied ? (
                <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 text-emerald-400">
                  <path d="M9 16.2l-3.5-3.6L4 14.1 9 19 20 8l-1.4-1.4L9 16.2z" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
                  <path d="M16 1H4a2 2 0 00-2 2v14h2V3h12V1zm3 4H8a2 2 0 00-2 2v14a2 2 0 002 2h11a2 2 0 002-2V7a2 2 0 00-2-2zm0 16H8V7h11v14z" />
                </svg>
              )}
            </span>
          </button>
          <p className="text-xs text-slate-500">{copied ? 'Copied to clipboard!' : 'Click to copy and share with friends'}</p>
        </div>

        {/* Players */}
        <ul className="mt-8 space-y-3">
          {Array.from({ length: room.mode }).map((_, i) => {
            const p = room.players[i];
            if (!p) {
              return (
                <li
                  key={`empty-${i}`}
                  className="flex items-center gap-4 rounded-2xl border border-dashed border-white/10 px-5 py-4 text-sm text-slate-500"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-white/15 text-lg">
                    ?
                  </span>
                  Waiting for player {i + 1}…
                </li>
              );
            }
            return (
              <motion.li
                key={p.playerId}
                initial={{ opacity: 0, x: -14 }}
                animate={{ opacity: 1, x: 0 }}
                className={`flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3.5 sm:gap-4 sm:px-5 ${
                  p.isReady ? 'border-emerald-400/30 bg-emerald-500/5' : 'border-white/10 bg-white/[0.03]'
                }`}
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-night-700 text-xl">
                  {p.avatar}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate font-semibold text-slate-100">
                    {p.username}
                    {p.playerId === session?.userId && <span className="text-xs font-normal text-slate-500">(you)</span>}
                    {p.isHost && (
                      <span className="rounded-full bg-gold-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold-400">
                        Host
                      </span>
                    )}
                  </p>
                  <p className="flex items-center gap-1.5 text-xs text-slate-400">
                    {p.color ? (
                      <>
                        <ColorDot color={p.color} size={10} /> {p.color}
                      </>
                    ) : (
                      'picking color…'
                    )}
                    <span className={`ml-2 inline-block h-1.5 w-1.5 rounded-full ${p.isConnected ? 'bg-emerald-400' : 'bg-red-400'}`} />
                    <span className="text-slate-500">{p.isConnected ? 'online' : 'offline'}</span>
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    p.isReady ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 text-slate-400'
                  }`}
                >
                  {p.isReady ? 'Ready' : 'Waiting'}
                </span>
              </motion.li>
            );
          })}
        </ul>

        {/* Color picker */}
        <div className="mt-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Your color</p>
          <div className="mt-2 flex gap-3">
            {availableColors.map((c) => {
              const takenBy = room.players.find((p) => p.color === c && p.playerId !== session?.userId);
              const mine = me?.color === c;
              return (
                <button
                  key={c}
                  type="button"
                  disabled={!!takenBy || me?.isReady}
                  onClick={() => void selectColor(c).catch(() => undefined)}
                  className={`relative h-11 w-11 cursor-pointer rounded-full transition-all duration-200 disabled:cursor-not-allowed ${
                    mine ? 'ring-2 ring-gold-400 ring-offset-2 ring-offset-night-900' : 'hover:scale-110'
                  } ${takenBy ? 'opacity-30' : ''}`}
                  style={{ backgroundColor: { red: '#d84a45', blue: '#3f7fd2', orange: '#ef9427', white: '#e8e4da' }[c] }}
                  aria-label={`Select ${c}`}
                  title={takenBy ? `Taken by ${takenBy.username}` : c}
                />
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            className={`flex-1 py-3 ${me?.isReady ? 'btn-ghost' : 'btn-gold'}`}
            onClick={() => void setReady(!me?.isReady).catch(() => undefined)}
          >
            {me?.isReady ? 'Not Ready' : "I'm Ready"}
          </button>
          {isHost && (
            <button
              type="button"
              className="btn-gold flex-1 py-3"
              disabled={!allReady}
              onClick={() => void startGame().catch(() => undefined)}
              title={allReady ? 'Start the game' : `Need ${room.mode} ready players`}
            >
              {allReady ? '⚔ Start Game' : `Waiting ${room.players.filter((p) => p.isReady).length}/${room.mode} ready`}
            </button>
          )}
          <button
            type="button"
            className="btn-danger sm:w-auto"
            onClick={() => {
              void leaveRoom().catch(() => undefined);
              navigate('/');
            }}
          >
            Leave
          </button>
        </div>
      </motion.main>
    </div>
  );
}
