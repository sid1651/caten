import { describe, expect, it } from 'vitest';
import { getBoardGraph } from '@catan/shared';
import {
  GameError,
  createGame,
  currentPlayer,
  generateBoard,
  legalSetupRoadEdges,
  legalSetupSettlementVertices,
  lastSetupSettlement,
  placeSetupRoad,
  placeSetupSettlement,
  totalOf,
} from '../src/game-engine';
import { completeSetup, newGame } from './helpers';

const NEIGHBORS = [
  [1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1],
] as const;

describe('board graph', () => {
  const graph = getBoardGraph();

  it('has the standard dimensions: 19 tiles, 54 vertices, 72 edges', () => {
    expect(graph.tiles.size).toBe(19);
    expect(graph.vertices.size).toBe(54);
    expect(graph.edges.size).toBe(72);
    expect(graph.coastalLoop.length).toBe(30);
  });

  it('gives every tile 6 vertices and 6 edges with deterministic ids', () => {
    for (const tile of graph.tiles.values()) {
      expect(tile.vertices).toHaveLength(6);
      expect(new Set(tile.edges).size).toBe(6);
    }
    expect(graph.tiles.has('tile_q0_r0')).toBe(true);
  });
});

describe('board generation', () => {
  it('uses the official tile and token composition', () => {
    const board = generateBoard(7);
    const terrains = board.tiles.map((t) => t.terrain);
    const count = (x: string) => terrains.filter((t) => t === x).length;
    expect(count('forest')).toBe(4);
    expect(count('fields')).toBe(4);
    expect(count('pasture')).toBe(4);
    expect(count('hills')).toBe(3);
    expect(count('mountains')).toBe(3);
    expect(count('desert')).toBe(1);
    const tokens = board.tiles.filter((t) => t.token !== null).map((t) => t.token);
    expect(tokens).toHaveLength(18);
    expect(tokens.filter((t) => t === 7)).toHaveLength(0);
    expect(board.harbors).toHaveLength(9);
    expect(board.harbors.filter((h) => h.type === 'generic')).toHaveLength(4);
  });

  it('is deterministic per seed and puts the robber on the desert', () => {
    const a = generateBoard(123);
    const b = generateBoard(123);
    expect(a).toEqual(b);
    const desert = a.tiles.find((t) => t.terrain === 'desert')!;
    expect(a.robberTileId).toBe(desert.id);
  });

  it('never places 6 and 8 on adjacent tiles', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const board = generateBoard(seed);
      const byCoord = new Map(board.tiles.map((t) => [`${t.coord.q},${t.coord.r}`, t]));
      for (const t of board.tiles) {
        if (t.token !== 6 && t.token !== 8) continue;
        for (const [dq, dr] of NEIGHBORS) {
          const n = byCoord.get(`${t.coord.q + dq},${t.coord.r + dr}`);
          if (n) expect([6, 8]).not.toContain(n.token);
        }
      }
    }
  });
});

describe('setup phase', () => {
  it('follows snake order for 3 players (1,2,3,3,2,1)', () => {
    const state = newGame(3);
    const order: string[] = [];
    while (state.status === 'setup') {
      const pid = currentPlayer(state).playerId;
      order.push(pid);
      placeSetupSettlement(state, pid, legalSetupSettlementVertices(state)[0]);
      placeSetupRoad(state, pid, legalSetupRoadEdges(state, lastSetupSettlement(state, pid)!)[0]);
    }
    const [a, b, c] = [order[0], order[1], order[2]];
    expect(order).toEqual([a, b, c, c, b, a]);
    expect(state.status).toBe('playing');
    expect(currentPlayer(state).playerId).toBe(a);
    expect(state.turnNumber).toBe(1);
  });

  it('follows snake order for 4 players (1,2,3,4,4,3,2,1)', () => {
    const state = newGame(4);
    const order: string[] = [];
    while (state.status === 'setup') {
      const pid = currentPlayer(state).playerId;
      order.push(pid);
      placeSetupSettlement(state, pid, legalSetupSettlementVertices(state)[0]);
      placeSetupRoad(state, pid, legalSetupRoadEdges(state, lastSetupSettlement(state, pid)!)[0]);
    }
    const [a, b, c, d] = [order[0], order[1], order[2], order[3]];
    expect(order).toEqual([a, b, c, d, d, c, b, a]);
  });

  it('rejects placements out of turn', () => {
    const state = newGame(3);
    const notCurrent = state.players.find(
      (p) => p.playerId !== currentPlayer(state).playerId,
    )!;
    expect(() =>
      placeSetupSettlement(state, notCurrent.playerId, legalSetupSettlementVertices(state)[0]),
    ).toThrowError(GameError);
  });

  it('enforces the distance rule during setup', () => {
    const state = newGame(3);
    const graph = getBoardGraph();
    const pid = currentPlayer(state).playerId;
    const vertex = legalSetupSettlementVertices(state)[0];
    placeSetupSettlement(state, pid, vertex);
    placeSetupRoad(state, pid, legalSetupRoadEdges(state, vertex)[0]);
    const neighbor = graph.vertices.get(vertex)!.vertices[0];
    const nextPid = currentPlayer(state).playerId;
    expect(() => placeSetupSettlement(state, nextPid, neighbor)).toThrowError(/distance/i);
    expect(() => placeSetupSettlement(state, nextPid, vertex)).toThrowError(GameError);
    expect(legalSetupSettlementVertices(state)).not.toContain(neighbor);
  });

  it('requires the setup road to touch the new settlement', () => {
    const state = newGame(3);
    const graph = getBoardGraph();
    const pid = currentPlayer(state).playerId;
    const vertex = legalSetupSettlementVertices(state)[0];
    placeSetupSettlement(state, pid, vertex);
    const farEdge = [...graph.edges.values()].find(
      (e) => e.a !== vertex && e.b !== vertex,
    )!;
    expect(() => placeSetupRoad(state, pid, farEdge.id)).toThrowError(/connect/i);
  });

  it('grants starting resources for the second settlement only', () => {
    const state = newGame(3);
    completeSetup(state);
    const graph = getBoardGraph();
    // The last `mode` settlements are the second-round ones
    const second = state.buildings.slice(state.mode);
    for (const b of second.slice(0, state.mode)) {
      const p = state.players.find((pl) => pl.playerId === b.playerId)!;
      const expected = graph.vertices
        .get(b.vertexId)!
        .tiles.map((tid) => state.board.tiles.find((t) => t.id === tid)!)
        .filter((t) => t.terrain !== 'desert').length;
      expect(totalOf(p.resources)).toBe(expected);
    }
  });

  it('creates a game only with the exact player count', () => {
    expect(() =>
      createGame('g', 'ABC123', 4, [
        { playerId: 'p1', username: 'A', avatar: 'x', color: 'red' },
        { playerId: 'p2', username: 'B', avatar: 'x', color: 'blue' },
        { playerId: 'p3', username: 'C', avatar: 'x', color: 'white' },
      ]),
    ).toThrowError(GameError);
  });
});
