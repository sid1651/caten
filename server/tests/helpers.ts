import { getBoardGraph } from '@catan/shared';
import type { GameMode, GameState, ResourceBundle } from '@catan/shared';
import {
  createGame,
  currentPlayer,
  legalSetupRoadEdges,
  legalSetupSettlementVertices,
  lastSetupSettlement,
  placeSetupRoad,
  placeSetupSettlement,
  rollDice,
} from '../src/game-engine';

export function newGame(mode: GameMode = 3, seed = 42): GameState {
  const players = Array.from({ length: mode }, (_, i) => ({
    playerId: `p${i + 1}`,
    username: `Player ${i + 1}`,
    avatar: '🧙',
    color: (['red', 'blue', 'orange', 'white'] as const)[i],
  }));
  return createGame('game1', 'ABC123', mode, players, seed);
}

/** Auto-play the whole setup phase with the first legal placement each step */
export function completeSetup(state: GameState): void {
  while (state.status === 'setup') {
    const pid = currentPlayer(state).playerId;
    const vertex = legalSetupSettlementVertices(state)[0];
    placeSetupSettlement(state, pid, vertex);
    const edge = legalSetupRoadEdges(state, lastSetupSettlement(state, pid)!)[0];
    placeSetupRoad(state, pid, edge);
  }
}

export function give(state: GameState, playerId: string, bundle: Partial<ResourceBundle>): void {
  const p = state.players.find((pl) => pl.playerId === playerId)!;
  for (const [r, n] of Object.entries(bundle)) {
    p.resources[r as keyof ResourceBundle] += n;
  }
}

/** Roll dice forcing an exact total (2..12) */
export function forceRoll(state: GameState, playerId: string, total: number): void {
  const d1 = Math.min(6, Math.max(1, total - 6 > 0 ? total - 6 : Math.ceil(total / 2)));
  const d2 = total - d1;
  const seq = [(d1 - 1) / 6 + 0.001, (d2 - 1) / 6 + 0.001];
  let i = 0;
  rollDice(state, playerId, () => seq[i++]);
}

/** A fresh in-play game where it is p's turn, already rolled, phase 'main'. */
export function mainPhaseGame(mode: GameMode = 3, seed = 42): GameState {
  const state = newGame(mode, seed);
  completeSetup(state);
  // Force a roll that is never 7 so we land in the main phase
  const pid = currentPlayer(state).playerId;
  forceRoll(state, pid, 4);
  if (state.phase !== 'main') throw new Error(`expected main phase, got ${state.phase}`);
  return state;
}

export const graph = getBoardGraph();
