import { customAlphabet } from 'nanoid';
import { PLAYER_COLORS, RECONNECT_GRACE_MS } from '@catan/shared';
import type {
  GameMode,
  GameState,
  MatchResult,
  PlayerColor,
  RoomStatus,
  RoomView,
} from '@catan/shared';
import { GameError, createGame } from '../game-engine/index';
import { saveRoom, snapshotGame } from './persistence';

const newRoomCode = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 6);
const newGameId = customAlphabet('abcdefghijklmnopqrstuvwxyz0123456789', 12);

export interface AuthUser {
  userId: string;
  username: string;
  avatar: string;
}

export interface RoomPlayer {
  userId: string;
  username: string;
  avatar: string;
  color: PlayerColor | null;
  isReady: boolean;
  isConnected: boolean;
  socketId: string | null;
}

export class Room {
  status: RoomStatus = 'lobby';
  players: RoomPlayer[] = [];
  game: GameState | null = null;
  gameId: string | null = null;
  /** Serializes all mutations of this room/game — prevents race conditions */
  queue: Promise<unknown> = Promise.resolve();
  disconnectTimers = new Map<string, NodeJS.Timeout>();

  constructor(
    public code: string,
    public mode: GameMode,
    public hostId: string,
  ) {}

  view(): RoomView {
    return {
      roomCode: this.code,
      mode: this.mode,
      status: this.status,
      hostId: this.hostId,
      gameId: this.gameId,
      players: this.players.map((p) => ({
        playerId: p.userId,
        username: p.username,
        avatar: p.avatar,
        color: p.color,
        isReady: p.isReady,
        isHost: p.userId === this.hostId,
        isConnected: p.isConnected,
      })),
    };
  }

  persist(): void {
    saveRoom({
      roomCode: this.code,
      hostId: this.hostId,
      mode: this.mode,
      status: this.status,
      players: this.players.map((p) => ({
        userId: p.userId,
        username: p.username,
        color: p.color,
      })),
    });
  }
}

export class RoomManager {
  private rooms = new Map<string, Room>();
  private membership = new Map<string, string>(); // userId → roomCode

  get(code: string): Room | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  requireRoomOf(userId: string): Room {
    const code = this.membership.get(userId);
    const room = code ? this.rooms.get(code) : undefined;
    if (!room) throw new GameError('ROOM_NOT_FOUND', 'You are not in a room');
    return room;
  }

  roomOf(userId: string): Room | undefined {
    const code = this.membership.get(userId);
    return code ? this.rooms.get(code) : undefined;
  }

  createRoom(user: AuthUser, mode: GameMode, socketId: string): Room {
    this.leaveRoom(user.userId); // one room per user
    let code = newRoomCode();
    while (this.rooms.has(code)) code = newRoomCode();
    const room = new Room(code, mode, user.userId);
    room.players.push({
      userId: user.userId,
      username: user.username,
      avatar: user.avatar,
      color: PLAYER_COLORS[0],
      isReady: false,
      isConnected: true,
      socketId,
    });
    this.rooms.set(code, room);
    this.membership.set(user.userId, code);
    room.persist();
    return room;
  }

  joinRoom(user: AuthUser, code: string, socketId: string): Room {
    const room = this.get(code);
    if (!room) throw new GameError('ROOM_NOT_FOUND', `No room with code ${code.toUpperCase()}`);

    const existing = room.players.find((p) => p.userId === user.userId);
    if (existing) {
      // Reconnection / second tab: reclaim the seat
      existing.isConnected = true;
      existing.socketId = socketId;
      const timer = room.disconnectTimers.get(user.userId);
      if (timer) {
        clearTimeout(timer);
        room.disconnectTimers.delete(user.userId);
      }
      if (room.game) {
        const gp = room.game.players.find((p) => p.playerId === user.userId);
        if (gp) gp.isConnected = true;
      }
      this.membership.set(user.userId, room.code);
      return room;
    }

    if (room.status !== 'lobby') throw new GameError('ROOM_IN_GAME', 'That game already started');
    if (room.players.length >= room.mode) throw new GameError('ROOM_FULL', 'That room is full');

    this.leaveRoom(user.userId);
    const taken = new Set(room.players.map((p) => p.color));
    const color = PLAYER_COLORS.find((c) => !taken.has(c)) ?? null;
    room.players.push({
      userId: user.userId,
      username: user.username,
      avatar: user.avatar,
      color,
      isReady: false,
      isConnected: true,
      socketId,
    });
    this.membership.set(user.userId, room.code);
    room.persist();
    return room;
  }

  /** Explicit leave. In-game leaves keep the seat reserved (handled as disconnect). */
  leaveRoom(userId: string): Room | undefined {
    const room = this.roomOf(userId);
    if (!room) return undefined;
    this.membership.delete(userId);

    if (room.status === 'lobby' || room.status === 'finished') {
      room.players = room.players.filter((p) => p.userId !== userId);
      if (room.players.length === 0) {
        this.destroyRoom(room);
        return undefined;
      }
      if (room.hostId === userId) room.hostId = room.players[0].userId;
      room.persist();
      return room;
    }

    // In-game: treat as disconnect with a reserved seat
    this.markDisconnected(room, userId);
    return room;
  }

  selectColor(userId: string, color: PlayerColor): Room {
    const room = this.requireRoomOf(userId);
    if (room.status === 'finished') this.resetToLobby(room); // "Play Again" flow
    if (room.status !== 'lobby') throw new GameError('ROOM_IN_GAME', 'The game already started');
    const me = room.players.find((p) => p.userId === userId)!;
    if (room.players.some((p) => p.userId !== userId && p.color === color)) {
      throw new GameError('COLOR_ALREADY_TAKEN', 'Another player already picked that color');
    }
    me.color = color;
    room.persist();
    return room;
  }

  setReady(userId: string, ready: boolean): Room {
    const room = this.requireRoomOf(userId);
    if (room.status === 'finished') this.resetToLobby(room); // "Play Again" flow
    if (room.status !== 'lobby') throw new GameError('ROOM_IN_GAME', 'The game already started');
    const me = room.players.find((p) => p.userId === userId)!;
    if (ready && !me.color) throw new GameError('NOT_READY', 'Pick a color before readying up');
    me.isReady = ready;
    return room;
  }

  startGame(userId: string): Room {
    const room = this.requireRoomOf(userId);
    if (room.hostId !== userId) throw new GameError('NOT_HOST', 'Only the host can start the game');
    if (room.status !== 'lobby') throw new GameError('ROOM_IN_GAME', 'The game already started');
    if (room.players.length !== room.mode) {
      throw new GameError('NOT_READY', `Need exactly ${room.mode} players to start`);
    }
    if (!room.players.every((p) => p.isReady && p.color)) {
      throw new GameError('NOT_READY', 'All players must pick a color and be ready');
    }
    const colors = new Set(room.players.map((p) => p.color));
    if (colors.size !== room.players.length) {
      throw new GameError('COLOR_ALREADY_TAKEN', 'Player colors must be unique');
    }

    room.gameId = newGameId();
    room.game = createGame(
      room.gameId,
      room.code,
      room.mode,
      room.players.map((p) => ({
        playerId: p.userId,
        username: p.username,
        avatar: p.avatar,
        color: p.color!,
      })),
    );
    room.status = 'in-game';
    room.persist();
    snapshotGame(room.game);
    return room;
  }

  /** After a finished game: back to a reusable lobby */
  resetToLobby(room: Room): void {
    room.status = 'lobby';
    room.game = null;
    room.gameId = null;
    for (const p of room.players) p.isReady = false;
    room.players = room.players.filter((p) => p.isConnected);
    if (room.players.length === 0) {
      this.destroyRoom(room);
      return;
    }
    if (!room.players.some((p) => p.userId === room.hostId)) {
      room.hostId = room.players[0].userId;
    }
    room.persist();
  }

  markDisconnected(room: Room, userId: string): void {
    const p = room.players.find((pl) => pl.userId === userId);
    if (!p) return;
    p.isConnected = false;
    p.socketId = null;
    if (room.game) {
      const gp = room.game.players.find((g) => g.playerId === userId);
      if (gp) gp.isConnected = false;
    }

    const graceMs = room.status === 'lobby' ? 60_000 : RECONNECT_GRACE_MS;
    const prev = room.disconnectTimers.get(userId);
    if (prev) clearTimeout(prev);
    room.disconnectTimers.set(
      userId,
      setTimeout(() => {
        room.disconnectTimers.delete(userId);
        if (room.status === 'lobby') {
          this.membership.delete(userId);
          room.players = room.players.filter((pl) => pl.userId !== userId);
          if (room.players.length === 0) {
            this.destroyRoom(room);
          } else if (room.hostId === userId) {
            room.hostId = room.players[0].userId;
          }
          this.onRoomChanged?.(room);
        } else if (room.players.every((pl) => !pl.isConnected)) {
          // Everyone gone past the grace period — tear the game down
          this.destroyRoom(room);
        }
      }, graceMs),
    );
  }

  markConnected(room: Room, userId: string, socketId: string): void {
    const p = room.players.find((pl) => pl.userId === userId);
    if (!p) return;
    p.isConnected = true;
    p.socketId = socketId;
    const timer = room.disconnectTimers.get(userId);
    if (timer) {
      clearTimeout(timer);
      room.disconnectTimers.delete(userId);
    }
    if (room.game) {
      const gp = room.game.players.find((g) => g.playerId === userId);
      if (gp) gp.isConnected = true;
    }
    this.membership.set(userId, room.code);
  }

  buildMatchResult(room: Room): MatchResult | null {
    const g = room.game;
    if (!g || !g.winnerId || !g.finishedAt) return null;
    return {
      gameId: g.gameId,
      winnerId: g.winnerId,
      durationMs: g.finishedAt - g.startedAt,
      players: g.players.map((p) => ({
        playerId: p.playerId,
        username: p.username,
        color: p.color,
        victoryPoints:
          p.victoryPoints + p.devCards.filter((c) => c.type === 'victoryPoint').length,
        stats: p.stats,
        playedKnights: p.playedKnights,
      })),
    };
  }

  private destroyRoom(room: Room): void {
    for (const t of room.disconnectTimers.values()) clearTimeout(t);
    room.disconnectTimers.clear();
    for (const p of room.players) {
      if (this.membership.get(p.userId) === room.code) this.membership.delete(p.userId);
    }
    this.rooms.delete(room.code);
  }

  /** Hook set by the socket layer to broadcast delayed changes (timeouts) */
  onRoomChanged: ((room: Room) => void) | null = null;
}

export const roomManager = new RoomManager();
