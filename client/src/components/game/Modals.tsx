import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { DEV_CARD_LABEL, RESOURCE_TYPES, emptyResources } from '@catan/shared';
import type { DevCardType, GameStateView, ResourceBundle, ResourceType } from '@catan/shared';
import { Modal, ResourceCard, Stepper } from '../ui/primitives';
import { useGame } from '../../stores/gameStore';
import { PLAYER_COLOR_HEX } from '../../three/palette';

const total = (b: ResourceBundle): number => RESOURCE_TYPES.reduce((s, r) => s + b[r], 0);

/** Forced discard after a 7 — cannot be dismissed */
export function DiscardModal({ game }: { game: GameStateView }): JSX.Element {
  const required = game.pendingDiscards[game.me.playerId] ?? 0;
  const discard = useGame((s) => s.discard);
  const [sel, setSel] = useState<ResourceBundle>(emptyResources());
  const open = game.phase === 'discard' && required > 0;

  useEffect(() => {
    if (!open) setSel(emptyResources());
  }, [open]);

  const count = total(sel);
  return (
    <Modal open={open} wide>
      <h3 className="font-display text-xl font-semibold text-red-300">The Robber Strikes!</h3>
      <p className="mt-1 text-sm text-slate-400">
        You have {Object.values(game.me.resources).reduce((a, b) => a + b, 0)} cards — you must discard exactly{' '}
        <span className="font-bold text-slate-100">{required}</span>.
      </p>
      <div className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-5">
        {RESOURCE_TYPES.map((r) => (
          <div key={r} className="flex flex-col items-center gap-2">
            <ResourceCard type={r} count={game.me.resources[r]} small selected={sel[r] > 0} />
            <Stepper
              value={sel[r]}
              min={0}
              max={game.me.resources[r]}
              onChange={(v) => setSel({ ...sel, [r]: v })}
            />
          </div>
        ))}
      </div>
      <div className="mt-5 flex items-center justify-between">
        <span className={`text-sm font-bold ${count === required ? 'text-emerald-400' : 'text-slate-400'}`}>
          {count} / {required} selected
        </span>
        <button
          type="button"
          className="btn-gold px-8"
          disabled={count !== required}
          onClick={() => void discard(sel).catch(() => undefined)}
        >
          Discard
        </button>
      </div>
    </Modal>
  );
}

/** Pick a victim adjacent to the robber */
export function StealModal({ game }: { game: GameStateView }): JSX.Element {
  const steal = useGame((s) => s.steal);
  const open =
    game.phase === 'robber-steal' &&
    game.currentPlayerId === game.me.playerId &&
    game.legal.stealTargets.length > 0;
  return (
    <Modal open={open}>
      <h3 className="font-display text-xl font-semibold text-slate-100">Choose a victim</h3>
      <p className="mt-1 text-sm text-slate-400">Steal one random card from a player on the robbed tile.</p>
      <div className="mt-4 space-y-2">
        {game.legal.stealTargets.map((pid) => {
          const p = game.players.find((pl) => pl.playerId === pid)!;
          return (
            <button
              key={pid}
              type="button"
              className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 transition-all hover:border-gold-400/50 hover:bg-gold-500/5"
              onClick={() => void steal(pid).catch(() => undefined)}
            >
              <span className="text-xl">{p.avatar}</span>
              <span className="flex-1 text-left">
                <span className="block text-sm font-semibold" style={{ color: PLAYER_COLOR_HEX[p.color] }}>
                  {p.username}
                </span>
                <span className="text-xs text-slate-500">{p.resourceCount} cards in hand</span>
              </span>
              <span className="text-slate-500">→</span>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

const DEV_META: Record<DevCardType, { icon: string; body: string }> = {
  knight: { icon: '⚔️', body: 'Move the robber and steal a card from an adjacent player.' },
  roadBuilding: { icon: '🛤️', body: 'Place two roads for free.' },
  yearOfPlenty: { icon: '🌾', body: 'Take any two resources from the bank.' },
  monopoly: { icon: '💰', body: 'All players give you every card of one resource.' },
  victoryPoint: { icon: '👑', body: 'One hidden victory point. Counts automatically.' },
};

export function DevCardsModal({ game, open, onClose }: { game: GameStateView; open: boolean; onClose: () => void }): JSX.Element {
  const playDevCard = useGame((s) => s.playDevCard);
  const [pick, setPick] = useState<DevCardType | null>(null);
  const [choices, setChoices] = useState<ResourceType[]>([]);
  const isMyTurn = game.currentPlayerId === game.me.playerId;

  const playable = (t: DevCardType): boolean =>
    isMyTurn &&
    !game.devCardPlayedThisTurn &&
    t !== 'victoryPoint' &&
    (t === 'knight' ? ['roll', 'main'].includes(game.phase) : game.phase === 'main') &&
    game.me.devCards.some((c) => c.type === t && c.boughtOnTurn < game.turnNumber);

  const grouped = (['knight', 'roadBuilding', 'yearOfPlenty', 'monopoly', 'victoryPoint'] as DevCardType[])
    .map((t) => ({ type: t, cards: game.me.devCards.filter((c) => c.type === t) }))
    .filter((g) => g.cards.length > 0);

  const play = async (t: DevCardType): Promise<void> => {
    try {
      if (t === 'knight') await playDevCard({ type: 'knight' });
      else if (t === 'roadBuilding') await playDevCard({ type: 'roadBuilding' });
      else if (t === 'yearOfPlenty' && choices.length === 2) {
        await playDevCard({ type: 'yearOfPlenty', resources: [choices[0], choices[1]] });
      } else if (t === 'monopoly' && choices.length === 1) {
        await playDevCard({ type: 'monopoly', resource: choices[0] });
      } else return;
      setPick(null);
      setChoices([]);
      onClose();
    } catch {
      /* toast shown */
    }
  };

  return (
    <Modal open={open} onClose={onClose} wide>
      <h3 className="font-display text-xl font-semibold gold-text">Development Cards</h3>
      <p className="mt-1 text-xs text-slate-500">
        One card per turn · cards bought this turn are sealed until your next turn.
      </p>
      {grouped.length === 0 && (
        <p className="mt-6 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-slate-500">
          No development cards yet. Buy one for 1 sheep + 1 wheat + 1 ore.
        </p>
      )}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {grouped.map(({ type, cards }) => {
          const sealed = cards.every((c) => c.boughtOnTurn >= game.turnNumber);
          return (
            <motion.div
              key={type}
              layout
              className={`relative overflow-hidden rounded-2xl border p-4 ${
                playable(type) ? 'border-gold-500/40 bg-gradient-to-b from-gold-500/10 to-transparent' : 'border-white/10 bg-white/[0.03]'
              }`}
            >
              <div className="flex items-start gap-3">
                <span className="text-3xl" aria-hidden>
                  {DEV_META[type].icon}
                </span>
                <div className="flex-1">
                  <p className="font-display text-sm font-semibold text-slate-100">
                    {DEV_CARD_LABEL[type]} {cards.length > 1 && <span className="text-gold-400">×{cards.length}</span>}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">{DEV_META[type].body}</p>
                  {type === 'victoryPoint' && (
                    <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-gold-500/80">
                      Hidden from other players
                    </p>
                  )}
                </div>
              </div>
              {type !== 'victoryPoint' && (
                <div className="mt-3">
                  {pick === type && (type === 'yearOfPlenty' || type === 'monopoly') ? (
                    <div>
                      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {type === 'yearOfPlenty' ? `Pick two resources (${choices.length}/2)` : 'Pick a resource to monopolize'}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {RESOURCE_TYPES.map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() =>
                              setChoices((cs) => {
                                if (type === 'monopoly') return [r];
                                return cs.length >= 2 ? [r] : [...cs, r];
                              })
                            }
                            className={`cursor-pointer rounded-lg border px-2 py-1 text-xs capitalize ${
                              choices.includes(r) ? 'border-gold-400 bg-gold-500/15 text-gold-300' : 'border-white/10 text-slate-400'
                            }`}
                          >
                            {r} {type === 'yearOfPlenty' && choices.filter((c) => c === r).length > 1 ? '×2' : ''}
                          </button>
                        ))}
                      </div>
                      <div className="mt-2 flex gap-2">
                        <button type="button" className="btn-ghost flex-1 py-1 text-xs" onClick={() => { setPick(null); setChoices([]); }}>
                          Back
                        </button>
                        <button
                          type="button"
                          className="btn-gold flex-1 py-1 text-xs"
                          disabled={type === 'yearOfPlenty' ? choices.length !== 2 : choices.length !== 1}
                          onClick={() => void play(type)}
                        >
                          Confirm
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn-gold w-full py-1.5 text-xs"
                      disabled={!playable(type)}
                      title={sealed ? 'Bought this turn — playable next turn' : undefined}
                      onClick={() => {
                        if (type === 'yearOfPlenty' || type === 'monopoly') {
                          setPick(type);
                          setChoices([]);
                        } else {
                          void play(type);
                        }
                      }}
                    >
                      {sealed ? 'Sealed until next turn' : 'Play'}
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          );
        })}
      </div>
    </Modal>
  );
}

/** Private steal notification */
export function StealNote(): JSX.Element {
  const note = useGame((s) => s.stealNote);
  return (
    <AnimatePresence>
      {note && (
        <motion.div
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="glass pointer-events-none fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-xl border-gold-500/40 px-5 py-2.5 text-sm font-semibold text-gold-300 shadow-glow"
        >
          🦹 {note}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
