import { motion } from 'framer-motion';
import { BUILDING_COSTS, RESOURCE_TYPES } from '@catan/shared';
import type { GameStateView, ResourceType } from '@catan/shared';
import { ResourceCard } from '../ui/primitives';
import { useGame } from '../../stores/gameStore';

/** Bottom-center: the player's grouped hand */
export function HandPanel({ game }: { game: GameStateView }): JSX.Element {
  const owned = RESOURCE_TYPES.filter((r) => game.me.resources[r] > 0);
  return (
    <div className="pointer-events-auto flex items-end justify-center gap-2 sm:gap-3">
      {owned.length === 0 && (
        <div className="glass-soft rounded-xl px-4 py-2 text-xs text-slate-500">No resource cards — roll or trade!</div>
      )}
      {owned.map((r) => (
        <motion.div key={r} layout initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
          <ResourceCard type={r} count={game.me.resources[r]} />
        </motion.div>
      ))}
    </div>
  );
}

function CostRow({ cost }: { cost: Partial<Record<ResourceType, number>> }): JSX.Element {
  const short: Record<ResourceType, string> = { wood: 'W', brick: 'B', sheep: 'S', wheat: 'Wh', ore: 'O' };
  const colors: Record<ResourceType, string> = {
    wood: '#4c9762', brick: '#c26a3d', sheep: '#8fce6a', wheat: '#e5c35b', ore: '#9aa4b2',
  };
  return (
    <span className="flex items-center gap-1">
      {Object.entries(cost).map(([r, n]) => (
        <span
          key={r}
          className="flex h-4 items-center rounded px-1 text-[9px] font-bold text-night-950"
          style={{ backgroundColor: colors[r as ResourceType] }}
          title={`${n} ${r}`}
        >
          {n}{short[r as ResourceType]}
        </span>
      ))}
    </span>
  );
}

/** Bottom-left build menu */
export function BuildMenu({ game }: { game: GameStateView }): JSX.Element {
  const buildMode = useGame((s) => s.buildMode);
  const setBuildMode = useGame((s) => s.setBuildMode);
  const buyDevCard = useGame((s) => s.buyDevCard);
  const isMyTurn = game.currentPlayerId === game.me.playerId;
  const inMain = game.phase === 'main' && isMyTurn && game.status === 'playing';

  const items = [
    {
      key: 'road' as const,
      label: 'Road',
      cost: BUILDING_COSTS.road,
      enabled: inMain && game.legal.edges.length > 0,
      count: game.players.find((p) => p.playerId === game.me.playerId)?.stock.roads ?? 0,
      icon: 'M4 19l6-14h2l-4 14H4zm8 0l6-14h2l-4 14h-4z',
    },
    {
      key: 'settlement' as const,
      label: 'Settlement',
      cost: BUILDING_COSTS.settlement,
      enabled: inMain && game.legal.vertices.length > 0,
      count: game.players.find((p) => p.playerId === game.me.playerId)?.stock.settlements ?? 0,
      icon: 'M12 3l8 7h-2v9h-5v-5h-2v5H6v-9H4l8-7z',
    },
    {
      key: 'city' as const,
      label: 'City',
      cost: BUILDING_COSTS.city,
      enabled: inMain && game.legal.cityVertices.length > 0,
      count: game.players.find((p) => p.playerId === game.me.playerId)?.stock.cities ?? 0,
      icon: 'M3 21V9l5-4 4 3V5l6-3v19h-4v-4h-3v4H3zm3-2h2v-2H6v2zm0-4h2v-2H6v2zm10 2h2v-2h-2v2zm0-4h2v-2h-2v2z',
    },
  ];

  return (
    <div className="pointer-events-auto glass flex flex-col gap-1.5 rounded-2xl p-2.5">
      <p className="px-1 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Build</p>
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          disabled={!item.enabled}
          onClick={() => setBuildMode(buildMode === item.key ? null : item.key)}
          className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-35 ${
            buildMode === item.key
              ? 'border-gold-400 bg-gold-500/15 shadow-glow'
              : 'border-white/10 bg-white/[0.03] hover:border-white/25'
          }`}
          title={item.enabled ? `Build a ${item.label.toLowerCase()}` : 'Not available right now'}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 text-gold-400">
            <path d={item.icon} />
          </svg>
          <span className="flex-1">
            <span className="block text-xs font-semibold text-slate-200">
              {item.label} <span className="text-slate-500">×{item.count}</span>
            </span>
            <CostRow cost={item.cost} />
          </span>
        </button>
      ))}
      <button
        type="button"
        disabled={!inMain || !game.legal.canBuyDevCard}
        onClick={() => void buyDevCard().catch(() => undefined)}
        className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-left transition-all duration-150 hover:border-white/25 disabled:cursor-not-allowed disabled:opacity-35"
        title="Buy a development card"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 text-gold-400">
          <path d="M12 2l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4L4.2 7.7l5.4-.8L12 2z" />
        </svg>
        <span className="flex-1">
          <span className="block text-xs font-semibold text-slate-200">
            Dev Card <span className="text-slate-500">({game.devDeckCount} left)</span>
          </span>
          <CostRow cost={BUILDING_COSTS.devCard} />
        </span>
      </button>
      {buildMode && (
        <button type="button" className="btn-ghost mt-1 py-1.5 text-xs" onClick={() => setBuildMode(null)}>
          Cancel placement
        </button>
      )}
    </div>
  );
}

/** Bottom-right action bar */
export function ActionBar({
  game,
  onOpenTrade,
  onOpenDev,
}: {
  game: GameStateView;
  onOpenTrade: () => void;
  onOpenDev: () => void;
}): JSX.Element {
  const rollDice = useGame((s) => s.rollDice);
  const endTurn = useGame((s) => s.endTurn);
  const rolling = useGame((s) => s.rollingDice);
  const isMyTurn = game.currentPlayerId === game.me.playerId;
  const openIncoming = game.trades.filter(
    (t) =>
      t.status === 'offered' &&
      t.fromPlayerId !== game.me.playerId &&
      (t.toPlayerId === null || t.toPlayerId === game.me.playerId),
  ).length;

  return (
    <div className="pointer-events-auto flex flex-col items-end gap-2">
      {isMyTurn && game.legal.canRoll && (
        <motion.button
          type="button"
          initial={{ scale: 0.9 }}
          animate={{ scale: [1, 1.05, 1] }}
          transition={{ repeat: Infinity, duration: 1.6 }}
          className="btn-gold w-full px-6 py-3 text-base"
          disabled={!!rolling}
          onClick={() => void rollDice().catch(() => undefined)}
        >
          🎲 Roll Dice
        </motion.button>
      )}
      <div className="glass flex flex-col gap-1.5 rounded-2xl p-2.5">
        <button
          type="button"
          className="btn-ghost relative justify-start px-4 py-2 text-xs"
          onClick={onOpenTrade}
          disabled={game.status !== 'playing'}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 text-gold-400">
            <path d="M7 4l-5 5 5 5v-3h8V8H7V4zm10 16l5-5-5-5v3H9v3h8v4z" />
          </svg>
          Trade
          {openIncoming > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
              {openIncoming}
            </span>
          )}
        </button>
        <button
          type="button"
          className="btn-ghost justify-start px-4 py-2 text-xs"
          onClick={onOpenDev}
          disabled={game.status !== 'playing'}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 text-gold-400">
            <path d="M12 2l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4L4.2 7.7l5.4-.8L12 2z" />
          </svg>
          Dev Cards ({game.me.devCards.length})
        </button>
        <button
          type="button"
          className={`justify-start px-4 py-2 text-xs ${game.legal.canEndTurn ? 'btn-gold' : 'btn-ghost'}`}
          disabled={!isMyTurn || !game.legal.canEndTurn}
          onClick={() => void endTurn().catch(() => undefined)}
        >
          End Turn ⏭
        </button>
      </div>
    </div>
  );
}
