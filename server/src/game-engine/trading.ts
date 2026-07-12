import { RESOURCE_TYPES } from '@catan/shared';
import type { GameState, ResourceBundle, ResourceType, TradeOffer } from '@catan/shared';
import { GameError } from './errors';
import { canAfford, describeBundle, isSubset, subtractResources, addResources, totalOf } from './resources';
import type { Effect } from './state';
import { assertCurrentPlayer, assertPhase, assertPlaying, currentPlayer, getPlayer, pushLog } from './state';

let tradeCounter = 0;
const nextTradeId = (state: GameState): string => `trade_${state.turnNumber}_${++tradeCounter}`;

function validateBundles(give: ResourceBundle, want: ResourceBundle): void {
  if (totalOf(give) === 0 || totalOf(want) === 0) {
    throw new GameError('TRADE_INVALID', 'A trade must offer and request at least one card');
  }
  if (RESOURCE_TYPES.some((r) => give[r] > 0 && want[r] > 0)) {
    throw new GameError('TRADE_INVALID', 'You cannot trade a resource for the same resource');
  }
}

export function createTrade(
  state: GameState,
  playerId: string,
  give: ResourceBundle,
  want: ResourceBundle,
  toPlayerId: string | null,
): { effects: Effect[]; tradeId: string } {
  assertPlaying(state);
  if (state.status !== 'playing') throw new GameError('INVALID_GAME_PHASE', 'Game not in progress');
  assertPhase(state, 'main');
  const p = assertCurrentPlayer(state, playerId);
  validateBundles(give, want);
  if (!isSubset(give, p.resources)) {
    throw new GameError('INSUFFICIENT_RESOURCES', 'You do not own the cards you are offering');
  }
  if (toPlayerId !== null) {
    const target = getPlayer(state, toPlayerId);
    if (target.playerId === playerId) throw new GameError('TRADE_INVALID', 'You cannot trade with yourself');
  }
  const openOffers = state.trades.filter((t) => t.status === 'offered' && t.fromPlayerId === playerId);
  if (openOffers.length >= 5) {
    throw new GameError('TRADE_INVALID', 'Too many open offers — cancel one first');
  }
  const trade: TradeOffer = {
    id: nextTradeId(state),
    fromPlayerId: playerId,
    toPlayerId,
    give: { ...give },
    want: { ...want },
    status: 'offered',
    rejectedBy: [],
    createdAtTurn: state.turnNumber,
  };
  state.trades.push(trade);
  pushLog(state, '🤝', `${p.username} offered a trade: ${describeBundle(give)} for ${describeBundle(want)}`, p.color);
  return { effects: [{ type: 'tradeReceived', trade }], tradeId: trade.id };
}

function getOpenTrade(state: GameState, tradeId: string): TradeOffer {
  const trade = state.trades.find((t) => t.id === tradeId);
  if (!trade) throw new GameError('TRADE_EXPIRED', 'That trade no longer exists');
  if (trade.status !== 'offered') {
    throw new GameError('TRADE_EXPIRED', `That trade was already ${trade.status}`);
  }
  return trade;
}

/** A trade is always executed between the offer creator and the acceptor. */
export function acceptTrade(state: GameState, playerId: string, tradeId: string): Effect[] {
  assertPlaying(state);
  assertPhase(state, 'main');
  const trade = getOpenTrade(state, tradeId);
  if (playerId === trade.fromPlayerId) throw new GameError('TRADE_INVALID', 'You cannot accept your own offer');
  if (trade.toPlayerId !== null && trade.toPlayerId !== playerId) {
    throw new GameError('TRADE_INVALID', 'That offer was not addressed to you');
  }
  // Either side of the trade must involve the current player (official rule)
  const current = currentPlayer(state).playerId;
  if (trade.fromPlayerId !== current && playerId !== current) {
    throw new GameError('TRADE_INVALID', 'Trades must involve the active player');
  }
  const from = getPlayer(state, trade.fromPlayerId);
  const to = getPlayer(state, playerId);

  // Re-validate both hands at completion time — cards may have moved since the offer
  if (!isSubset(trade.give, from.resources)) {
    trade.status = 'expired';
    throw new GameError('TRADE_EXPIRED', 'The offering player no longer has those cards');
  }
  if (!isSubset(trade.want, to.resources)) {
    throw new GameError('INSUFFICIENT_RESOURCES', 'You no longer have the requested cards');
  }

  subtractResources(from.resources, trade.give);
  addResources(to.resources, trade.give);
  subtractResources(to.resources, trade.want);
  addResources(from.resources, trade.want);
  trade.status = 'completed';
  trade.toPlayerId = playerId;
  from.stats.tradesCompleted++;
  to.stats.tradesCompleted++;

  // Close remaining copies of open offers from this creator for the same cards
  pushLog(state, '✅', `${to.username} accepted ${from.username}'s trade`, to.color);
  return [];
}

export function rejectTrade(state: GameState, playerId: string, tradeId: string): Effect[] {
  assertPlaying(state);
  const trade = getOpenTrade(state, tradeId);
  const p = getPlayer(state, playerId);
  if (trade.toPlayerId === playerId) {
    trade.status = 'rejected';
  } else if (trade.toPlayerId === null && playerId !== trade.fromPlayerId) {
    if (!trade.rejectedBy.includes(playerId)) trade.rejectedBy.push(playerId);
    const others = state.players.filter((pl) => pl.playerId !== trade.fromPlayerId);
    if (others.every((pl) => trade.rejectedBy.includes(pl.playerId))) trade.status = 'rejected';
  } else {
    throw new GameError('TRADE_INVALID', 'You cannot reject that trade');
  }
  pushLog(state, '❌', `${p.username} declined a trade`, p.color);
  return [];
}

export function counterTrade(
  state: GameState,
  playerId: string,
  tradeId: string,
  give: ResourceBundle,
  want: ResourceBundle,
): { effects: Effect[]; tradeId: string } {
  assertPlaying(state);
  assertPhase(state, 'main');
  const original = getOpenTrade(state, tradeId);
  if (playerId === original.fromPlayerId) {
    throw new GameError('TRADE_INVALID', 'You cannot counter your own offer');
  }
  if (original.toPlayerId !== null && original.toPlayerId !== playerId) {
    throw new GameError('TRADE_INVALID', 'That offer was not addressed to you');
  }
  const p = getPlayer(state, playerId);
  validateBundles(give, want);
  if (!isSubset(give, p.resources)) {
    throw new GameError('INSUFFICIENT_RESOURCES', 'You do not own the cards you are offering');
  }
  original.status = 'countered';
  const counter: TradeOffer = {
    id: nextTradeId(state),
    fromPlayerId: playerId,
    toPlayerId: original.fromPlayerId,
    give: { ...give },
    want: { ...want },
    status: 'offered',
    rejectedBy: [],
    counterOfId: original.id,
    createdAtTurn: state.turnNumber,
  };
  state.trades.push(counter);
  pushLog(state, '🔁', `${p.username} sent a counter offer`, p.color);
  return { effects: [{ type: 'tradeReceived', trade: counter }], tradeId: counter.id };
}

export function cancelTrade(state: GameState, playerId: string, tradeId: string): Effect[] {
  assertPlaying(state);
  const trade = getOpenTrade(state, tradeId);
  if (trade.fromPlayerId !== playerId) {
    throw new GameError('TRADE_INVALID', 'Only the offer creator can cancel it');
  }
  trade.status = 'cancelled';
  return [];
}

// --- Bank / maritime trade ------------------------------------------------------

/** Best ratio per resource for a player, considering their harbors */
export function tradeRatios(state: GameState, playerId: string): ResourceBundle {
  const ratios: ResourceBundle = { wood: 4, brick: 4, sheep: 4, wheat: 4, ore: 4 };
  const ownVertices = new Set(
    state.buildings.filter((b) => b.playerId === playerId).map((b) => b.vertexId),
  );
  for (const harbor of state.board.harbors) {
    if (!harbor.vertexIds.some((v) => ownVertices.has(v))) continue;
    if (harbor.type === 'generic') {
      for (const r of RESOURCE_TYPES) ratios[r] = Math.min(ratios[r], 3);
    } else {
      ratios[harbor.type] = Math.min(ratios[harbor.type], 2);
    }
  }
  return ratios;
}

export function bankTrade(
  state: GameState,
  playerId: string,
  give: ResourceType,
  want: ResourceType,
): Effect[] {
  assertPlaying(state);
  if (state.status !== 'playing') throw new GameError('INVALID_GAME_PHASE', 'Game not in progress');
  assertPhase(state, 'main');
  const p = assertCurrentPlayer(state, playerId);
  if (give === want) throw new GameError('TRADE_INVALID', 'Choose two different resources');
  const ratio = tradeRatios(state, playerId)[give];
  if (!canAfford(p.resources, { [give]: ratio })) {
    throw new GameError('INSUFFICIENT_RESOURCES', `You need ${ratio} ${give} for that trade`);
  }
  p.resources[give] -= ratio;
  p.resources[want] += 1;
  p.stats.tradesCompleted++;
  pushLog(state, '🏦', `${p.username} traded ${ratio} ${give} for 1 ${want} with the bank`, p.color);
  return [];
}
