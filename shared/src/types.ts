// ---------------------------------------------------------------------------
// Core domain types shared by client and server.
// The server owns the authoritative GameState; clients only ever receive
// a redacted GameStateView produced by the server.
// ---------------------------------------------------------------------------

export type ResourceType = 'wood' | 'brick' | 'sheep' | 'wheat' | 'ore';
export type TerrainType = 'forest' | 'hills' | 'pasture' | 'fields' | 'mountains' | 'desert';
export type PlayerColor = 'red' | 'blue' | 'orange' | 'white';
export type GameMode = 3 | 4;

export type ResourceBundle = Record<ResourceType, number>;

export type DevCardType = 'knight' | 'roadBuilding' | 'yearOfPlenty' | 'monopoly' | 'victoryPoint';

export type HarborType = 'generic' | ResourceType; // generic = 3:1, resource = 2:1

// --- Board -----------------------------------------------------------------

export interface AxialCoord {
  q: number;
  r: number;
}

export interface TileState {
  id: string; // tile_q{q}_r{r}
  coord: AxialCoord;
  terrain: TerrainType;
  /** Number token 2-12, null for desert */
  token: number | null;
}

export interface HarborState {
  id: string;
  type: HarborType;
  /** The two vertex ids that receive the harbor's trade ratio */
  vertexIds: [string, string];
  /** Coastal edge the harbor sits on (for rendering) */
  edgeId: string;
}

export interface BoardState {
  seed: number;
  tiles: TileState[];
  harbors: HarborState[];
  robberTileId: string;
}

// --- Buildings ---------------------------------------------------------------

export type BuildingKind = 'settlement' | 'city';

export interface Building {
  vertexId: string;
  playerId: string;
  kind: BuildingKind;
}

export interface Road {
  edgeId: string;
  playerId: string;
}

// --- Players -----------------------------------------------------------------

export interface DevCard {
  id: string;
  type: DevCardType;
  /** Turn number the card was bought on — cannot be played the same turn */
  boughtOnTurn: number;
}

export interface PlayerState {
  playerId: string; // stable per-user id within the game (equals userId)
  username: string;
  avatar: string;
  color: PlayerColor;
  isConnected: boolean;
  resources: ResourceBundle;
  devCards: DevCard[];
  playedKnights: number;
  /** Remaining building stock */
  stock: { roads: number; settlements: number; cities: number };
  /** Public VPs (buildings + achievements). Hidden VP dev cards excluded. */
  victoryPoints: number;
  /** Stats for the match summary */
  stats: PlayerStats;
}

export interface PlayerStats {
  roadsBuilt: number;
  settlementsBuilt: number;
  citiesBuilt: number;
  tradesCompleted: number;
  devCardsPlayed: number;
  resourcesGained: number;
}

// --- Trades ------------------------------------------------------------------

export type TradeStatus =
  | 'offered'
  | 'accepted'
  | 'rejected'
  | 'countered'
  | 'cancelled'
  | 'expired'
  | 'completed';

export interface TradeOffer {
  id: string;
  fromPlayerId: string;
  /** null = open offer to all eligible players */
  toPlayerId: string | null;
  give: ResourceBundle;
  want: ResourceBundle;
  status: TradeStatus;
  /** playerIds that rejected an open offer */
  rejectedBy: string[];
  counterOfId?: string;
  createdAtTurn: number;
}

// --- Game flow ---------------------------------------------------------------

export type GameStatus = 'setup' | 'playing' | 'finished';

export type TurnPhase =
  | 'setup-settlement'
  | 'setup-road'
  | 'roll'
  | 'discard' // waiting for players with >7 cards to discard after a 7
  | 'robber-move'
  | 'robber-steal'
  | 'main';

export interface DiceResult {
  d1: number;
  d2: number;
  total: number;
  rolledBy: string;
  turnNumber: number;
}

export interface AchievementHolder {
  playerId: string | null;
  /** Road length or knight count */
  value: number;
}

export interface LogEntry {
  id: number;
  t: number; // epoch ms
  icon: string;
  text: string;
  color?: PlayerColor;
}

/** Server-side authoritative state. Never sent to clients directly. */
export interface GameState {
  gameId: string;
  roomCode: string;
  mode: GameMode;
  status: GameStatus;
  phase: TurnPhase;
  players: PlayerState[]; // in seating/turn order
  board: BoardState;
  /** index into players[] */
  currentPlayerIndex: number;
  turnNumber: number;
  /** Setup: index sequence pointer 0..(2*n-1) */
  setupIndex: number;
  buildings: Building[];
  roads: Road[];
  dice: DiceResult | null;
  hasRolled: boolean;
  devDeck: DevCard[];
  devCardPlayedThisTurn: boolean;
  /** Road Building card: free roads remaining */
  freeRoads: number;
  /** playerIds that still must discard */
  pendingDiscards: Record<string, number>;
  longestRoad: AchievementHolder;
  largestArmy: AchievementHolder;
  trades: TradeOffer[];
  log: LogEntry[];
  winnerId: string | null;
  startedAt: number;
  finishedAt: number | null;
  updatedAt: number;
}

// --- Redacted view sent to each client ----------------------------------------

export interface PublicPlayerView {
  playerId: string;
  username: string;
  avatar: string;
  color: PlayerColor;
  isConnected: boolean;
  resourceCount: number;
  devCardCount: number;
  playedKnights: number;
  stock: { roads: number; settlements: number; cities: number };
  victoryPoints: number;
  stats: PlayerStats;
}

export interface PrivatePlayerView {
  resources: ResourceBundle;
  devCards: DevCard[];
  /** Total VPs including hidden VP cards — only for the owner */
  totalVictoryPoints: number;
  /** Best bank trade ratio per resource for this player */
  tradeRatios: ResourceBundle;
}

export interface GameStateView {
  gameId: string;
  roomCode: string;
  mode: GameMode;
  status: GameStatus;
  phase: TurnPhase;
  players: PublicPlayerView[];
  board: BoardState;
  currentPlayerId: string;
  turnNumber: number;
  buildings: Building[];
  roads: Road[];
  dice: DiceResult | null;
  hasRolled: boolean;
  devDeckCount: number;
  devCardPlayedThisTurn: boolean;
  freeRoads: number;
  pendingDiscards: Record<string, number>;
  longestRoad: AchievementHolder;
  largestArmy: AchievementHolder;
  trades: TradeOffer[];
  log: LogEntry[];
  winnerId: string | null;
  startedAt: number;
  finishedAt: number | null;
  /** The receiving player's private data */
  me: PrivatePlayerView & { playerId: string };
  /** Legal actions for the receiving player, precomputed for UX (server re-validates) */
  legal: LegalActions;
}

export interface LegalActions {
  vertices: string[]; // legal settlement spots (or city upgrades in city mode)
  edges: string[]; // legal road spots
  cityVertices: string[];
  canBuyDevCard: boolean;
  canRoll: boolean;
  canEndTurn: boolean;
  robberTiles: string[];
  stealTargets: string[]; // playerIds adjacent to robber tile
}

// --- Rooms / Lobby -------------------------------------------------------------

export type RoomStatus = 'lobby' | 'in-game' | 'finished';

export interface RoomPlayerView {
  playerId: string;
  username: string;
  avatar: string;
  color: PlayerColor | null;
  isReady: boolean;
  isHost: boolean;
  isConnected: boolean;
}

export interface RoomView {
  roomCode: string;
  mode: GameMode;
  status: RoomStatus;
  hostId: string;
  players: RoomPlayerView[];
  gameId: string | null;
}

// --- Match history --------------------------------------------------------------

export interface MatchResultPlayer {
  playerId: string;
  username: string;
  color: PlayerColor;
  victoryPoints: number;
  stats: PlayerStats;
  playedKnights: number;
}

export interface MatchResult {
  gameId: string;
  winnerId: string;
  durationMs: number;
  players: MatchResultPlayer[];
}

// --- Errors ----------------------------------------------------------------------

export type GameErrorCode =
  | 'NOT_YOUR_TURN'
  | 'INVALID_GAME_PHASE'
  | 'INVALID_PLACEMENT'
  | 'INSUFFICIENT_RESOURCES'
  | 'INSUFFICIENT_STOCK'
  | 'ROOM_FULL'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_IN_GAME'
  | 'COLOR_ALREADY_TAKEN'
  | 'NOT_READY'
  | 'NOT_HOST'
  | 'TRADE_INVALID'
  | 'TRADE_EXPIRED'
  | 'PLAYER_NOT_CONNECTED'
  | 'PLAYER_NOT_IN_GAME'
  | 'INVALID_DISCARD_COUNT'
  | 'DEV_CARD_UNAVAILABLE'
  | 'DECK_EMPTY'
  | 'GAME_NOT_FOUND'
  | 'GAME_FINISHED'
  | 'INVALID_ACTION'
  | 'RATE_LIMITED'
  | 'UNAUTHORIZED';

export interface ErrorPayload {
  success: false;
  code: GameErrorCode;
  message: string;
}

export interface OkPayload<T = unknown> {
  success: true;
  data?: T;
}

export type Ack<T = unknown> = ErrorPayload | OkPayload<T>;
