import { BUILDING_COSTS } from '@catan/shared';
import type { GameState, GameStateView, LegalActions, PublicPlayerView } from '@catan/shared';
import { canAfford, totalOf } from './resources';
import {
  lastSetupSettlement,
  legalCityVertices,
  legalRoadEdges,
  legalSettlementVertices,
  legalSetupRoadEdges,
  legalSetupSettlementVertices,
} from './placement';
import { stealTargets, totalVictoryPoints } from './actions';
import { tradeRatios } from './trading';
import { currentPlayer } from './state';

function publicPlayer(state: GameState, playerId: string): PublicPlayerView {
  const p = state.players.find((pl) => pl.playerId === playerId)!;
  return {
    playerId: p.playerId,
    username: p.username,
    avatar: p.avatar,
    color: p.color,
    isConnected: p.isConnected,
    resourceCount: totalOf(p.resources),
    devCardCount: p.devCards.length,
    playedKnights: p.playedKnights,
    stock: { ...p.stock },
    victoryPoints: p.victoryPoints,
    stats: { ...p.stats },
  };
}

function legalActionsFor(state: GameState, playerId: string): LegalActions {
  const none: LegalActions = {
    vertices: [],
    edges: [],
    cityVertices: [],
    canBuyDevCard: false,
    canRoll: false,
    canEndTurn: false,
    robberTiles: [],
    stealTargets: [],
  };
  if (state.status === 'finished') return none;
  const isCurrent = currentPlayer(state).playerId === playerId;
  if (!isCurrent) return none;
  const p = currentPlayer(state);

  switch (state.phase) {
    case 'setup-settlement':
      return { ...none, vertices: legalSetupSettlementVertices(state) };
    case 'setup-road': {
      const settlement = lastSetupSettlement(state, playerId);
      return settlement ? { ...none, edges: legalSetupRoadEdges(state, settlement) } : none;
    }
    case 'roll':
      return { ...none, canRoll: !state.hasRolled };
    case 'robber-move':
      return {
        ...none,
        robberTiles: state.board.tiles
          .filter((t) => t.id !== state.board.robberTileId)
          .map((t) => t.id),
      };
    case 'robber-steal':
      return { ...none, stealTargets: stealTargets(state, state.board.robberTileId) };
    case 'main': {
      const canRoad =
        p.stock.roads > 0 &&
        (state.freeRoads > 0 || canAfford(p.resources, BUILDING_COSTS.road));
      const canSettle =
        p.stock.settlements > 0 && canAfford(p.resources, BUILDING_COSTS.settlement);
      const canCity = p.stock.cities > 0 && canAfford(p.resources, BUILDING_COSTS.city);
      return {
        vertices: canSettle ? legalSettlementVertices(state, playerId) : [],
        edges: canRoad ? legalRoadEdges(state, playerId) : [],
        cityVertices: canCity ? legalCityVertices(state, playerId) : [],
        canBuyDevCard:
          state.devDeck.length > 0 && canAfford(p.resources, BUILDING_COSTS.devCard),
        canRoll: false,
        canEndTurn: state.hasRolled,
        robberTiles: [],
        stealTargets: [],
      };
    }
    default:
      return none;
  }
}

/**
 * Build the redacted view for one recipient. Other players' hands and dev
 * cards are reduced to counts; hidden VP cards are excluded from public VPs.
 */
export function toView(state: GameState, playerId: string): GameStateView {
  const me = state.players.find((p) => p.playerId === playerId);
  return {
    gameId: state.gameId,
    roomCode: state.roomCode,
    mode: state.mode,
    status: state.status,
    phase: state.phase,
    players: state.players.map((p) => publicPlayer(state, p.playerId)),
    board: state.board,
    currentPlayerId: currentPlayer(state).playerId,
    turnNumber: state.turnNumber,
    buildings: state.buildings,
    roads: state.roads,
    dice: state.dice,
    hasRolled: state.hasRolled,
    devDeckCount: state.devDeck.length,
    devCardPlayedThisTurn: state.devCardPlayedThisTurn,
    freeRoads: state.freeRoads,
    pendingDiscards: { ...state.pendingDiscards },
    longestRoad: state.longestRoad,
    largestArmy: state.largestArmy,
    trades: state.trades.filter((t) => t.status !== 'cancelled'),
    log: state.log.slice(-60),
    winnerId: state.winnerId,
    startedAt: state.startedAt,
    finishedAt: state.finishedAt,
    me: {
      playerId,
      resources: me ? { ...me.resources } : { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 },
      devCards: me ? me.devCards.map((c) => ({ ...c })) : [],
      totalVictoryPoints: me ? totalVictoryPoints(state, me) : 0,
      tradeRatios: tradeRatios(state, playerId),
    },
    legal: legalActionsFor(state, playerId),
  };
}
