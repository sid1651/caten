import {
  DEV_DECK_COMPOSITION,
  PIECE_LIMITS,
  emptyResources,
  mulberry32,
  shuffled,
} from '@catan/shared';
import type {
  DevCard,
  DevCardType,
  DiceResult,
  GameMode,
  GameState,
  LogEntry,
  PlayerColor,
  PlayerState,
  ResourceBundle,
  ResourceType,
  TradeOffer,
} from '@catan/shared';
import { generateBoard } from './board';
import { GameError } from './errors';

export interface NewPlayer {
  playerId: string;
  username: string;
  avatar: string;
  color: PlayerColor;
}

export type Effect =
  | { type: 'dice'; dice: DiceResult }
  | { type: 'distributed'; byPlayer: Record<string, ResourceBundle>; token: number }
  | { type: 'stolen'; from: string; to: string; resource: ResourceType }
  | { type: 'devPlayed'; playerId: string; devType: DevCardType }
  | { type: 'tradeReceived'; trade: TradeOffer }
  | { type: 'finished' };

function buildDevDeck(rand: () => number): DevCard[] {
  const cards: DevCard[] = [];
  let n = 0;
  for (const [type, count] of Object.entries(DEV_DECK_COMPOSITION) as [DevCardType, number][]) {
    for (let i = 0; i < count; i++) cards.push({ id: `dev_${n++}`, type, boughtOnTurn: 0 });
  }
  return shuffled(cards, rand);
}

function makePlayer(p: NewPlayer): PlayerState {
  return {
    playerId: p.playerId,
    username: p.username,
    avatar: p.avatar,
    color: p.color,
    isConnected: true,
    resources: emptyResources(),
    devCards: [],
    playedKnights: 0,
    stock: { ...PIECE_LIMITS },
    victoryPoints: 0,
    stats: {
      roadsBuilt: 0,
      settlementsBuilt: 0,
      citiesBuilt: 0,
      tradesCompleted: 0,
      devCardsPlayed: 0,
      resourcesGained: 0,
    },
  };
}

export function createGame(
  gameId: string,
  roomCode: string,
  mode: GameMode,
  players: NewPlayer[],
  seed = Math.floor(Math.random() * 2 ** 31),
): GameState {
  if (players.length !== mode) {
    throw new GameError('INVALID_ACTION', `Expected ${mode} players, got ${players.length}`);
  }
  const rand = mulberry32(seed ^ 0x9e3779b9);
  const seating = shuffled(players, rand);
  return {
    gameId,
    roomCode,
    mode,
    status: 'setup',
    phase: 'setup-settlement',
    players: seating.map(makePlayer),
    board: generateBoard(seed),
    currentPlayerIndex: 0,
    turnNumber: 0,
    setupIndex: 0,
    buildings: [],
    roads: [],
    dice: null,
    hasRolled: false,
    devDeck: buildDevDeck(rand),
    devCardPlayedThisTurn: false,
    freeRoads: 0,
    pendingDiscards: {},
    longestRoad: { playerId: null, value: 0 },
    largestArmy: { playerId: null, value: 0 },
    trades: [],
    log: [],
    winnerId: null,
    startedAt: Date.now(),
    finishedAt: null,
    updatedAt: Date.now(),
  };
}

// --- Helpers used across the engine ---------------------------------------

export const currentPlayer = (state: GameState): PlayerState =>
  state.players[state.currentPlayerIndex];

export const getPlayer = (state: GameState, playerId: string): PlayerState => {
  const p = state.players.find((pl) => pl.playerId === playerId);
  if (!p) throw new GameError('PLAYER_NOT_IN_GAME', 'Player is not part of this game');
  return p;
};

/** Snake order for the setup phase: 0,1,2,2,1,0 (or 0..3,3..0) */
export const setupOrder = (state: GameState): number[] => {
  const forward = state.players.map((_, i) => i);
  return [...forward, ...forward.slice().reverse()];
};

export function pushLog(state: GameState, icon: string, text: string, color?: PlayerColor): void {
  const lastId = state.log.length ? state.log[state.log.length - 1].id : 0;
  const entry: LogEntry = { id: lastId + 1, t: Date.now(), icon, text, color };
  state.log.push(entry);
  if (state.log.length > 200) state.log.splice(0, state.log.length - 200);
}

export function assertPlaying(state: GameState): void {
  if (state.status === 'finished') throw new GameError('GAME_FINISHED', 'The game has finished');
}

export function assertCurrentPlayer(state: GameState, playerId: string): PlayerState {
  const p = getPlayer(state, playerId);
  if (currentPlayer(state).playerId !== playerId) {
    throw new GameError('NOT_YOUR_TURN', 'It is not your turn');
  }
  return p;
}

export function assertPhase(state: GameState, ...phases: GameState['phase'][]): void {
  if (!phases.includes(state.phase)) {
    throw new GameError('INVALID_GAME_PHASE', `Action not allowed during ${state.phase} phase`);
  }
}
