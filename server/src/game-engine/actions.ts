import {
  BUILDING_COSTS,
  DISCARD_THRESHOLD,
  TERRAIN_RESOURCE,
  VICTORY_POINTS_TO_WIN,
  emptyResources,
  getBoardGraph,
} from '@catan/shared';
import type { GameState, PlayerState, ResourceBundle } from '@catan/shared';
import { GameError } from './errors';
import {
  addResources,
  bundleToCards,
  canAfford,
  isSubset,
  subtractResources,
  totalOf,
} from './resources';
import {
  isLegalCity,
  isLegalRoad,
  isLegalSettlement,
  isLegalSetupRoad,
  isLegalSetupSettlement,
  lastSetupSettlement,
} from './placement';
import { recomputeLongestRoad, recomputeVictoryPoints } from './achievements';
import type { Effect } from './state';
import {
  assertCurrentPlayer,
  assertPhase,
  assertPlaying,
  currentPlayer,
  pushLog,
  setupOrder,
} from './state';

// ---------------------------------------------------------------------------
// Every action: validate → mutate → recompute derived state → return effects.
// The socket layer serializes calls per game, so mutations are race-free.
// ---------------------------------------------------------------------------

/** Total VPs including hidden VP dev cards (win condition uses this) */
export function totalVictoryPoints(state: GameState, p: PlayerState): number {
  return p.victoryPoints + p.devCards.filter((c) => c.type === 'victoryPoint').length;
}

export function checkVictory(state: GameState): Effect[] {
  const p = currentPlayer(state);
  if (state.status !== 'playing' && state.status !== 'setup') return [];
  if (state.status === 'playing' && totalVictoryPoints(state, p) >= VICTORY_POINTS_TO_WIN) {
    state.status = 'finished';
    state.winnerId = p.playerId;
    state.finishedAt = Date.now();
    state.phase = 'main';
    pushLog(state, '👑', `${p.username} wins the game with ${totalVictoryPoints(state, p)} victory points!`, p.color);
    return [{ type: 'finished' }];
  }
  return [];
}

function payCost(p: PlayerState, cost: Partial<ResourceBundle>): void {
  if (!canAfford(p.resources, cost)) {
    throw new GameError('INSUFFICIENT_RESOURCES', 'You do not have enough resources');
  }
  subtractResources(p.resources, cost);
}

// --- Setup phase -------------------------------------------------------------

export function placeSetupSettlement(state: GameState, playerId: string, vertexId: string): Effect[] {
  assertPlaying(state);
  if (state.status !== 'setup') throw new GameError('INVALID_GAME_PHASE', 'Not in setup');
  assertPhase(state, 'setup-settlement');
  const p = assertCurrentPlayer(state, playerId);
  if (!isLegalSetupSettlement(state, vertexId)) {
    throw new GameError('INVALID_PLACEMENT', 'That spot violates the distance rule or is occupied');
  }
  state.buildings.push({ vertexId, playerId, kind: 'settlement' });
  p.stock.settlements--;
  p.stats.settlementsBuilt++;
  state.phase = 'setup-road';

  const effects: Effect[] = [];
  // Second settlement grants starting resources from adjacent tiles
  if (state.setupIndex >= state.players.length) {
    const graph = getBoardGraph();
    const gained = emptyResources();
    for (const tid of graph.vertices.get(vertexId)!.tiles) {
      const tile = state.board.tiles.find((t) => t.id === tid)!;
      const res = TERRAIN_RESOURCE[tile.terrain];
      if (res) gained[res]++;
    }
    addResources(p.resources, gained);
    p.stats.resourcesGained += totalOf(gained);
    if (totalOf(gained) > 0) {
      effects.push({ type: 'distributed', byPlayer: { [playerId]: gained }, token: 0 });
    }
  }
  pushLog(state, '🏠', `${p.username} placed a settlement`, p.color);
  return effects;
}

export function placeSetupRoad(state: GameState, playerId: string, edgeId: string): Effect[] {
  assertPlaying(state);
  if (state.status !== 'setup') throw new GameError('INVALID_GAME_PHASE', 'Not in setup');
  assertPhase(state, 'setup-road');
  const p = assertCurrentPlayer(state, playerId);
  const settlement = lastSetupSettlement(state, playerId);
  if (!settlement || !isLegalSetupRoad(state, edgeId, settlement)) {
    throw new GameError('INVALID_PLACEMENT', 'The road must connect to your new settlement');
  }
  state.roads.push({ edgeId, playerId });
  p.stock.roads--;
  p.stats.roadsBuilt++;
  pushLog(state, '🪵', `${p.username} placed a road`, p.color);

  // Advance the snake draft
  state.setupIndex++;
  const order = setupOrder(state);
  if (state.setupIndex >= order.length) {
    state.status = 'playing';
    state.phase = 'roll';
    state.currentPlayerIndex = 0;
    state.turnNumber = 1;
    pushLog(state, '🎲', `Setup complete — ${currentPlayer(state).username} starts!`);
  } else {
    state.currentPlayerIndex = order[state.setupIndex];
    state.phase = 'setup-settlement';
  }
  recomputeVictoryPoints(state);
  return [];
}

// --- Dice & resource production ------------------------------------------------

export function rollDice(
  state: GameState,
  playerId: string,
  rng: () => number = Math.random,
): Effect[] {
  assertPlaying(state);
  if (state.status !== 'playing') throw new GameError('INVALID_GAME_PHASE', 'Game not in progress');
  assertPhase(state, 'roll');
  const p = assertCurrentPlayer(state, playerId);
  if (state.hasRolled) throw new GameError('INVALID_ACTION', 'You already rolled this turn');

  const d1 = 1 + Math.floor(rng() * 6);
  const d2 = 1 + Math.floor(rng() * 6);
  const total = d1 + d2;
  state.dice = { d1, d2, total, rolledBy: playerId, turnNumber: state.turnNumber };
  state.hasRolled = true;
  pushLog(state, '🎲', `${p.username} rolled ${total}`, p.color);

  const effects: Effect[] = [{ type: 'dice', dice: state.dice }];

  if (total === 7) {
    state.pendingDiscards = {};
    for (const pl of state.players) {
      const count = totalOf(pl.resources);
      if (count > DISCARD_THRESHOLD) {
        state.pendingDiscards[pl.playerId] = Math.floor(count / 2);
      }
    }
    if (Object.keys(state.pendingDiscards).length > 0) {
      state.phase = 'discard';
      pushLog(state, '🃏', `Players with more than ${DISCARD_THRESHOLD} cards must discard half`);
    } else {
      state.phase = 'robber-move';
    }
    return effects;
  }

  const byPlayer = distributeResources(state, total);
  state.phase = 'main';
  if (Object.keys(byPlayer).length > 0) {
    effects.push({ type: 'distributed', byPlayer, token: total });
  }
  return effects;
}

export function distributeResources(
  state: GameState,
  token: number,
): Record<string, ResourceBundle> {
  const graph = getBoardGraph();
  const byPlayer: Record<string, ResourceBundle> = {};
  for (const tile of state.board.tiles) {
    if (tile.token !== token || tile.id === state.board.robberTileId) continue;
    const res = TERRAIN_RESOURCE[tile.terrain];
    if (!res) continue;
    for (const vid of graph.tiles.get(tile.id)!.vertices) {
      const building = state.buildings.find((b) => b.vertexId === vid);
      if (!building) continue;
      const amount = building.kind === 'city' ? 2 : 1;
      const bundle = (byPlayer[building.playerId] ??= emptyResources());
      bundle[res] += amount;
    }
  }
  for (const [pid, bundle] of Object.entries(byPlayer)) {
    const p = state.players.find((pl) => pl.playerId === pid)!;
    addResources(p.resources, bundle);
    p.stats.resourcesGained += totalOf(bundle);
  }
  return byPlayer;
}

// --- Discard / robber ------------------------------------------------------------

export function discardCards(state: GameState, playerId: string, resources: ResourceBundle): Effect[] {
  assertPlaying(state);
  assertPhase(state, 'discard');
  const required = state.pendingDiscards[playerId];
  if (!required) throw new GameError('INVALID_ACTION', 'You have nothing to discard');
  const p = state.players.find((pl) => pl.playerId === playerId)!;
  if (totalOf(resources) !== required) {
    throw new GameError('INVALID_DISCARD_COUNT', `You must discard exactly ${required} cards`);
  }
  if (!isSubset(resources, p.resources)) {
    throw new GameError('INSUFFICIENT_RESOURCES', 'You do not own those cards');
  }
  subtractResources(p.resources, resources);
  delete state.pendingDiscards[playerId];
  pushLog(state, '🗑️', `${p.username} discarded ${required} cards`, p.color);
  if (Object.keys(state.pendingDiscards).length === 0) {
    state.phase = 'robber-move';
  }
  return [];
}

export function stealTargets(state: GameState, tileId: string): string[] {
  const graph = getBoardGraph();
  const tile = graph.tiles.get(tileId);
  if (!tile) return [];
  const current = currentPlayer(state).playerId;
  const ids = new Set<string>();
  for (const vid of tile.vertices) {
    const b = state.buildings.find((bl) => bl.vertexId === vid);
    if (!b || b.playerId === current) continue;
    const owner = state.players.find((p) => p.playerId === b.playerId)!;
    if (totalOf(owner.resources) > 0) ids.add(b.playerId);
  }
  return [...ids];
}

export function moveRobber(state: GameState, playerId: string, tileId: string): Effect[] {
  assertPlaying(state);
  assertPhase(state, 'robber-move');
  const p = assertCurrentPlayer(state, playerId);
  if (tileId === state.board.robberTileId) {
    throw new GameError('INVALID_PLACEMENT', 'The robber must move to a different tile');
  }
  if (!state.board.tiles.some((t) => t.id === tileId)) {
    throw new GameError('INVALID_PLACEMENT', 'Unknown tile');
  }
  state.board.robberTileId = tileId;
  pushLog(state, '🦹', `${p.username} moved the robber`, p.color);

  const targets = stealTargets(state, tileId);
  state.phase = targets.length > 0 ? 'robber-steal' : state.hasRolled ? 'main' : 'roll';
  return [];
}

export function stealResource(
  state: GameState,
  playerId: string,
  targetPlayerId: string,
  rng: () => number = Math.random,
): Effect[] {
  assertPlaying(state);
  assertPhase(state, 'robber-steal');
  const p = assertCurrentPlayer(state, playerId);
  const targets = stealTargets(state, state.board.robberTileId);
  if (!targets.includes(targetPlayerId)) {
    throw new GameError('INVALID_ACTION', 'That player cannot be robbed');
  }
  const target = state.players.find((pl) => pl.playerId === targetPlayerId)!;
  const cards = bundleToCards(target.resources);
  const stolen = cards[Math.floor(rng() * cards.length)];
  target.resources[stolen]--;
  p.resources[stolen]++;
  p.stats.resourcesGained++;
  pushLog(state, '🃏', `${p.username} stole 1 card from ${target.username}`, p.color);
  state.phase = state.hasRolled ? 'main' : 'roll';
  return [{ type: 'stolen', from: targetPlayerId, to: playerId, resource: stolen }];
}

// --- Building ----------------------------------------------------------------------

export function buildRoad(state: GameState, playerId: string, edgeId: string): Effect[] {
  assertPlaying(state);
  if (state.status !== 'playing') throw new GameError('INVALID_GAME_PHASE', 'Game not in progress');
  assertPhase(state, 'main');
  const p = assertCurrentPlayer(state, playerId);
  if (p.stock.roads <= 0) throw new GameError('INSUFFICIENT_STOCK', 'No road pieces left');
  if (!isLegalRoad(state, edgeId, playerId)) {
    throw new GameError('INVALID_PLACEMENT', 'That edge is not connected to your network');
  }
  if (state.freeRoads > 0) {
    state.freeRoads--;
  } else {
    payCost(p, BUILDING_COSTS.road);
  }
  state.roads.push({ edgeId, playerId });
  p.stock.roads--;
  p.stats.roadsBuilt++;
  pushLog(state, '🪵', `${p.username} built a road`, p.color);
  recomputeLongestRoad(state);
  recomputeVictoryPoints(state);
  return checkVictory(state);
}

export function buildSettlement(state: GameState, playerId: string, vertexId: string): Effect[] {
  assertPlaying(state);
  if (state.status !== 'playing') throw new GameError('INVALID_GAME_PHASE', 'Game not in progress');
  assertPhase(state, 'main');
  const p = assertCurrentPlayer(state, playerId);
  if (p.stock.settlements <= 0) throw new GameError('INSUFFICIENT_STOCK', 'No settlement pieces left');
  if (!isLegalSettlement(state, vertexId, playerId)) {
    throw new GameError('INVALID_PLACEMENT', 'Settlements need an empty, connected spot two edges from any other building');
  }
  payCost(p, BUILDING_COSTS.settlement);
  state.buildings.push({ vertexId, playerId, kind: 'settlement' });
  p.stock.settlements--;
  p.stats.settlementsBuilt++;
  pushLog(state, '🏠', `${p.username} built a settlement`, p.color);
  recomputeLongestRoad(state); // a settlement can break an opponent's road
  recomputeVictoryPoints(state);
  return checkVictory(state);
}

export function buildCity(state: GameState, playerId: string, vertexId: string): Effect[] {
  assertPlaying(state);
  if (state.status !== 'playing') throw new GameError('INVALID_GAME_PHASE', 'Game not in progress');
  assertPhase(state, 'main');
  const p = assertCurrentPlayer(state, playerId);
  if (p.stock.cities <= 0) throw new GameError('INSUFFICIENT_STOCK', 'No city pieces left');
  if (!isLegalCity(state, vertexId, playerId)) {
    throw new GameError('INVALID_PLACEMENT', 'Cities must replace one of your own settlements');
  }
  payCost(p, BUILDING_COSTS.city);
  const building = state.buildings.find((b) => b.vertexId === vertexId)!;
  building.kind = 'city';
  p.stock.cities--;
  p.stock.settlements++; // the settlement piece returns to stock
  p.stats.citiesBuilt++;
  pushLog(state, '🏛️', `${p.username} upgraded a settlement to a city`, p.color);
  recomputeVictoryPoints(state);
  return checkVictory(state);
}

// --- Turn end -------------------------------------------------------------------

export function endTurn(state: GameState, playerId: string): Effect[] {
  assertPlaying(state);
  if (state.status !== 'playing') throw new GameError('INVALID_GAME_PHASE', 'Game not in progress');
  assertPhase(state, 'main');
  assertCurrentPlayer(state, playerId);
  if (!state.hasRolled) throw new GameError('INVALID_ACTION', 'Roll the dice before ending your turn');

  // Trade history is per-turn: expire anything still open, then clear
  for (const t of state.trades) {
    if (t.status === 'offered') t.status = 'expired';
  }
  state.trades = [];
  state.hasRolled = false;
  state.freeRoads = 0;
  state.devCardPlayedThisTurn = false;
  state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
  state.turnNumber++;
  state.phase = 'roll';
  pushLog(state, '⏭️', `${currentPlayer(state).username}'s turn`);
  return [];
}
