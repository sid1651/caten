import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate, useParams } from 'react-router-dom';
import type { PlayerColor } from '@catan/shared';
import { BoardScene } from '../three/BoardScene';
import { BoardStage } from '../three/BoardStage';
import { ActivityFeed } from '../components/game/ActivityFeed';
import { ActionBar, BuildMenu, HandPanel } from '../components/game/HandAndActions';
import { DevCardsModal, DiscardModal, StealModal, StealNote } from '../components/game/Modals';
import { PlayerPanels } from '../components/game/PlayerPanels';
import { TradePanel } from '../components/game/TradePanel';
import { TurnBanner } from '../components/game/TurnBanner';
import { VictoryOverlay } from '../components/game/VictoryOverlay';
import { HexLogo } from './Landing';
import { useAuth } from '../stores/authStore';
import { useGame } from '../stores/gameStore';
import { sound } from '../utils/sound';

export function GamePage(): JSX.Element {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const session = useAuth((s) => s.session);
  const game = useGame((s) => s.game);
  const room = useGame((s) => s.room);
  const connected = useGame((s) => s.connected);
  const matchResult = useGame((s) => s.matchResult);
  const buildMode = useGame((s) => s.buildMode);
  const setBuildMode = useGame((s) => s.setBuildMode);
  const focusTileId = useGame((s) => s.focusTileId);
  const rollingDice = useGame((s) => s.rollingDice);
  const { joinRoom, placeSettlement, placeRoad, buildCity, moveRobber } = useGame();
  const tradeOpen = useGame((s) => s.tradeOpen);
  const setTradeOpen = useGame((s) => s.setTradeOpen);
  const [devOpen, setDevOpen] = useState(false);
  const [muted, setMuted] = useState(sound.muted);
  const [rejoinFailed, setRejoinFailed] = useState(false);

  // Rejoin after refresh: the server restores our seat and private hand
  useEffect(() => {
    if (!session) {
      navigate('/', { replace: true });
      return;
    }
    if (!room && code && connected && !rejoinFailed) {
      joinRoom(code).catch(() => setRejoinFailed(true));
    }
  }, [session, room, code, connected, joinRoom, navigate, rejoinFailed]);

  const view = game && game.roomCode === code ? game : null;

  const colors = useMemo(() => {
    const map: Record<string, PlayerColor> = {};
    for (const p of view?.players ?? []) map[p.playerId] = p.color;
    return map;
  }, [view?.players]);

  if (rejoinFailed) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
        <HexLogo className="h-12 w-12 opacity-60" />
        <p className="font-display text-xl text-slate-300">This game is no longer available.</p>
        <button type="button" className="btn-gold" onClick={() => navigate('/')}>
          Back to Home
        </button>
      </div>
    );
  }

  if (!view) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="glass animate-pulse-slow rounded-2xl px-8 py-6 font-display text-slate-300">
          Sailing to the island…
        </div>
      </div>
    );
  }

  const me = view.me;
  const isMyTurn = view.currentPlayerId === me.playerId;
  const inSetup = view.status === 'setup';

  // What is currently clickable on the board?
  const legalVertices = inSetup && view.phase === 'setup-settlement' && isMyTurn
    ? view.legal.vertices
    : buildMode === 'settlement'
      ? view.legal.vertices
      : buildMode === 'city'
        ? view.legal.cityVertices
        : [];
  const legalEdges = inSetup || buildMode === 'road' || view.freeRoads > 0 ? view.legal.edges : [];
  const robberTiles = view.phase === 'robber-move' && isMyTurn ? view.legal.robberTiles : [];
  const myColor = colors[me.playerId] ?? 'white';

  const onVertexClick = (vertexId: string): void => {
    if (buildMode === 'city') void buildCity(vertexId).catch(() => undefined);
    else void placeSettlement(vertexId).catch(() => undefined);
  };

  return (
    <div className="relative h-full overflow-hidden">
      {/* 3D board */}
      <div className="absolute inset-0">
        <BoardStage
          focusTileId={focusTileId}
          interactive
          cinematic={view.status === 'finished'}
        >
          <BoardScene
            board={view.board}
            buildings={view.buildings}
            roads={view.roads}
            colors={colors}
            myColor={myColor}
            legalVertices={legalVertices}
            legalEdges={legalEdges}
            robberTiles={robberTiles}
            highlightToken={rollingDice ? null : (view.dice?.turnNumber === view.turnNumber ? view.dice?.total ?? null : null)}
            onVertexClick={onVertexClick}
            onEdgeClick={(eid) => void placeRoad(eid).catch(() => undefined)}
            onTileClick={(tid) => void moveRobber(tid).catch(() => undefined)}
          />
        </BoardStage>
      </div>

      {/* HUD */}
      <div className="pointer-events-none absolute inset-0 flex flex-col">
        {/* Top row */}
        <div className="flex items-start justify-between gap-3 p-3 sm:p-4">
          <div className="pointer-events-auto flex items-center gap-2">
            <div className="glass flex items-center gap-2 rounded-xl px-3 py-2">
              <HexLogo className="h-5 w-5" />
              <span className="hidden font-display text-sm font-semibold gold-text md:block">{view.roomCode}</span>
            </div>
            <button
              type="button"
              className="glass flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-slate-400 transition-colors hover:text-gold-400"
              onClick={() => {
                sound.setMuted(!muted);
                setMuted(!muted);
              }}
              aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
              title={muted ? 'Unmute' : 'Mute'}
            >
              {muted ? (
                <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
                  <path d="M16.5 12a4.5 4.5 0 00-2.5-4v2.2l2.4 2.4c.06-.2.1-.4.1-.6zm2.5 0c0 .9-.2 1.8-.5 2.6l1.5 1.5A8.8 8.8 0 0021 12a9 9 0 00-7-8.8v2.1A7 7 0 0119 12zM4.3 3L3 4.3 7.7 9H3v6h4l5 5v-6.7l4.3 4.3a7 7 0 01-2.3 1.3v2.1a9 9 0 003.7-1.9l2 2L21 19.7 4.3 3zM12 4L9.9 6.1 12 8.2V4z" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
                  <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 00-2.5-4v8a4.5 4.5 0 002.5-4zM14 3.2v2.1a7 7 0 010 13.4v2.1a9 9 0 000-17.6z" />
                </svg>
              )}
            </button>
            {!connected && (
              <span className="glass rounded-xl border-red-400/40 px-3 py-2 text-xs font-semibold text-red-300">
                Reconnecting…
              </span>
            )}
          </div>

          <TurnBanner game={view} />

          <ActivityFeed game={view} />
        </div>

        {/* Left column: players */}
        <div className="flex-1 overflow-hidden px-3 sm:px-4">
          <div className="hidden sm:block">
            <PlayerPanels game={view} />
          </div>
        </div>

        {/* Mobile players strip */}
        <div className="pointer-events-auto flex gap-2 overflow-x-auto px-3 pb-1 scrollbar-thin sm:hidden">
          {view.players.map((p) => (
            <div
              key={p.playerId}
              className={`glass flex shrink-0 items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs ${
                view.currentPlayerId === p.playerId ? 'border-gold-400/60 shadow-glow' : ''
              }`}
            >
              <span>{p.avatar}</span>
              <span className="font-semibold text-slate-200">{p.username}</span>
              <span className="text-slate-500">{p.resourceCount}🂠</span>
              <span className="font-bold gold-text">{p.victoryPoints}VP</span>
            </div>
          ))}
        </div>

        {/* Setup guidance */}
        <AnimatePresence>
          {inSetup && isMyTurn && (
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none mx-auto mb-2 rounded-full bg-gold-500/90 px-5 py-1.5 text-center text-sm font-bold text-night-950 shadow-glow"
            >
              {view.phase === 'setup-settlement'
                ? 'Choose a glowing corner for your settlement'
                : 'Now connect a road to it'}
            </motion.p>
          )}
          {view.phase === 'robber-move' && isMyTurn && (
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none mx-auto mb-2 rounded-full bg-red-500/90 px-5 py-1.5 text-center text-sm font-bold text-white shadow-lg"
            >
              Move the robber to a highlighted tile
            </motion.p>
          )}
          {view.freeRoads > 0 && isMyTurn && (
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none mx-auto mb-2 rounded-full bg-gold-500/90 px-5 py-1.5 text-center text-sm font-bold text-night-950 shadow-glow"
            >
              Road Building: {view.freeRoads} free road{view.freeRoads > 1 ? 's' : ''} to place
            </motion.p>
          )}
        </AnimatePresence>

        {/* Bottom row */}
        <div className="flex items-end justify-between gap-3 p-3 sm:p-4">
          <div className="hidden md:block">{view.status === 'playing' && <BuildMenu game={view} />}</div>
          <div className="min-w-0 flex-1">
            <HandPanel game={view} />
          </div>
          <ActionBar game={view} onOpenTrade={() => setTradeOpen(true)} onOpenDev={() => setDevOpen(true)} />
        </div>

        {/* Mobile build menu */}
        {view.status === 'playing' && (
          <div className="pointer-events-auto px-3 pb-3 md:hidden">
            <BuildMenu game={view} />
          </div>
        )}
      </div>

      {/* Overlays */}
      <StealNote />
      <TradePanel game={view} open={tradeOpen} onClose={() => setTradeOpen(false)} />
      <DevCardsModal game={view} open={devOpen} onClose={() => setDevOpen(false)} />
      <DiscardModal game={view} />
      <StealModal game={view} />
      {matchResult && view.status === 'finished' && <VictoryOverlay game={view} result={matchResult} />}

      {/* Cancel build mode with Escape */}
      <EscapeHandler onEscape={() => setBuildMode(null)} />
    </div>
  );
}

function EscapeHandler({ onEscape }: { onEscape: () => void }): null {
  useEffect(() => {
    const h = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onEscape();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onEscape]);
  return null;
}
