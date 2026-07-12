import type { Server, Socket } from 'socket.io';
import {
  bankTradeSchema,
  counterTradeSchema,
  createTradeSchema,
  discardSchema,
  edgeActionSchema,
  playDevCardSchema,
  stealSchema,
  tileActionSchema,
  tradeIdSchema,
  vertexActionSchema,
} from '@catan/shared';
import {
  acceptTrade,
  bankTrade,
  buildCity,
  buildRoad,
  buildSettlement,
  buyDevCard,
  cancelTrade,
  counterTrade,
  createTrade,
  discardCards,
  endTurn,
  moveRobber,
  placeSetupRoad,
  placeSetupSettlement,
  playDevCard,
  rejectTrade,
  rollDice,
  stealResource,
} from '../../game-engine/index';
import { roomManager } from '../../services/rooms';
import { afterAction, handler, requireGame } from '../helpers';

export function registerGameHandlers(io: Server, socket: Socket): void {
  const user = socket.data.user as { userId: string };
  const uid = user.userId;

  socket.on(
    'dice:roll',
    handler(socket, null, () => {
      const room = roomManager.requireRoomOf(uid);
      afterAction(io, room, rollDice(requireGame(room), uid));
    }),
  );

  socket.on(
    'settlement:place',
    handler(socket, vertexActionSchema, ({ vertexId }) => {
      const room = roomManager.requireRoomOf(uid);
      const game = requireGame(room);
      const effects =
        game.status === 'setup'
          ? placeSetupSettlement(game, uid, vertexId)
          : buildSettlement(game, uid, vertexId);
      afterAction(io, room, effects);
    }),
  );

  socket.on(
    'road:place',
    handler(socket, edgeActionSchema, ({ edgeId }) => {
      const room = roomManager.requireRoomOf(uid);
      const game = requireGame(room);
      const effects =
        game.status === 'setup' ? placeSetupRoad(game, uid, edgeId) : buildRoad(game, uid, edgeId);
      afterAction(io, room, effects);
    }),
  );

  socket.on(
    'city:build',
    handler(socket, vertexActionSchema, ({ vertexId }) => {
      const room = roomManager.requireRoomOf(uid);
      afterAction(io, room, buildCity(requireGame(room), uid, vertexId));
    }),
  );

  socket.on(
    'turn:end',
    handler(socket, null, () => {
      const room = roomManager.requireRoomOf(uid);
      afterAction(io, room, endTurn(requireGame(room), uid));
    }),
  );

  // --- Robber -----------------------------------------------------------------

  socket.on(
    'cards:discard',
    handler(socket, discardSchema, ({ resources }) => {
      const room = roomManager.requireRoomOf(uid);
      afterAction(io, room, discardCards(requireGame(room), uid, resources));
    }),
  );

  socket.on(
    'robber:move',
    handler(socket, tileActionSchema, ({ tileId }) => {
      const room = roomManager.requireRoomOf(uid);
      afterAction(io, room, moveRobber(requireGame(room), uid, tileId));
    }),
  );

  socket.on(
    'robber:steal',
    handler(socket, stealSchema, ({ targetPlayerId }) => {
      const room = roomManager.requireRoomOf(uid);
      afterAction(io, room, stealResource(requireGame(room), uid, targetPlayerId));
    }),
  );

  // --- Trading -----------------------------------------------------------------

  socket.on(
    'trade:create',
    handler(socket, createTradeSchema, ({ give, want, toPlayerId }) => {
      const room = roomManager.requireRoomOf(uid);
      const { effects, tradeId } = createTrade(requireGame(room), uid, give, want, toPlayerId);
      afterAction(io, room, effects);
      return { tradeId };
    }),
  );

  socket.on(
    'trade:accept',
    handler(socket, tradeIdSchema, ({ tradeId }) => {
      const room = roomManager.requireRoomOf(uid);
      afterAction(io, room, acceptTrade(requireGame(room), uid, tradeId));
    }),
  );

  socket.on(
    'trade:reject',
    handler(socket, tradeIdSchema, ({ tradeId }) => {
      const room = roomManager.requireRoomOf(uid);
      afterAction(io, room, rejectTrade(requireGame(room), uid, tradeId));
    }),
  );

  socket.on(
    'trade:counter',
    handler(socket, counterTradeSchema, ({ tradeId, give, want }) => {
      const room = roomManager.requireRoomOf(uid);
      const { effects, tradeId: newId } = counterTrade(requireGame(room), uid, tradeId, give, want);
      afterAction(io, room, effects);
      return { tradeId: newId };
    }),
  );

  socket.on(
    'trade:cancel',
    handler(socket, tradeIdSchema, ({ tradeId }) => {
      const room = roomManager.requireRoomOf(uid);
      afterAction(io, room, cancelTrade(requireGame(room), uid, tradeId));
    }),
  );

  socket.on(
    'bank:trade',
    handler(socket, bankTradeSchema, ({ give, want }) => {
      const room = roomManager.requireRoomOf(uid);
      afterAction(io, room, bankTrade(requireGame(room), uid, give, want));
    }),
  );

  // --- Development cards ----------------------------------------------------------

  socket.on(
    'development:buy',
    handler(socket, null, () => {
      const room = roomManager.requireRoomOf(uid);
      afterAction(io, room, buyDevCard(requireGame(room), uid));
    }),
  );

  socket.on(
    'development:play',
    handler(socket, playDevCardSchema, (payload) => {
      const room = roomManager.requireRoomOf(uid);
      afterAction(io, room, playDevCard(requireGame(room), uid, payload));
    }),
  );
}
