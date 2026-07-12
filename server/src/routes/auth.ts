import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { customAlphabet } from 'nanoid';
import { guestAuthSchema } from '@catan/shared';
import { env } from '../config/env';
import { upsertUser } from '../services/persistence';

const newUserId = customAlphabet('abcdefghijklmnopqrstuvwxyz0123456789', 16);

export const authRouter = Router();

const AVATARS = ['🧙', '⚔️', '🛡️', '🏹', '👑', '🐉', '🦅', '🌾', '⛏️', '🚢'];

/**
 * Guest identity: issues a signed JWT for a display name. An existing token
 * may be presented to keep the same userId across name changes.
 */
authRouter.post('/guest', (req, res) => {
  const parsed = guestAuthSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      code: 'INVALID_ACTION',
      message: parsed.error.issues[0]?.message ?? 'Invalid username',
    });
    return;
  }
  const { username } = parsed.data;
  const avatar =
    parsed.data.avatar && AVATARS.includes(parsed.data.avatar)
      ? parsed.data.avatar
      : AVATARS[Math.floor(Math.random() * AVATARS.length)];

  // Keep a stable userId if the client already has a valid token
  let userId = newUserId();
  const prior = req.headers.authorization?.replace(/^Bearer /, '');
  if (prior) {
    try {
      const decoded = jwt.verify(prior, env.jwtSecret) as { userId?: string };
      if (decoded.userId) userId = decoded.userId;
    } catch {
      // expired/invalid — issue a fresh identity
    }
  }

  const token = jwt.sign({ userId, username, avatar }, env.jwtSecret, { expiresIn: '7d' });
  upsertUser(userId, username, avatar);
  res.json({ success: true, data: { token, userId, username, avatar } });
});
