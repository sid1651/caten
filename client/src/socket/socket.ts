import { io, type Socket } from 'socket.io-client';
import type { Ack, ClientToServerEvents, ServerToClientEvents } from '@catan/shared';
import { loadSession } from '../services/api';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: GameSocket | null = null;

export function getSocket(): GameSocket {
  if (socket) return socket;
  socket = io({
    autoConnect: false,
    transports: ['websocket', 'polling'],
    auth: (cb) => cb({ token: loadSession()?.token ?? '' }),
    reconnection: true,
    reconnectionDelay: 500,
    reconnectionDelayMax: 4000,
  });
  return socket;
}

export function connectSocket(): GameSocket {
  const s = getSocket();
  if (!s.connected) s.connect();
  return s;
}

export function resetSocket(): void {
  socket?.disconnect();
  socket = null;
}

export class ServerError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Promise wrapper around ack-style emits with a safety timeout */
export function emitAck<T = unknown>(event: string, payload?: unknown): Promise<T> {
  const s = connectSocket();
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new ServerError('TIMEOUT', 'The server did not respond')), 10000);
    const ack = (r: Ack<T>) => {
      clearTimeout(timer);
      if (r.success) resolve((r as { data: T }).data);
      else reject(new ServerError(r.code, r.message));
    };
    // Events without payloads take the ack as the first argument
    if (payload === undefined) (s as Socket).emit(event, ack);
    else (s as Socket).emit(event, payload, ack);
  });
}
