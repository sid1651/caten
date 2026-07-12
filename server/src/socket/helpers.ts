import type { Server, Socket } from 'socket.io';
import type { ZodType } from 'zod';
import type { Ack, DiceResult, GameState } from '@catan/shared';
import { GameError, toView } from '../game-engine/index';
import type { Effect } from '../game-engine/index';
import { roomManager } from '../services/rooms';
import type { Room } from '../services/rooms';
import { saveMatchResult, snapshotGame } from '../services/persistence';

export type IO = Server;

// --- Rate limiting -----------------------------------------------------------

const buckets = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 5000;
const MAX_EVENTS = 40;

export function rateLimited(socketId: string): boolean {
  const now = Date.now();
  const b = buckets.get(socketId);
  if (!b || now > b.resetAt) {
    buckets.set(socketId, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  b.count++;
  return b.count > MAX_EVENTS;
}

export const clearBucket = (socketId: string): void => {
  buckets.delete(socketId);
};

// --- Broadcast helpers ---------------------------------------------------------

export function broadcastRoom(io: IO, room: Room): void {
  io.to(room.code).emit('room:updated', room.view());
}

/** Send each connected player their own redacted view of the game */
export function broadcastGame(io: IO, room: Room): void {
  if (!room.game) return;
  for (const p of room.players) {
    if (p.socketId && p.isConnected) {
      io.to(p.socketId).emit('game:state', toView(room.game, p.userId));
    }
  }
}

export function sendGameTo(io: IO, room: Room, userId: string): void {
  const p = room.players.find((pl) => pl.userId === userId);
  if (room.game && p?.socketId) {
    io.to(p.socketId).emit('game:state', toView(room.game, userId));
  }
}

const socketOf = (room: Room, userId: string): string | null =>
  room.players.find((p) => p.userId === userId)?.socketId ?? null;

/** Translate engine effects into targeted socket emissions */
export function emitEffects(io: IO, room: Room, effects: Effect[]): void {
  const game = room.game;
  if (!game) return;
  for (const effect of effects) {
    switch (effect.type) {
      case 'dice':
        io.to(room.code).emit('dice:result', effect.dice as DiceResult);
        break;
      case 'distributed':
        io.to(room.code).emit('resources:distributed', {
          byPlayer: effect.byPlayer,
          token: effect.token,
        });
        break;
      case 'stolen': {
        // The exact resource is revealed only to the thief and the victim
        for (const uid of [effect.from, effect.to]) {
          const sid = socketOf(room, uid);
          if (sid) {
            io.to(sid).emit('robber:stolen', {
              from: effect.from,
              to: effect.to,
              resource: effect.resource,
            });
          }
        }
        for (const p of room.players) {
          if (p.userId === effect.from || p.userId === effect.to || !p.socketId) continue;
          io.to(p.socketId).emit('robber:stolen', { from: effect.from, to: effect.to });
        }
        break;
      }
      case 'devPlayed':
        io.to(room.code).emit('development:played', {
          playerId: effect.playerId,
          type: effect.devType,
        });
        break;
      case 'tradeReceived': {
        const recipients = effect.trade.toPlayerId
          ? [effect.trade.toPlayerId]
          : room.players
              .map((p) => p.userId)
              .filter((uid) => uid !== effect.trade.fromPlayerId);
        for (const uid of recipients) {
          const sid = socketOf(room, uid);
          if (sid) io.to(sid).emit('trade:received', effect.trade);
        }
        break;
      }
      case 'finished': {
        const result = roomManager.buildMatchResult(room);
        if (result) {
          io.to(room.code).emit('game:finished', result);
          saveMatchResult(result);
        }
        room.status = 'finished';
        broadcastRoom(io, room);
        break;
      }
    }
  }
}

/** Standard post-action flow: persist snapshot, sync state, emit effects */
export function afterAction(io: IO, room: Room, effects: Effect[]): void {
  if (room.game) snapshotGame(room.game);
  broadcastGame(io, room);
  emitEffects(io, room, effects);
}

// --- Handler wrapper -------------------------------------------------------------

type AckFn = (r: Ack<never>) => void;

export function errorPayload(e: unknown): { success: false; code: string; message: string } {
  if (e instanceof GameError) return { success: false, code: e.code, message: e.message };
  console.error('[socket] unexpected error:', e);
  return { success: false, code: 'INVALID_ACTION', message: 'Something went wrong' };
}

/**
 * Wrap a handler: rate-limit → validate payload → serialize on the room queue
 * → catch GameErrors into the ack. All game mutations flow through here.
 */
export function handler<T>(
  socket: Socket,
  schema: ZodType<T> | null,
  fn: (data: T) => Promise<unknown> | unknown,
): (payload: unknown, ack?: unknown) => void {
  return (payload: unknown, ack?: unknown) => {
    const reply: AckFn = typeof ack === 'function' ? (ack as AckFn) : typeof payload === 'function' ? (payload as AckFn) : () => {};
    if (rateLimited(socket.id)) {
      reply({ success: false, code: 'RATE_LIMITED', message: 'Slow down' });
      return;
    }
    let data: T;
    if (schema) {
      const parsed = schema.safeParse(payload);
      if (!parsed.success) {
        reply({
          success: false,
          code: 'INVALID_ACTION',
          message: parsed.error.issues[0]?.message ?? 'Invalid payload',
        });
        return;
      }
      data = parsed.data;
    } else {
      data = undefined as T;
    }

    const user = socket.data.user as { userId: string } | undefined;
    if (!user) {
      reply({ success: false, code: 'UNAUTHORIZED', message: 'Not authenticated' });
      return;
    }

    // Serialize on the player's room queue when they are in one
    const room = roomManager.roomOf(user.userId);
    const exec = async () => {
      try {
        const data_ = await fn(data);
        reply({ success: true, data: data_ } as never);
      } catch (e) {
        reply(errorPayload(e) as never);
        // Re-sync the caller in case optimistic UI drifted
      }
    };
    if (room) {
      room.queue = room.queue.then(exec);
    } else {
      void exec();
    }
  };
}

export function requireGame(room: Room): GameState {
  if (!room.game) throw new GameError('GAME_NOT_FOUND', 'The game has not started');
  return room.game;
}
