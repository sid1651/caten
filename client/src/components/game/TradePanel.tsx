import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RESOURCE_LABEL, RESOURCE_TYPES, emptyResources } from '@catan/shared';
import type { GameStateView, ResourceBundle, ResourceType, TradeOffer } from '@catan/shared';
import { ResourceCard, Stepper } from '../ui/primitives';
import { useGame } from '../../stores/gameStore';

const total = (b: ResourceBundle): number => RESOURCE_TYPES.reduce((s, r) => s + b[r], 0);

function BundleEditor({
  title,
  bundle,
  onChange,
  max,
}: {
  title: string;
  bundle: ResourceBundle;
  onChange: (b: ResourceBundle) => void;
  max?: ResourceBundle;
}): JSX.Element {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="mb-4 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">{title}</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {RESOURCE_TYPES.map((r) => (
          <div key={r} className="flex flex-col items-center gap-3 rounded-xl border border-white/[0.06] bg-night-900/25 p-2.5">
            <ResourceCard type={r} small selected={bundle[r] > 0} />
            <Stepper
              value={bundle[r]}
              min={0}
              max={max ? max[r] : 19}
              onChange={(v) => onChange({ ...bundle, [r]: v })}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function TradeSummary({ trade, game }: { trade: TradeOffer; game: GameStateView }): JSX.Element {
  const from = game.players.find((p) => p.playerId === trade.fromPlayerId);
  return (
    <div>
      <p className="text-xs text-slate-400">
        <span className="font-semibold text-slate-200">{from?.username}</span> offers
        {trade.toPlayerId === null
          ? ' (to everyone)'
          : trade.toPlayerId === game.me.playerId
            ? ' (to you)'
            : ` (to ${game.players.find((p) => p.playerId === trade.toPlayerId)?.username})`}
        :
      </p>
      <div className="mt-2 flex items-center gap-3">
        <div className="flex gap-1">
          {RESOURCE_TYPES.filter((r) => trade.give[r] > 0).map((r) => (
            <ResourceCard key={r} type={r} count={trade.give[r]} small />
          ))}
        </div>
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 shrink-0 text-gold-400">
          <path d="M7 4l-5 5 5 5v-3h8V8H7V4zm10 16l5-5-5-5v3H9v3h8v4z" />
        </svg>
        <div className="flex gap-1">
          {RESOURCE_TYPES.filter((r) => trade.want[r] > 0).map((r) => (
            <ResourceCard key={r} type={r} count={trade.want[r]} small />
          ))}
        </div>
      </div>
    </div>
  );
}

export function TradePanel({ game, open, onClose }: { game: GameStateView; open: boolean; onClose: () => void }): JSX.Element {
  const { createTrade, acceptTrade, rejectTrade, cancelTrade, counterTrade, bankTrade, counterOf, setTradeOpen } = useGame();
  const [tab, setTab] = useState<'players' | 'bank'>('players');
  const [give, setGive] = useState<ResourceBundle>(emptyResources());
  const [want, setWant] = useState<ResourceBundle>(emptyResources());
  const [target, setTarget] = useState<string | null>(null);
  const [bankGive, setBankGive] = useState<ResourceType>('wood');
  const [bankWant, setBankWant] = useState<ResourceType>('brick');
  const [counterTargetId, setCounterTargetId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isMyTurn = game.currentPlayerId === game.me.playerId;
  const canCreate = isMyTurn && game.phase === 'main';
  const opponents = game.players.filter((p) => p.playerId !== game.me.playerId);

  // Prefill when countering an incoming offer: I give what they want
  useEffect(() => {
    if (counterOf) {
      setGive({ ...counterOf.want });
      setWant({ ...counterOf.give });
      setCounterTargetId(counterOf.id);
      setTab('players');
    }
  }, [counterOf]);

  const incoming = useMemo(
    () =>
      game.trades.filter(
        (t) =>
          t.status === 'offered' &&
          t.fromPlayerId !== game.me.playerId &&
          (t.toPlayerId === null || t.toPlayerId === game.me.playerId),
      ),
    [game.trades, game.me.playerId],
  );
  const outgoing = useMemo(
    () => game.trades.filter((t) => t.status === 'offered' && t.fromPlayerId === game.me.playerId),
    [game.trades, game.me.playerId],
  );

  const ratio = game.me.tradeRatios[bankGive];
  const bankDisabledReason = !isMyTurn
    ? 'Bank trades are only available on your turn.'
    : game.phase !== 'main'
      ? 'Roll the dice first, then trade during your main phase.'
      : bankGive === bankWant
        ? 'Choose two different resources.'
        : game.me.resources[bankGive] < ratio
          ? `You need ${ratio} ${RESOURCE_LABEL[bankGive]} to make this trade.`
          : null;
  const submit = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    try {
      if (counterTargetId) {
        await counterTrade(counterTargetId, give, want);
      } else {
        await createTrade(give, want, target);
      }
      setGive(emptyResources());
      setWant(emptyResources());
      setCounterTargetId(null);
      setTradeOpen(true, null);
    } catch {
      /* toast shown */
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ x: '105%' }}
          animate={{ x: 0 }}
          exit={{ x: '105%' }}
          transition={{ type: 'spring', stiffness: 300, damping: 32 }}
          className="glass pointer-events-auto fixed bottom-0 right-0 top-0 z-40 flex w-full max-w-2xl flex-col gap-5 overflow-y-auto rounded-l-3xl p-5 scrollbar-thin sm:p-7"
          aria-label="Trading"
        >
          <header className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold gold-text">Trading Post</h2>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 text-slate-400 transition-colors hover:text-white"
              aria-label="Close trading"
            >
              ✕
            </button>
          </header>

          <div className="flex gap-2">
            {(['players', 'bank'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`flex-1 cursor-pointer rounded-xl border px-4 py-2 text-sm font-semibold capitalize transition-all ${
                  tab === t ? 'border-gold-400 bg-gold-500/10 text-gold-300' : 'border-white/10 text-slate-400 hover:border-white/25'
                }`}
              >
                {t === 'players' ? 'Players' : 'Bank & Ports'}
              </button>
            ))}
          </div>

          {tab === 'players' && (
            <>
              {/* Incoming offers */}
              {incoming.length > 0 && (
                <section className="space-y-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Incoming offers</p>
                  {incoming.map((t) => (
                    <motion.div
                      key={t.id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="rounded-2xl border border-gold-500/30 bg-gold-500/5 p-3 shadow-glow"
                    >
                      <TradeSummary trade={t} game={game} />
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          className="btn-gold flex-1 py-1.5 text-xs"
                          onClick={() => void acceptTrade(t.id).catch(() => undefined)}
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          className="btn-ghost flex-1 py-1.5 text-xs"
                          onClick={() => {
                            setTradeOpen(true, t);
                          }}
                        >
                          Counter
                        </button>
                        <button
                          type="button"
                          className="btn-danger flex-1 py-1.5 text-xs"
                          onClick={() => void rejectTrade(t.id).catch(() => undefined)}
                        >
                          Reject
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </section>
              )}

              {/* Outgoing offers */}
              {outgoing.length > 0 && (
                <section className="space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Your open offers</p>
                  {outgoing.map((t) => (
                    <div key={t.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                      <TradeSummary trade={t} game={game} />
                      <button
                        type="button"
                        className="btn-danger mt-2 w-full py-1.5 text-xs"
                        onClick={() => void cancelTrade(t.id).catch(() => undefined)}
                      >
                        Cancel offer
                      </button>
                    </div>
                  ))}
                </section>
              )}

              {/* Offer builder */}
              <section className="space-y-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
                  {counterTargetId ? 'Counter offer' : 'New offer'}
                </p>
                {!canCreate && !counterTargetId && (
                  <p className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-slate-500">
                    You can open new offers during the build phase of your turn. Incoming offers can be
                    answered at any time.
                  </p>
                )}
                <BundleEditor title="You give" bundle={give} onChange={setGive} max={game.me.resources} />
                <BundleEditor title="You request" bundle={want} onChange={setWant} />

                {!counterTargetId && (
                  <div>
                    <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Send to</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setTarget(null)}
                        className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                          target === null ? 'border-gold-400 bg-gold-500/10 text-gold-300' : 'border-white/10 text-slate-400'
                        }`}
                      >
                        Everyone
                      </button>
                      {opponents.map((p) => (
                        <button
                          key={p.playerId}
                          type="button"
                          onClick={() => setTarget(p.playerId)}
                          className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                            target === p.playerId ? 'border-gold-400 bg-gold-500/10 text-gold-300' : 'border-white/10 text-slate-400'
                          }`}
                        >
                          {p.avatar} {p.username}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex gap-2">
                  {counterTargetId && (
                    <button
                      type="button"
                      className="btn-ghost flex-1 py-2.5"
                      onClick={() => {
                        setCounterTargetId(null);
                        setGive(emptyResources());
                        setWant(emptyResources());
                        setTradeOpen(true, null);
                      }}
                    >
                      Discard
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-gold flex-1 py-2.5"
                    disabled={
                      busy ||
                      total(give) === 0 ||
                      total(want) === 0 ||
                      (!canCreate && !counterTargetId)
                    }
                    onClick={() => void submit()}
                  >
                    {counterTargetId ? 'Send Counter Offer' : 'Send Offer'}
                  </button>
                </div>
              </section>
            </>
          )}

          {tab === 'bank' && (
            <section className="space-y-4">
              <p className="text-xs leading-relaxed text-slate-400">
                The bank always trades at <span className="font-semibold text-slate-200">4:1</span>. Settlements on
                harbors improve your rate to 3:1 or 2:1 — your best rate is applied automatically.
              </p>
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
                  You give ({ratio}:1)
                </p>
                <div className="grid grid-cols-5 gap-1.5">
                  {RESOURCE_TYPES.map((r) => (
                    <div key={r} className="flex flex-col items-center gap-1">
                      <ResourceCard
                        type={r}
                        small
                        selected={bankGive === r}
                        count={game.me.resources[r]}
                        onClick={() => setBankGive(r)}
                      />
                      <span className="text-[9px] text-slate-500">{game.me.tradeRatios[r]}:1</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">You receive</p>
                <div className="grid grid-cols-5 gap-1.5">
                  {RESOURCE_TYPES.map((r) => (
                    <ResourceCard key={r} type={r} small selected={bankWant === r} onClick={() => setBankWant(r)} />
                  ))}
                </div>
              </div>
              {bankDisabledReason && (
                <p className="rounded-xl border border-amber-300/15 bg-amber-300/10 px-3 py-2 text-xs text-amber-100">
                  {bankDisabledReason}
                </p>
              )}
              <button
                type="button"
                className="btn-gold w-full py-2.5"
                disabled={!!bankDisabledReason}
                onClick={() => void bankTrade(bankGive, bankWant).catch(() => undefined)}
              >
                Trade {ratio} {RESOURCE_LABEL[bankGive]} → 1 {RESOURCE_LABEL[bankWant]}
              </button>
            </section>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
