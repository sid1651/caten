import mongoose, { Schema } from 'mongoose';

// Mongoose models — used when MONGODB_URI is configured. Live game state is
// authoritative in memory; Mongo stores identities, room metadata, game
// snapshots (for recovery/analytics) and finished match history.

const userSchema = new Schema(
  {
    userId: { type: String, required: true, unique: true, index: true },
    username: { type: String, required: true },
    avatar: { type: String, default: '🧙' },
    gamesPlayed: { type: Number, default: 0 },
    gamesWon: { type: Number, default: 0 },
  },
  { timestamps: true },
);

const gameRoomSchema = new Schema(
  {
    roomCode: { type: String, required: true, unique: true, index: true },
    hostId: { type: String, required: true },
    playerLimit: { type: Number, enum: [3, 4], required: true },
    players: [
      {
        userId: String,
        username: String,
        color: String,
      },
    ],
    status: { type: String, enum: ['lobby', 'in-game', 'finished'], default: 'lobby' },
  },
  { timestamps: true },
);

const gameSchema = new Schema(
  {
    gameId: { type: String, required: true, unique: true, index: true },
    roomCode: { type: String, required: true },
    mode: { type: Number, enum: [3, 4], required: true },
    boardSeed: { type: Number, required: true },
    players: [{ userId: String, username: String, color: String }],
    /** Periodic JSON snapshot of the authoritative state */
    state: { type: Schema.Types.Mixed },
    status: { type: String, default: 'playing' },
    winnerId: { type: String, default: null },
  },
  { timestamps: true },
);

const matchHistorySchema = new Schema(
  {
    gameId: { type: String, required: true, index: true },
    winnerId: { type: String, required: true },
    durationMs: { type: Number, required: true },
    players: [
      {
        userId: String,
        username: String,
        color: String,
        victoryPoints: Number,
        roadsBuilt: Number,
        settlementsBuilt: Number,
        citiesBuilt: Number,
        tradesCompleted: Number,
        devCardsPlayed: Number,
        playedKnights: Number,
      },
    ],
  },
  { timestamps: true },
);

export const UserModel = mongoose.model('User', userSchema);
export const GameRoomModel = mongoose.model('GameRoom', gameRoomSchema);
export const GameModel = mongoose.model('Game', gameSchema);
export const MatchHistoryModel = mongoose.model('MatchHistory', matchHistorySchema);
