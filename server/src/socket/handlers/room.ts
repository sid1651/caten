import type { Server, Socket } from 'socket.io';
import {
  createRoomSchema,
  joinRoomSchema,
  readySchema,
  selectColorSchema,
} from '@catan/shared';
import { roomManager } from '../../services/rooms';
import { broadcastGame, broadcastRoom, handler, sendGameTo } from '../helpers';

export function registerRoomHandlers(io: Server, socket: Socket): void {
  const user = socket.data.user as { userId: string; username: string; avatar: string };

  socket.on(
    'room:create',
    handler(socket, createRoomSchema, ({ mode }) => {
      const room = roomManager.createRoom(user, mode, socket.id);
      void socket.join(room.code);
      broadcastRoom(io, room);
      return { room: room.view() };
    }),
  );

  const join = ({ roomCode }: { roomCode: string }) => {
    const room = roomManager.joinRoom(user, roomCode, socket.id);
    void socket.join(room.code);
    broadcastRoom(io, room);
    if (room.game) {
      broadcastGame(io, room); // connection flags changed for everyone
      sendGameTo(io, room, user.userId);
    }
    return { room: room.view() };
  };

  socket.on('room:join', handler(socket, joinRoomSchema, join));
  // Reconnection uses the same reclaim logic as join
  socket.on('game:rejoin', handler(socket, joinRoomSchema, join));

  socket.on(
    'room:leave',
    handler(socket, null, () => {
      const room = roomManager.roomOf(user.userId);
      if (room) void socket.leave(room.code);
      const remaining = roomManager.leaveRoom(user.userId);
      if (remaining) {
        broadcastRoom(io, remaining);
        if (remaining.game) broadcastGame(io, remaining);
      }
    }),
  );

  socket.on(
    'player:select-color',
    handler(socket, selectColorSchema, ({ color }) => {
      const room = roomManager.selectColor(user.userId, color);
      broadcastRoom(io, room);
    }),
  );

  socket.on(
    'player:ready',
    handler(socket, readySchema, ({ ready }) => {
      const room = roomManager.setReady(user.userId, ready);
      broadcastRoom(io, room);
    }),
  );

  socket.on(
    'game:start',
    handler(socket, null, () => {
      const room = roomManager.startGame(user.userId);
      broadcastRoom(io, room);
      broadcastGame(io, room);
    }),
  );
}
