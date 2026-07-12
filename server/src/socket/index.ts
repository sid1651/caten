import type { Server } from 'socket.io';
import { socketAuth } from '../middleware/socketAuth';
import { roomManager } from '../services/rooms';
import { broadcastGame, broadcastRoom, clearBucket, sendGameTo } from './helpers';
import { registerRoomHandlers } from './handlers/room';
import { registerGameHandlers } from './handlers/game';

export function registerSockets(io: Server): void {
  io.use(socketAuth);

  // Broadcast room changes triggered by timers (lobby disconnect cleanup)
  roomManager.onRoomChanged = (room) => broadcastRoom(io, room);

  io.on('connection', (socket) => {
    const user = socket.data.user as { userId: string; username: string; avatar: string };

    // Automatic session restore: if this user has a live seat, reclaim it
    const room = roomManager.roomOf(user.userId);
    if (room) {
      roomManager.markConnected(room, user.userId, socket.id);
      void socket.join(room.code);
      broadcastRoom(io, room);
      if (room.game) {
        broadcastGame(io, room);
        sendGameTo(io, room, user.userId);
      }
    }

    registerRoomHandlers(io, socket);
    registerGameHandlers(io, socket);

    socket.on('disconnect', () => {
      clearBucket(socket.id);
      const r = roomManager.roomOf(user.userId);
      if (!r) return;
      const seat = r.players.find((p) => p.userId === user.userId);
      // Ignore stale disconnects when a newer socket already took the seat
      if (!seat || seat.socketId !== socket.id) return;
      roomManager.markDisconnected(r, user.userId);
      broadcastRoom(io, r);
      if (r.game) broadcastGame(io, r);
    });
  });
}
