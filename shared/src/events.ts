import type {
  Ack,
  DevCardType,
  DiceResult,
  GameMode,
  GameStateView,
  LogEntry,
  MatchResult,
  PlayerColor,
  ResourceBundle,
  ResourceType,
  RoomView,
  TradeOffer,
} from './types';

// ---------------------------------------------------------------------------
// Socket.IO event contract. Client sends intentions with an ack callback;
// server broadcasts authoritative state.
// ---------------------------------------------------------------------------

export interface ClientToServerEvents {
  'room:create': (p: { mode: GameMode }, ack: (r: Ack<{ room: RoomView }>) => void) => void;
  'room:join': (p: { roomCode: string }, ack: (r: Ack<{ room: RoomView }>) => void) => void;
  'room:leave': (ack: (r: Ack) => void) => void;
  'player:select-color': (p: { color: PlayerColor }, ack: (r: Ack) => void) => void;
  'player:ready': (p: { ready: boolean }, ack: (r: Ack) => void) => void;
  'game:start': (ack: (r: Ack) => void) => void;

  'dice:roll': (ack: (r: Ack) => void) => void;
  'settlement:place': (p: { vertexId: string }, ack: (r: Ack) => void) => void;
  'road:place': (p: { edgeId: string }, ack: (r: Ack) => void) => void;
  'city:build': (p: { vertexId: string }, ack: (r: Ack) => void) => void;

  'trade:create': (
    p: { give: ResourceBundle; want: ResourceBundle; toPlayerId: string | null },
    ack: (r: Ack<{ tradeId: string }>) => void,
  ) => void;
  'trade:accept': (p: { tradeId: string }, ack: (r: Ack) => void) => void;
  'trade:reject': (p: { tradeId: string }, ack: (r: Ack) => void) => void;
  'trade:counter': (
    p: { tradeId: string; give: ResourceBundle; want: ResourceBundle },
    ack: (r: Ack<{ tradeId: string }>) => void,
  ) => void;
  'trade:cancel': (p: { tradeId: string }, ack: (r: Ack) => void) => void;
  'bank:trade': (p: { give: ResourceType; want: ResourceType }, ack: (r: Ack) => void) => void;

  'development:buy': (ack: (r: Ack) => void) => void;
  'development:play': (
    p:
      | { type: 'knight' }
      | { type: 'roadBuilding' }
      | { type: 'yearOfPlenty'; resources: [ResourceType, ResourceType] }
      | { type: 'monopoly'; resource: ResourceType },
    ack: (r: Ack) => void,
  ) => void;

  'robber:move': (p: { tileId: string }, ack: (r: Ack) => void) => void;
  'robber:steal': (p: { targetPlayerId: string }, ack: (r: Ack) => void) => void;
  'cards:discard': (p: { resources: ResourceBundle }, ack: (r: Ack) => void) => void;
  'turn:end': (ack: (r: Ack) => void) => void;

  'game:rejoin': (p: { roomCode: string }, ack: (r: Ack<{ room: RoomView }>) => void) => void;
}

export interface ServerToClientEvents {
  'room:updated': (room: RoomView) => void;
  'room:closed': (p: { reason: string }) => void;
  'game:state': (view: GameStateView) => void;
  'game:log': (entry: LogEntry) => void;
  'dice:result': (dice: DiceResult) => void;
  'resources:distributed': (p: { byPlayer: Record<string, ResourceBundle>; token: number }) => void;
  'trade:received': (trade: TradeOffer) => void;
  'robber:stolen': (p: { from: string; to: string; resource?: ResourceType }) => void;
  'development:played': (p: { playerId: string; type: DevCardType }) => void;
  'game:finished': (result: MatchResult) => void;
  'game:error': (p: { code: string; message: string }) => void;
}
