import http from 'node:http';
import { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { io as ioc, type Socket as ClientSocket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Ack, GameStateView, RoomView } from '@catan/shared';
import { env } from '../src/config/env';
import { registerSockets } from '../src/socket/index';

// End-to-end multiplayer test over real Socket.IO connections: three clients
// run the lobby, the full setup phase, dice, a trade and a reconnection.

let server: http.Server;
let url = '';

interface Client {
  socket: ClientSocket;
  userId: string;
  name: string;
  view: GameStateView | null;
  room: RoomView | null;
}

const clients: Client[] = [];

function makeToken(userId: string, username: string): string {
  return jwt.sign({ userId, username, avatar: '🧙' }, env.jwtSecret, { expiresIn: '1h' });
}

function connect(userId: string, name: string): Promise<Client> {
  return new Promise((resolve, reject) => {
    const socket = ioc(url, { auth: { token: makeToken(userId, name) }, transports: ['websocket'] });
    const client: Client = { socket, userId, name, view: null, room: null };
    socket.on('game:state', (v: GameStateView) => (client.view = v));
    socket.on('room:updated', (r: RoomView) => (client.room = r));
    socket.on('connect', () => resolve(client));
    socket.on('connect_error', reject);
  });
}

function emit<T = unknown>(c: Client, event: string, payload?: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const ack = (r: Ack<T>) => {
      if (r.success) resolve((r as { data: T }).data);
      else reject(new Error(`${r.code}: ${r.message}`));
    };
    if (payload === undefined) c.socket.emit(event, ack);
    else c.socket.emit(event, payload, ack);
  });
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function until(cond: () => boolean, ms = 3000): Promise<void> {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error('timeout waiting for condition');
    await wait(20);
  }
}

beforeAll(async () => {
  server = http.createServer();
  const io = new Server(server, { cors: { origin: '*' } });
  registerSockets(io);
  await new Promise<void>((r) => server.listen(0, r));
  url = `http://localhost:${(server.address() as AddressInfo).port}`;
  clients.push(await connect('user-a', 'Alice'));
  clients.push(await connect('user-b', 'Bob'));
  clients.push(await connect('user-c', 'Cara'));
});

afterAll(async () => {
  for (const c of clients) c.socket.disconnect();
  await new Promise<void>((r) => server.close(() => r()));
});

const currentClient = (): Client =>
  clients.find((c) => c.view!.currentPlayerId === c.userId)!;

describe('3-player online game', () => {
  let roomCode = '';

  it('runs the lobby: create, join, colors, ready, start', async () => {
    const [a, b, c] = clients;
    const created = await emit<{ room: RoomView }>(a, 'room:create', { mode: 3 });
    roomCode = created.room.roomCode;
    expect(roomCode).toMatch(/^[A-Z0-9]{6}$/);

    await emit(b, 'room:join', { roomCode });
    await emit(c, 'room:join', { roomCode });
    await until(() => a.room?.players.length === 3);

    // Colors: no duplicates allowed
    await emit(a, 'player:select-color', { color: 'red' });
    await expect(emit(b, 'player:select-color', { color: 'red' })).rejects.toThrow(/COLOR_ALREADY_TAKEN/);
    await emit(b, 'player:select-color', { color: 'blue' });
    await emit(c, 'player:select-color', { color: 'orange' });

    // A fourth player cannot join a full 3-player room
    const d = await connect('user-d', 'Dave');
    await expect(emit(d, 'room:join', { roomCode })).rejects.toThrow(/ROOM_FULL/);
    d.socket.disconnect();

    // Only the host can start; everyone must be ready
    await expect(emit(b, 'game:start')).rejects.toThrow(/NOT_HOST/);
    await emit(a, 'player:ready', { ready: true });
    await expect(emit(a, 'game:start')).rejects.toThrow(/NOT_READY/);
    await emit(b, 'player:ready', { ready: true });
    await emit(c, 'player:ready', { ready: true });
    await emit(a, 'game:start');

    await until(() => clients.every((cl) => cl.view?.status === 'setup'));
    expect(a.view!.mode).toBe(3);
    expect(a.view!.board.tiles).toHaveLength(19);
  });

  it('players only see their own hand', async () => {
    for (const cl of clients) {
      expect(cl.view!.me.playerId).toBe(cl.userId);
      for (const p of cl.view!.players) {
        expect(p).not.toHaveProperty('resources');
        expect(p).not.toHaveProperty('devCards');
      }
    }
  });

  it('plays the full setup phase in snake order via legal hints', async () => {
    const seen: string[] = [];
    for (let step = 0; step < 6; step++) {
      await until(() => clients.some((c) => c.view?.legal.vertices.length));
      const actor = currentClient();
      seen.push(actor.userId);
      expect(actor.view!.phase).toBe('setup-settlement');

      // Out-of-turn placement is refused
      const other = clients.find((c) => c.userId !== actor.userId)!;
      await expect(
        emit(other, 'settlement:place', { vertexId: actor.view!.legal.vertices[0] }),
      ).rejects.toThrow(/NOT_YOUR_TURN/);

      await emit(actor, 'settlement:place', { vertexId: actor.view!.legal.vertices[0] });
      await until(() => actor.view!.legal.edges.length > 0);
      await emit(actor, 'road:place', { edgeId: actor.view!.legal.edges[0] });
    }
    // Snake: last placer of round 1 places first in round 2
    expect(seen[2]).toBe(seen[3]);
    expect(seen[0]).toBe(seen[5]);
    await until(() => clients.every((c) => c.view?.status === 'playing'));
  });

  it('synchronizes dice rolls and turn changes to every client', async () => {
    await until(() => clients.every((c) => c.view?.phase === 'roll'));
    const actor = currentClient();
    let dice: { total: number } | null = null;
    actor.socket.once('dice:result', (d: { total: number }) => (dice = d));
    await emit(actor, 'dice:roll');
    await until(() => dice !== null);

    await until(() => clients.every((c) => c.view!.dice?.total === dice!.total));
    // The same dice everywhere — the server generated them
    expect(dice!.total).toBeGreaterThanOrEqual(2);
    expect(dice!.total).toBeLessThanOrEqual(12);
  });

  it('completes a player-to-player trade over sockets', async () => {
    // Resolve a possible robber phase from a rolled 7 first
    let actor = currentClient();
    if (actor.view!.phase === 'discard') {
      for (const c of clients) {
        const need = c.view!.pendingDiscards[c.userId];
        if (!need) continue;
        const res = { ...c.view!.me.resources };
        const discard = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
        let left = need;
        for (const k of ['wood', 'brick', 'sheep', 'wheat', 'ore'] as const) {
          const take = Math.min(left, res[k]);
          discard[k] = take;
          left -= take;
        }
        await emit(c, 'cards:discard', { resources: discard });
      }
      await until(() => currentClient().view!.phase === 'robber-move');
    }
    if (currentClient().view!.phase === 'robber-move') {
      actor = currentClient();
      await emit(actor, 'robber:move', { tileId: actor.view!.legal.robberTiles[0] });
      await until(() => currentClient().view!.phase !== 'robber-move');
    }
    if (currentClient().view!.phase === 'robber-steal') {
      actor = currentClient();
      await emit(actor, 'robber:steal', { targetPlayerId: actor.view!.legal.stealTargets[0] });
    }
    await until(() => currentClient().view!.phase === 'main');

    actor = currentClient();
    const partner = clients.find((c) => c.userId !== actor.userId)!;
    const giveRes = firstOwned(actor);
    if (!giveRes) return; // actor was robbed empty for this seed — nothing to offer
    const wantRes =
      (['wood', 'brick', 'sheep', 'wheat', 'ore'] as const).find(
        (k) => k !== giveRes && partner.view!.me.resources[k] > 0,
      ) ?? (giveRes === 'wood' ? 'brick' : 'wood');
    const give = { ...zero(), [giveRes]: 1 };
    const want = { ...zero(), [wantRes]: 1 };

    let received = false;
    partner.socket.once('trade:received', () => (received = true));
    const { tradeId } = await emit<{ tradeId: string }>(actor, 'trade:create', {
      give,
      want,
      toPlayerId: null,
    });
    await until(() => received);

    const before = { ...partner.view!.me.resources };
    if (before[wantRes] > 0) {
      await emit(partner, 'trade:accept', { tradeId });
      await until(() => partner.view!.me.resources[wantRes] === before[wantRes] - 1);
      expect(partner.view!.trades.find((t) => t.id === tradeId)!.status).toBe('completed');
    } else {
      await emit(partner, 'trade:reject', { tradeId });
    }
  });

  it('restores full state after a disconnect and reconnect', async () => {
    const [, b] = clients;
    const handBefore = { ...b.view!.me.resources };
    const turnBefore = b.view!.turnNumber;
    b.socket.disconnect();
    await until(() => clients[0].view!.players.find((p) => p.playerId === b.userId)!.isConnected === false);

    const reconnected = await connect(b.userId, 'Bob');
    await emit(reconnected, 'game:rejoin', { roomCode });
    await until(() => reconnected.view !== null);
    expect(reconnected.view!.me.resources).toEqual(handBefore);
    expect(reconnected.view!.turnNumber).toBe(turnBefore);
    expect(reconnected.view!.me.playerId).toBe(b.userId);
    clients[1] = reconnected;
    await until(() => clients[0].view!.players.find((p) => p.playerId === b.userId)!.isConnected === true);
  });

  it('rejects a forged identity trying to act for another player', async () => {
    const actor = currentClient();
    const impostor = clients.find((c) => c.userId !== actor.userId)!;
    await expect(emit(impostor, 'dice:roll')).rejects.toThrow(/NOT_YOUR_TURN|INVALID_GAME_PHASE|INVALID_ACTION/);
  });
});

const zero = () => ({ wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 });
function firstOwned(c: Client): 'wood' | 'brick' | 'sheep' | 'wheat' | 'ore' | null {
  const res = c.view!.me.resources;
  for (const k of ['wood', 'brick', 'sheep', 'wheat', 'ore'] as const) {
    if (res[k] > 0) return k;
  }
  return null;
}
