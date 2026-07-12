import mongoose from 'mongoose';
import type { GameState, MatchResult } from '@catan/shared';
import { env } from '../config/env';
import { GameModel, GameRoomModel, MatchHistoryModel, UserModel } from '../models/index';

let connected = false;

export async function connectMongo(): Promise<void> {
  if (!env.mongoUri) {
    console.log('[db] MONGODB_URI not set — running with in-memory state only');
    return;
  }
  try {
    await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 5000 });
    connected = true;
    console.log('[db] connected to MongoDB');
  } catch (e) {
    console.warn('[db] MongoDB connection failed — continuing in-memory:', (e as Error).message);
  }
}

export const isDbConnected = (): boolean => connected;

const swallow = (label: string) => (e: unknown) =>
  console.warn(`[db] ${label} failed:`, (e as Error).message);

export function upsertUser(userId: string, username: string, avatar: string): void {
  if (!connected) return;
  UserModel.updateOne(
    { userId },
    { $set: { username, avatar }, $setOnInsert: { gamesPlayed: 0, gamesWon: 0 } },
    { upsert: true },
  )
    .exec()
    .catch(swallow('upsertUser'));
}

export function saveRoom(room: {
  roomCode: string;
  hostId: string;
  mode: number;
  status: string;
  players: { userId: string; username: string; color: string | null }[];
}): void {
  if (!connected) return;
  GameRoomModel.updateOne(
    { roomCode: room.roomCode },
    {
      $set: {
        hostId: room.hostId,
        playerLimit: room.mode,
        status: room.status,
        players: room.players.map((p) => ({
          userId: p.userId,
          username: p.username,
          color: p.color ?? undefined,
        })),
      },
    },
    { upsert: true },
  )
    .exec()
    .catch(swallow('saveRoom'));
}

const snapshotTimers = new Map<string, NodeJS.Timeout>();

/** Debounced snapshot of the live state (recovery/analytics, not authority) */
export function snapshotGame(state: GameState): void {
  if (!connected) return;
  const prev = snapshotTimers.get(state.gameId);
  if (prev) clearTimeout(prev);
  snapshotTimers.set(
    state.gameId,
    setTimeout(() => {
      snapshotTimers.delete(state.gameId);
      GameModel.updateOne(
        { gameId: state.gameId },
        {
          $set: {
            roomCode: state.roomCode,
            mode: state.mode,
            boardSeed: state.board.seed,
            players: state.players.map((p) => ({
              userId: p.playerId,
              username: p.username,
              color: p.color,
            })),
            state: JSON.parse(JSON.stringify(state)),
            status: state.status,
            winnerId: state.winnerId,
          },
        },
        { upsert: true },
      )
        .exec()
        .catch(swallow('snapshotGame'));
    }, 2000),
  );
}

export function saveMatchResult(result: MatchResult): void {
  if (!connected) return;
  MatchHistoryModel.create({
    gameId: result.gameId,
    winnerId: result.winnerId,
    durationMs: result.durationMs,
    players: result.players.map((p) => ({
      userId: p.playerId,
      username: p.username,
      color: p.color,
      victoryPoints: p.victoryPoints,
      roadsBuilt: p.stats.roadsBuilt,
      settlementsBuilt: p.stats.settlementsBuilt,
      citiesBuilt: p.stats.citiesBuilt,
      tradesCompleted: p.stats.tradesCompleted,
      devCardsPlayed: p.stats.devCardsPlayed,
      playedKnights: p.playedKnights,
    })),
  }).catch(swallow('saveMatchResult'));

  for (const p of result.players) {
    UserModel.updateOne(
      { userId: p.playerId },
      { $inc: { gamesPlayed: 1, gamesWon: p.playerId === result.winnerId ? 1 : 0 } },
    )
      .exec()
      .catch(swallow('updateUserStats'));
  }
}
