import { create } from 'zustand';
import type {
  DevCardType,
  DiceResult,
  GameMode,
  GameStateView,
  MatchResult,
  PlayerColor,
  ResourceBundle,
  ResourceType,
  RoomView,
  TradeOffer,
} from '@catan/shared';
import { connectSocket, emitAck, ServerError, type GameSocket } from '../socket/socket';
import { sound } from '../utils/sound';
import { toast } from './toastStore';

export type BuildMode = 'road' | 'settlement' | 'city' | null;

export interface ResourceFlight {
  id: number;
  playerId: string;
  bundle: ResourceBundle;
}

interface GameStore {
  room: RoomView | null;
  game: GameStateView | null;
  matchResult: MatchResult | null;
  connected: boolean;
  listenersReady: boolean;

  // Transient UI/animation state
  rollingDice: DiceResult | null;
  buildMode: BuildMode;
  tradeOpen: boolean;
  counterOf: TradeOffer | null;
  flights: ResourceFlight[];
  focusTileId: string | null;
  stealNote: string | null;

  init: () => void;
  setBuildMode: (m: BuildMode) => void;
  setTradeOpen: (open: boolean, counterOf?: TradeOffer | null) => void;
  clearRoom: () => void;

  // Server intentions — all validated server-side
  createRoom: (mode: GameMode) => Promise<RoomView>;
  joinRoom: (roomCode: string) => Promise<RoomView>;
  leaveRoom: () => Promise<void>;
  selectColor: (color: PlayerColor) => Promise<void>;
  setReady: (ready: boolean) => Promise<void>;
  startGame: () => Promise<void>;
  rollDice: () => Promise<void>;
  placeSettlement: (vertexId: string) => Promise<void>;
  placeRoad: (edgeId: string) => Promise<void>;
  buildCity: (vertexId: string) => Promise<void>;
  endTurn: () => Promise<void>;
  discard: (resources: ResourceBundle) => Promise<void>;
  moveRobber: (tileId: string) => Promise<void>;
  steal: (targetPlayerId: string) => Promise<void>;
  createTrade: (give: ResourceBundle, want: ResourceBundle, toPlayerId: string | null) => Promise<void>;
  acceptTrade: (tradeId: string) => Promise<void>;
  rejectTrade: (tradeId: string) => Promise<void>;
  counterTrade: (tradeId: string, give: ResourceBundle, want: ResourceBundle) => Promise<void>;
  cancelTrade: (tradeId: string) => Promise<void>;
  bankTrade: (give: ResourceType, want: ResourceType) => Promise<void>;
  buyDevCard: () => Promise<void>;
  playDevCard: (
    payload:
      | { type: 'knight' }
      | { type: 'roadBuilding' }
      | { type: 'yearOfPlenty'; resources: [ResourceType, ResourceType] }
      | { type: 'monopoly'; resource: ResourceType },
  ) => Promise<void>;
}

let flightId = 1;
let listenerSocket: GameSocket | null = null;

async function action<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ServerError) {
      sound.play('error');
      toast('error', e.message);
    }
    throw e;
  }
}

export const useGame = create<GameStore>((set, get) => ({
  room: null,
  game: null,
  matchResult: null,
  connected: false,
  listenersReady: false,
  rollingDice: null,
  buildMode: null,
  tradeOpen: false,
  counterOf: null,
  flights: [],
  focusTileId: null,
  stealNote: null,

  init: () => {
    const s = connectSocket();
    if (get().listenersReady && listenerSocket === s) return;
    listenerSocket = s;
    set({ listenersReady: true });

    s.on('connect', () => set({ connected: true }));
    s.on('disconnect', () => set({ connected: false }));

    s.on('room:updated', (room) => {
      set({ room });
    });
    s.on('room:closed', ({ reason }) => {
      toast('info', 'Room closed', reason);
      set({ room: null, game: null });
    });

    s.on('game:state', (game) => {
      const prev = get().game;
      // New turn notification for me
      const meId = game.me.playerId;
      if (
        prev &&
        prev.currentPlayerId !== game.currentPlayerId &&
        game.currentPlayerId === meId &&
        game.status === 'playing'
      ) {
        sound.play('turn');
        toast('gold', 'Your turn!');
      }
      if (prev && prev.status !== 'finished' && game.buildings.length > prev.buildings.length) {
        const added = game.buildings[game.buildings.length - 1];
        sound.play(added.kind === 'city' ? 'city' : 'settlement');
      } else if (prev && game.roads.length > (prev.roads.length ?? 0)) {
        sound.play('road');
      }
      if (prev && prev.board.robberTileId !== game.board.robberTileId) {
        sound.play('robber');
        set({ focusTileId: game.board.robberTileId });
        setTimeout(() => set({ focusTileId: null }), 2600);
      }
      // Reset transient modes when the phase moves on
      const buildMode = game.currentPlayerId === meId && game.status === 'playing' ? get().buildMode : null;
      set({ game, buildMode, matchResult: game.status === 'finished' ? get().matchResult : null });
    });

    s.on('dice:result', (dice) => {
      sound.play('dice');
      set({ rollingDice: dice });
      setTimeout(() => set({ rollingDice: null }), 2200);
    });

    s.on('resources:distributed', ({ byPlayer }) => {
      const flights = Object.entries(byPlayer).map(([playerId, bundle]) => ({
        id: flightId++,
        playerId,
        bundle,
      }));
      set((st) => ({ flights: [...st.flights, ...flights] }));
      setTimeout(() => {
        set((st) => ({ flights: st.flights.filter((f) => !flights.includes(f)) }));
      }, 2400);
      sound.play('card');
    });

    s.on('trade:received', (trade) => {
      sound.play('trade');
      const from = get().game?.players.find((p) => p.playerId === trade.fromPlayerId);
      toast('gold', `${from?.username ?? 'A player'} sent you a trade offer`);
    });

    s.on('robber:stolen', ({ from, to, resource }) => {
      const g = get().game;
      if (!g) return;
      const meId = g.me.playerId;
      const fromName = g.players.find((p) => p.playerId === from)?.username ?? '?';
      const toName = g.players.find((p) => p.playerId === to)?.username ?? '?';
      if (to === meId && resource) {
        set({ stealNote: `You stole 1 ${resource} from ${fromName}.` });
      } else if (from === meId && resource) {
        set({ stealNote: `${toName} stole 1 ${resource} from you.` });
      } else {
        set({ stealNote: `${toName} stole 1 card from ${fromName}.` });
      }
      setTimeout(() => set({ stealNote: null }), 4200);
    });

    s.on('development:played', () => sound.play('card'));

    s.on('game:finished', (result) => {
      sound.play('victory');
      set({ matchResult: result });
    });

    s.on('game:error', ({ message }) => toast('error', message));
  },

  setBuildMode: (m) => set({ buildMode: m }),
  setTradeOpen: (open, counterOf = null) => set({ tradeOpen: open, counterOf }),
  clearRoom: () => set({ room: null, game: null, matchResult: null, buildMode: null }),

  createRoom: (mode) =>
    action(async () => {
      const { room } = await emitAck<{ room: RoomView }>('room:create', { mode });
      set({ room, game: null, matchResult: null });
      return room;
    }),
  joinRoom: (roomCode) =>
    action(async () => {
      const { room } = await emitAck<{ room: RoomView }>('room:join', { roomCode });
      set({ room });
      return room;
    }),
  leaveRoom: () =>
    action(async () => {
      await emitAck('room:leave');
      get().clearRoom();
    }),
  selectColor: (color) => action(async () => void (await emitAck('player:select-color', { color }))),
  setReady: (ready) => action(async () => void (await emitAck('player:ready', { ready }))),
  startGame: () => action(async () => void (await emitAck('game:start'))),
  rollDice: () => action(async () => void (await emitAck('dice:roll'))),
  placeSettlement: (vertexId) =>
    action(async () => {
      await emitAck('settlement:place', { vertexId });
      set({ buildMode: null });
    }),
  placeRoad: (edgeId) =>
    action(async () => {
      await emitAck('road:place', { edgeId });
      const g = get().game;
      // Keep road mode active while Road Building grants free roads
      if (!g || g.freeRoads <= 1) set({ buildMode: null });
    }),
  buildCity: (vertexId) =>
    action(async () => {
      await emitAck('city:build', { vertexId });
      set({ buildMode: null });
    }),
  endTurn: () => action(async () => void (await emitAck('turn:end'))),
  discard: (resources) => action(async () => void (await emitAck('cards:discard', { resources }))),
  moveRobber: (tileId) => action(async () => void (await emitAck('robber:move', { tileId }))),
  steal: (targetPlayerId) => action(async () => void (await emitAck('robber:steal', { targetPlayerId }))),
  createTrade: (give, want, toPlayerId) =>
    action(async () => {
      await emitAck('trade:create', { give, want, toPlayerId });
      toast('success', 'Trade offer sent');
    }),
  acceptTrade: (tradeId) =>
    action(async () => {
      await emitAck('trade:accept', { tradeId });
      sound.play('trade');
      toast('success', 'Trade completed');
    }),
  rejectTrade: (tradeId) => action(async () => void (await emitAck('trade:reject', { tradeId }))),
  counterTrade: (tradeId, give, want) =>
    action(async () => {
      await emitAck('trade:counter', { tradeId, give, want });
      toast('success', 'Counter offer sent');
    }),
  cancelTrade: (tradeId) => action(async () => void (await emitAck('trade:cancel', { tradeId }))),
  bankTrade: (give, want) =>
    action(async () => {
      await emitAck('bank:trade', { give, want });
      sound.play('trade');
    }),
  buyDevCard: () =>
    action(async () => {
      await emitAck('development:buy');
      sound.play('card');
    }),
  playDevCard: (payload) =>
    action(async () => {
      await emitAck('development:play', payload);
    }),
}));

/** Convenience selectors */
export const useMe = (): { isMyTurn: boolean; meId: string | null } => {
  const game = useGame((s) => s.game);
  if (!game) return { isMyTurn: false, meId: null };
  return { isMyTurn: game.currentPlayerId === game.me.playerId, meId: game.me.playerId };
};

export const DEV_LABEL: Record<DevCardType, string> = {
  knight: 'Knight',
  roadBuilding: 'Road Building',
  yearOfPlenty: 'Year of Plenty',
  monopoly: 'Monopoly',
  victoryPoint: 'Victory Point',
};
