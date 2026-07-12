import jwt from 'jsonwebtoken';
import type { Socket } from 'socket.io';
import { env } from '../config/env';
import type { AuthUser } from '../services/rooms';

export interface AuthedSocket extends Socket {
  data: { user: AuthUser };
}

/** Socket.IO middleware: every connection must present a valid JWT */
export function socketAuth(socket: Socket, next: (err?: Error) => void): void {
  const token = socket.handshake.auth?.token as string | undefined;
  if (!token) {
    next(new Error('UNAUTHORIZED'));
    return;
  }
  try {
    const decoded = jwt.verify(token, env.jwtSecret) as {
      userId: string;
      username: string;
      avatar: string;
    };
    socket.data.user = {
      userId: decoded.userId,
      username: decoded.username,
      avatar: decoded.avatar ?? '🧙',
    };
    next();
  } catch {
    next(new Error('UNAUTHORIZED'));
  }
}
