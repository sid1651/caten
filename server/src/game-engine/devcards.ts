import { BUILDING_COSTS, DEV_CARD_LABEL } from '@catan/shared';
import type { DevCardType, GameState, ResourceType } from '@catan/shared';
import { GameError } from './errors';
import { canAfford, subtractResources } from './resources';
import { recomputeLargestArmy, recomputeVictoryPoints } from './achievements';
import { checkVictory } from './actions';
import type { Effect } from './state';
import { assertCurrentPlayer, assertPhase, assertPlaying, pushLog } from './state';

export function buyDevCard(state: GameState, playerId: string): Effect[] {
  assertPlaying(state);
  if (state.status !== 'playing') throw new GameError('INVALID_GAME_PHASE', 'Game not in progress');
  assertPhase(state, 'main');
  const p = assertCurrentPlayer(state, playerId);
  if (state.devDeck.length === 0) throw new GameError('DECK_EMPTY', 'The development deck is empty');
  if (!canAfford(p.resources, BUILDING_COSTS.devCard)) {
    throw new GameError('INSUFFICIENT_RESOURCES', 'A development card costs 1 sheep, 1 wheat, 1 ore');
  }
  subtractResources(p.resources, BUILDING_COSTS.devCard);
  const card = state.devDeck.pop()!;
  card.boughtOnTurn = state.turnNumber;
  p.devCards.push(card);
  pushLog(state, '📜', `${p.username} bought a development card`, p.color);
  // Buying a VP card can immediately win the game (played "any time", even on buy turn)
  recomputeVictoryPoints(state);
  return checkVictory(state);
}

export type PlayDevPayload =
  | { type: 'knight' }
  | { type: 'roadBuilding' }
  | { type: 'yearOfPlenty'; resources: [ResourceType, ResourceType] }
  | { type: 'monopoly'; resource: ResourceType };

export function playDevCard(state: GameState, playerId: string, payload: PlayDevPayload): Effect[] {
  assertPlaying(state);
  if (state.status !== 'playing') throw new GameError('INVALID_GAME_PHASE', 'Game not in progress');
  if (!['knight', 'roadBuilding', 'yearOfPlenty', 'monopoly'].includes(payload.type)) {
    throw new GameError('DEV_CARD_UNAVAILABLE', 'Victory Point cards are never played — they count automatically');
  }
  // A knight may be played before the roll; progress cards only in the main phase
  if (payload.type === 'knight') assertPhase(state, 'roll', 'main');
  else assertPhase(state, 'main');

  const p = assertCurrentPlayer(state, playerId);
  if (state.devCardPlayedThisTurn) {
    throw new GameError('DEV_CARD_UNAVAILABLE', 'You can only play one development card per turn');
  }
  const card = p.devCards.find(
    (c) => c.type === payload.type && c.boughtOnTurn < state.turnNumber,
  );
  if (!card) {
    throw new GameError(
      'DEV_CARD_UNAVAILABLE',
      `You have no playable ${DEV_CARD_LABEL[payload.type as DevCardType]} card (cards cannot be played the turn they are bought)`,
    );
  }
  if (payload.type === 'roadBuilding' && p.stock.roads === 0) {
    throw new GameError('INSUFFICIENT_STOCK', 'You have no road pieces left');
  }

  p.devCards = p.devCards.filter((c) => c.id !== card.id);
  state.devCardPlayedThisTurn = true;
  p.stats.devCardsPlayed++;
  const effects: Effect[] = [{ type: 'devPlayed', playerId, devType: payload.type }];

  switch (payload.type) {
    case 'knight': {
      p.playedKnights++;
      pushLog(state, '⚔️', `${p.username} played a Knight`, p.color);
      recomputeLargestArmy(state);
      recomputeVictoryPoints(state);
      state.phase = 'robber-move';
      effects.push(...checkVictory(state));
      break;
    }
    case 'roadBuilding': {
      state.freeRoads = Math.min(2, p.stock.roads);
      pushLog(state, '🛤️', `${p.username} played Road Building (${state.freeRoads} free roads)`, p.color);
      break;
    }
    case 'yearOfPlenty': {
      for (const r of payload.resources) p.resources[r]++;
      p.stats.resourcesGained += 2;
      pushLog(
        state,
        '🌾',
        `${p.username} played Year of Plenty and took ${payload.resources.join(' and ')}`,
        p.color,
      );
      break;
    }
    case 'monopoly': {
      let taken = 0;
      for (const other of state.players) {
        if (other.playerId === playerId) continue;
        taken += other.resources[payload.resource];
        other.resources[payload.resource] = 0;
      }
      p.resources[payload.resource] += taken;
      p.stats.resourcesGained += taken;
      pushLog(
        state,
        '💰',
        `${p.username} played Monopoly and collected ${taken} ${payload.resource}`,
        p.color,
      );
      break;
    }
  }
  return effects;
}
