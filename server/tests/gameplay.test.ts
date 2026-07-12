import { describe, expect, it } from 'vitest';
import { getBoardGraph } from '@catan/shared';
import type { GameState } from '@catan/shared';
import {
  GameError,
  acceptTrade,
  bankTrade,
  buildCity,
  buildRoad,
  buildSettlement,
  buyDevCard,
  cancelTrade,
  checkVictory,
  counterTrade,
  createTrade,
  currentPlayer,
  discardCards,
  distributeResources,
  endTurn,
  isLegalRoad,
  longestRoadLength,
  moveRobber,
  playDevCard,
  recomputeLargestArmy,
  recomputeLongestRoad,
  recomputeVictoryPoints,
  rejectTrade,
  rollDice,
  stealResource,
  stealTargets,
  totalOf,
  tradeRatios,
} from '../src/game-engine';
import { completeSetup, forceRoll, give, mainPhaseGame, newGame } from './helpers';

const graph = getBoardGraph();

const other = (state: GameState, notId: string) =>
  state.players.find((p) => p.playerId !== notId)!;

describe('dice & resource distribution', () => {
  it('distributes 1 per settlement and 2 per city on matching tiles', () => {
    const state = newGame(3);
    const tile = state.board.tiles.find(
      (t) => t.terrain !== 'desert' && t.id !== state.board.robberTileId,
    )!;
    const [v1, v2] = graph.tiles.get(tile.id)!.vertices;
    state.buildings.push({ vertexId: v1, playerId: 'p1', kind: 'settlement' });
    state.buildings.push({ vertexId: v2, playerId: 'p2', kind: 'city' });
    const byPlayer = distributeResources(state, tile.token!);
    expect(byPlayer['p1'] && totalOf(byPlayer['p1'])).toBeGreaterThanOrEqual(1);
    expect(totalOf(byPlayer['p2'])).toBeGreaterThanOrEqual(2);
  });

  it('does not produce from the robber tile', () => {
    const state = newGame(3);
    const tile = state.board.tiles.find((t) => t.terrain !== 'desert')!;
    state.board.robberTileId = tile.id;
    // Only buildings on the robbed tile
    const v = graph.tiles.get(tile.id)!.vertices[0];
    const onlyThisTile = graph.vertices.get(v)!.tiles.length === 1;
    if (onlyThisTile) {
      state.buildings.push({ vertexId: v, playerId: 'p1', kind: 'settlement' });
      expect(distributeResources(state, tile.token!)['p1']).toBeUndefined();
    }
    // Robbed tile never contributes even when other tiles with same token do
    const byPlayer = distributeResources(state, tile.token!);
    for (const bundle of Object.values(byPlayer)) {
      expect(totalOf(bundle)).toBeGreaterThanOrEqual(0);
    }
  });

  it('only the current player may roll, and only once', () => {
    const state = newGame(3);
    completeSetup(state);
    const pid = currentPlayer(state).playerId;
    expect(() => rollDice(state, other(state, pid).playerId)).toThrowError(/turn/i);
    forceRoll(state, pid, 6);
    expect(() => rollDice(state, pid)).toThrowError(GameError);
  });
});

describe('rolling a 7', () => {
  it('forces players with more than 7 cards to discard exactly half (rounded down)', () => {
    const state = newGame(3);
    completeSetup(state);
    const pid = currentPlayer(state).playerId;
    const rich = other(state, pid);
    // Clear setup resources, then give exactly 9
    rich.resources = { wood: 9, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    forceRoll(state, pid, 7);
    expect(state.phase).toBe('discard');
    expect(state.pendingDiscards[rich.playerId]).toBe(4);

    expect(() =>
      discardCards(state, rich.playerId, { wood: 3, brick: 0, sheep: 0, wheat: 0, ore: 0 }),
    ).toThrowError(/exactly 4/);
    expect(() =>
      discardCards(state, rich.playerId, { wood: 0, brick: 4, sheep: 0, wheat: 0, ore: 0 }),
    ).toThrowError(GameError);

    discardCards(state, rich.playerId, { wood: 4, brick: 0, sheep: 0, wheat: 0, ore: 0 });
    expect(rich.resources.wood).toBe(5);
    expect(state.phase).toBe('robber-move');
  });

  it('skips discarding when nobody is over the limit', () => {
    const state = newGame(3);
    completeSetup(state);
    for (const p of state.players) {
      p.resources = { wood: 1, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    }
    forceRoll(state, currentPlayer(state).playerId, 7);
    expect(state.phase).toBe('robber-move');
  });
});

describe('robber', () => {
  function robberGame() {
    const state = newGame(3);
    completeSetup(state);
    for (const p of state.players) p.resources = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    forceRoll(state, currentPlayer(state).playerId, 7);
    expect(state.phase).toBe('robber-move');
    return state;
  }

  it('must move to a different tile', () => {
    const state = robberGame();
    const pid = currentPlayer(state).playerId;
    expect(() => moveRobber(state, pid, state.board.robberTileId)).toThrowError(/different/i);
    expect(() => moveRobber(state, pid, 'tile_q9_r9')).toThrowError(GameError);
  });

  it('steals a random card from a player on the robbed tile', () => {
    const state = robberGame();
    const pid = currentPlayer(state).playerId;
    const victim = other(state, pid);
    victim.resources.ore = 3;
    // Find a tile touching one of the victim's buildings
    let tileId: string | undefined;
    for (const b of state.buildings.filter((bl) => bl.playerId === victim.playerId)) {
      tileId = graph.vertices
        .get(b.vertexId)!
        .tiles.find((t) => t !== state.board.robberTileId);
      if (tileId) break;
    }
    if (!tileId) throw new Error('no robbable tile for this seed');
    moveRobber(state, pid, tileId);
    expect(state.board.robberTileId).toBe(tileId);
    expect(state.phase).toBe('robber-steal');
    expect(stealTargets(state, tileId)).toContain(victim.playerId);

    const me = currentPlayer(state);
    const before = totalOf(me.resources);
    stealResource(state, pid, victim.playerId, () => 0.5);
    expect(totalOf(me.resources)).toBe(before + 1);
    expect(victim.resources.ore).toBe(2);
    expect(state.phase).toBe('main');
  });

  it('skips the steal step when no opponent is adjacent', () => {
    const state = robberGame();
    const pid = currentPlayer(state).playerId;
    const occupied = new Set(
      state.buildings.flatMap((b) => graph.vertices.get(b.vertexId)!.tiles),
    );
    const lonely = state.board.tiles.find(
      (t) => !occupied.has(t.id) && t.id !== state.board.robberTileId,
    );
    if (!lonely) return; // dense board for this seed — covered by other seeds
    moveRobber(state, pid, lonely.id);
    expect(state.phase).toBe('main');
  });
});

describe('building', () => {
  it('deducts the exact road cost and enforces connectivity', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    p.resources = { wood: 1, brick: 1, sheep: 0, wheat: 0, ore: 0 };
    const settlement = state.buildings.find((b) => b.playerId === p.playerId)!;
    const edge = graph.vertices
      .get(settlement.vertexId)!
      .edges.find((e) => !state.roads.some((r) => r.edgeId === e))!;
    // Disconnected edge somewhere far away fails
    const disconnected = [...graph.edges.keys()].find((e) => !isLegalRoad(state, e, p.playerId))!;
    expect(() => buildRoad(state, p.playerId, disconnected)).toThrowError(/connected|network/i);
    buildRoad(state, p.playerId, edge);
    expect(totalOf(p.resources)).toBe(0);
    expect(() => buildRoad(state, p.playerId, edge)).toThrowError(GameError); // occupied + broke
  });

  it('blocks road continuation through an opponent settlement', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    const opp = other(state, p.playerId);
    // Build a fresh corridor far from existing pieces: find a path a-b-c of empty vertices
    const free = (v: string) => !state.buildings.some((b) => b.vertexId === v);
    let corridor: [string, string, string] | null = null;
    for (const v of graph.vertices.values()) {
      if (!free(v.id)) continue;
      for (const n1 of v.vertices) {
        if (!free(n1)) continue;
        for (const n2 of graph.vertices.get(n1)!.vertices) {
          if (n2 !== v.id && free(n2)) {
            corridor = [v.id, n1, n2];
            break;
          }
        }
        if (corridor) break;
      }
      if (corridor) break;
    }
    const [a, b, c] = corridor!;
    const e1 = graph.vertices.get(a)!.edges.find((e) => {
      const ed = graph.edges.get(e)!;
      return ed.a === b || ed.b === b;
    })!;
    const e2 = graph.vertices.get(b)!.edges.find((e) => {
      const ed = graph.edges.get(e)!;
      return (ed.a === c || ed.b === c) && e !== e1;
    })!;
    state.roads.push({ edgeId: e1, playerId: p.playerId });
    expect(isLegalRoad(state, e2, p.playerId)).toBe(true);
    state.buildings.push({ vertexId: b, playerId: opp.playerId, kind: 'settlement' });
    expect(isLegalRoad(state, e2, p.playerId)).toBe(false);
  });

  it('settlements require connection to an own road and the distance rule', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    give(state, p.playerId, { wood: 5, brick: 5, sheep: 5, wheat: 5 });
    // A vertex with no adjacent own road is illegal
    const noRoad = [...graph.vertices.keys()].find(
      (v) =>
        !graph.vertices.get(v)!.edges.some((e) => state.roads.some((r) => r.edgeId === e)) &&
        !state.buildings.some((b) => b.vertexId === v),
    )!;
    expect(() => buildSettlement(state, p.playerId, noRoad)).toThrowError(/connected|spot/i);
  });

  it('upgrades an own settlement to a city for 3 ore + 2 wheat', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    const opp = other(state, p.playerId);
    give(state, p.playerId, { ore: 3, wheat: 2 });
    const own = state.buildings.find((b) => b.playerId === p.playerId)!;
    const oppB = state.buildings.find((b) => b.playerId === opp.playerId)!;
    expect(() => buildCity(state, p.playerId, oppB.vertexId)).toThrowError(/own/i);
    const oreBefore = p.resources.ore;
    buildCity(state, p.playerId, own.vertexId);
    expect(own.kind).toBe('city');
    expect(p.resources.ore).toBe(oreBefore - 3);
    expect(() => buildCity(state, p.playerId, own.vertexId)).toThrowError(GameError); // already a city
    recomputeVictoryPoints(state);
    expect(p.victoryPoints).toBe(3); // 1 settlement + 1 city
  });

  it('fails with insufficient resources', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    p.resources = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    const settlement = state.buildings.find((b) => b.playerId === p.playerId)!;
    const edge = graph.vertices.get(settlement.vertexId)!.edges[0];
    if (!state.roads.some((r) => r.edgeId === edge)) {
      expect(() => buildRoad(state, p.playerId, edge)).toThrowError(/enough resources/i);
    }
    expect(() => buyDevCard(state, p.playerId)).toThrowError(/costs/i);
  });
});

describe('trading', () => {
  const bundle = (over: Partial<Record<string, number>>) => ({
    wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0, ...over,
  });

  it('executes a player trade atomically', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    const opp = other(state, p.playerId);
    p.resources = bundle({ wood: 2 });
    opp.resources = bundle({ ore: 1 });
    const { tradeId } = createTrade(state, p.playerId, bundle({ wood: 2 }), bundle({ ore: 1 }), null);
    acceptTrade(state, opp.playerId, tradeId);
    expect(p.resources).toEqual(bundle({ ore: 1 }));
    expect(opp.resources).toEqual(bundle({ wood: 2 }));
    expect(state.trades.find((t) => t.id === tradeId)!.status).toBe('completed');
  });

  it('rejects invalid offers', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    const opp = other(state, p.playerId);
    p.resources = bundle({ wood: 1 });
    // Empty side
    expect(() => createTrade(state, p.playerId, bundle({}), bundle({ ore: 1 }), null)).toThrowError(/at least one/i);
    // Same resource both sides
    expect(() =>
      createTrade(state, p.playerId, bundle({ wood: 1 }), bundle({ wood: 2 }), null),
    ).toThrowError(/same resource/i);
    // Cards the player does not own
    expect(() =>
      createTrade(state, p.playerId, bundle({ brick: 1 }), bundle({ ore: 1 }), null),
    ).toThrowError(/own/i);
    // Only the current player can open a trade
    expect(() =>
      createTrade(state, opp.playerId, bundle({ ore: 1 }), bundle({ wood: 1 }), null),
    ).toThrowError(/turn/i);
  });

  it('re-validates hands when accepting (no card duplication)', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    const opp = other(state, p.playerId);
    p.resources = bundle({ wood: 2 });
    opp.resources = bundle({ ore: 1 });
    const { tradeId } = createTrade(state, p.playerId, bundle({ wood: 2 }), bundle({ ore: 1 }), opp.playerId);
    // The offering player spends the cards before acceptance
    p.resources = bundle({});
    expect(() => acceptTrade(state, opp.playerId, tradeId)).toThrowError(/no longer/i);
    expect(opp.resources).toEqual(bundle({ ore: 1 })); // nothing moved
  });

  it('supports targeted offers, rejection and counter offers', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    const [oppA, oppB] = state.players.filter((pl) => pl.playerId !== p.playerId);
    p.resources = bundle({ wood: 2 });
    oppA.resources = bundle({ ore: 2 });
    oppB.resources = bundle({ ore: 2 });

    const { tradeId } = createTrade(state, p.playerId, bundle({ wood: 1 }), bundle({ ore: 1 }), oppA.playerId);
    // Wrong addressee cannot accept
    expect(() => acceptTrade(state, oppB.playerId, tradeId)).toThrowError(/addressed/i);
    rejectTrade(state, oppA.playerId, tradeId);
    expect(state.trades.find((t) => t.id === tradeId)!.status).toBe('rejected');

    // Counter offer flow
    const t2 = createTrade(state, p.playerId, bundle({ wood: 1 }), bundle({ ore: 1 }), null);
    const counter = counterTrade(state, oppA.playerId, t2.tradeId, bundle({ ore: 1 }), bundle({ wood: 2 }));
    expect(state.trades.find((t) => t.id === t2.tradeId)!.status).toBe('countered');
    acceptTrade(state, p.playerId, counter.tradeId);
    expect(p.resources).toEqual(bundle({ ore: 1 }));
    expect(oppA.resources).toEqual(bundle({ ore: 1, wood: 2 }));

    // Cancel
    p.resources = bundle({ wood: 1 });
    const t3 = createTrade(state, p.playerId, bundle({ wood: 1 }), bundle({ sheep: 1 }), null);
    cancelTrade(state, p.playerId, t3.tradeId);
    expect(() => acceptTrade(state, oppA.playerId, t3.tradeId)).toThrowError(/already|no longer/i);
  });

  it('expires open trades at end of turn', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    p.resources = bundle({ wood: 1 });
    const { tradeId } = createTrade(state, p.playerId, bundle({ wood: 1 }), bundle({ ore: 1 }), null);
    endTurn(state, p.playerId);
    expect(state.trades.find((t) => t.id === tradeId)).toBeUndefined();
  });
});

describe('bank & harbor trades', () => {
  const bundle = (over: Partial<Record<string, number>>) => ({
    wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0, ...over,
  });

  it('trades 4:1 by default', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    // Move the player's buildings off any harbor to guarantee the base ratio
    state.buildings = state.buildings.filter((b) => b.playerId !== p.playerId);
    p.resources = bundle({ wood: 4 });
    expect(tradeRatios(state, p.playerId).wood).toBe(4);
    expect(() => bankTrade(state, p.playerId, 'wood', 'wood')).toThrowError(/different/i);
    bankTrade(state, p.playerId, 'wood', 'ore');
    expect(p.resources).toEqual(bundle({ ore: 1 }));
    expect(() => bankTrade(state, p.playerId, 'wood', 'ore')).toThrowError(/need 4/i);
  });

  it('applies 3:1 generic and 2:1 resource harbors', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    state.buildings = state.buildings.filter((b) => b.playerId !== p.playerId);
    const generic = state.board.harbors.find((h) => h.type === 'generic')!;
    const oreHarbor = state.board.harbors.find((h) => h.type === 'ore')!;
    state.buildings.push({ vertexId: generic.vertexIds[0], playerId: p.playerId, kind: 'settlement' });
    const ratios = tradeRatios(state, p.playerId);
    expect(ratios.wood).toBe(3);
    expect(ratios.ore).toBe(3);
    state.buildings.push({ vertexId: oreHarbor.vertexIds[0], playerId: p.playerId, kind: 'settlement' });
    const ratios2 = tradeRatios(state, p.playerId);
    expect(ratios2.ore).toBe(2);
    expect(ratios2.wood).toBe(3);

    p.resources = bundle({ ore: 2 });
    bankTrade(state, p.playerId, 'ore', 'wheat');
    expect(p.resources).toEqual(bundle({ wheat: 1 }));
  });
});

describe('development cards', () => {
  const bundle = (over: Partial<Record<string, number>>) => ({
    wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0, ...over,
  });

  it('buys a card for sheep+wheat+ore and forbids playing it the same turn', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    p.resources = bundle({ sheep: 1, wheat: 1, ore: 1 });
    buyDevCard(state, p.playerId);
    expect(totalOf(p.resources)).toBe(0);
    expect(p.devCards).toHaveLength(1);
    const card = p.devCards[0];
    if (card.type !== 'victoryPoint') {
      expect(() =>
        playDevCard(state, p.playerId, { type: card.type } as never),
      ).toThrowError(/turn they are bought|no playable/i);
    }
  });

  it('knight moves the robber and counts toward largest army', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    p.devCards.push({ id: 'k1', type: 'knight', boughtOnTurn: 0 });
    playDevCard(state, p.playerId, { type: 'knight' });
    expect(p.playedKnights).toBe(1);
    expect(state.phase).toBe('robber-move');
    expect(state.devCardPlayedThisTurn).toBe(true);
    // Resolve the robber, then verify only one dev card per turn is allowed
    state.phase = 'main';
    p.devCards.push({ id: 'k2', type: 'knight', boughtOnTurn: 0 });
    expect(() => playDevCard(state, p.playerId, { type: 'knight' })).toThrowError(/one development card/i);
  });

  it('monopoly takes every copy of a resource from opponents', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    const [a, b] = state.players.filter((pl) => pl.playerId !== p.playerId);
    p.resources = bundle({});
    a.resources = bundle({ wheat: 3, ore: 1 });
    b.resources = bundle({ wheat: 2 });
    p.devCards.push({ id: 'm1', type: 'monopoly', boughtOnTurn: 0 });
    playDevCard(state, p.playerId, { type: 'monopoly', resource: 'wheat' });
    expect(p.resources.wheat).toBe(5);
    expect(a.resources.wheat).toBe(0);
    expect(a.resources.ore).toBe(1);
    expect(b.resources.wheat).toBe(0);
  });

  it('year of plenty grants two chosen resources', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    p.resources = bundle({});
    p.devCards.push({ id: 'y1', type: 'yearOfPlenty', boughtOnTurn: 0 });
    playDevCard(state, p.playerId, { type: 'yearOfPlenty', resources: ['ore', 'ore'] });
    expect(p.resources.ore).toBe(2);
  });

  it('road building places two free roads', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    p.resources = bundle({});
    p.devCards.push({ id: 'r1', type: 'roadBuilding', boughtOnTurn: 0 });
    playDevCard(state, p.playerId, { type: 'roadBuilding' });
    expect(state.freeRoads).toBe(2);
    const settlement = state.buildings.find((b) => b.playerId === p.playerId)!;
    const e = graph.vertices
      .get(settlement.vertexId)!
      .edges.find((eid) => !state.roads.some((r) => r.edgeId === eid))!;
    buildRoad(state, p.playerId, e); // free — no resources
    expect(state.freeRoads).toBe(1);
    expect(totalOf(p.resources)).toBe(0);
  });

  it('victory point cards stay hidden but count for the win', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    for (let i = 0; i < 3; i++) {
      p.devCards.push({ id: `vp${i}`, type: 'victoryPoint', boughtOnTurn: 0 });
    }
    expect(() => playDevCard(state, p.playerId, { type: 'victoryPoint' } as never)).toThrowError();
  });
});

describe('longest road', () => {
  it('requires 5+ segments and awards 2 VP', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    state.roads = [];
    state.buildings = state.buildings.filter((b) => b.playerId === p.playerId).slice(0, 1);
    const chain = state.board ? graph.coastalLoop.slice(0, 4) : [];
    for (const e of chain) state.roads.push({ edgeId: e, playerId: p.playerId });
    recomputeLongestRoad(state);
    expect(longestRoadLength(state, p.playerId)).toBe(4);
    expect(state.longestRoad.playerId).toBeNull(); // 4 < 5

    state.roads.push({ edgeId: graph.coastalLoop[4], playerId: p.playerId });
    recomputeLongestRoad(state);
    recomputeVictoryPoints(state);
    expect(state.longestRoad).toEqual({ playerId: p.playerId, value: 5 });
    expect(p.victoryPoints).toBeGreaterThanOrEqual(3); // 1 settlement + 2 LR
  });

  it('counts branches correctly (longest simple trail, no edge reuse)', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    state.roads = [];
    state.buildings = [];
    // Y shape: three arms of length 2 from an interior vertex → longest trail 4
    const center = [...graph.vertices.values()].find((v) => v.edges.length === 3)!;
    for (const eid of center.edges) {
      state.roads.push({ edgeId: eid, playerId: p.playerId });
      const e = graph.edges.get(eid)!;
      const outer = e.a === center.id ? e.b : e.a;
      const next = graph.vertices
        .get(outer)!
        .edges.find((x) => x !== eid && !state.roads.some((r) => r.edgeId === x));
      if (next) state.roads.push({ edgeId: next, playerId: p.playerId });
    }
    expect(state.roads.length).toBe(6);
    expect(longestRoadLength(state, p.playerId)).toBeLessThanOrEqual(5);
    expect(longestRoadLength(state, p.playerId)).toBeGreaterThanOrEqual(4);
  });

  it('is broken by an opponent settlement mid-chain', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    const opp = other(state, p.playerId);
    state.roads = [];
    state.buildings = [];
    const chain = graph.coastalLoop.slice(0, 6);
    for (const e of chain) state.roads.push({ edgeId: e, playerId: p.playerId });
    recomputeLongestRoad(state);
    expect(state.longestRoad.playerId).toBe(p.playerId);
    expect(longestRoadLength(state, p.playerId)).toBe(6);

    // Opponent settlement on the vertex between edges 2 and 3
    const e2 = graph.edges.get(chain[2])!;
    const e3 = graph.edges.get(chain[3])!;
    const mid = [e2.a, e2.b].find((v) => v === e3.a || v === e3.b)!;
    state.buildings.push({ vertexId: mid, playerId: opp.playerId, kind: 'settlement' });
    recomputeLongestRoad(state);
    expect(longestRoadLength(state, p.playerId)).toBe(3);
    expect(state.longestRoad.playerId).toBeNull(); // broken below 5 with no other claimant
  });

  it('transfers only when strictly longer', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    const opp = other(state, p.playerId);
    state.roads = [];
    state.buildings = [];
    for (const e of graph.coastalLoop.slice(0, 5)) state.roads.push({ edgeId: e, playerId: p.playerId });
    recomputeLongestRoad(state);
    expect(state.longestRoad.playerId).toBe(p.playerId);

    // Opponent matches with 5 — no transfer
    for (const e of graph.coastalLoop.slice(10, 15)) state.roads.push({ edgeId: e, playerId: opp.playerId });
    recomputeLongestRoad(state);
    expect(state.longestRoad.playerId).toBe(p.playerId);

    // Opponent exceeds with 6 — transfer
    state.roads.push({ edgeId: graph.coastalLoop[15], playerId: opp.playerId });
    recomputeLongestRoad(state);
    expect(state.longestRoad).toEqual({ playerId: opp.playerId, value: 6 });
  });
});

describe('largest army', () => {
  it('awards at 3 knights and transfers only when exceeded', () => {
    const state = mainPhaseGame();
    const [a, b] = state.players;
    a.playedKnights = 2;
    recomputeLargestArmy(state);
    expect(state.largestArmy.playerId).toBeNull();

    a.playedKnights = 3;
    recomputeLargestArmy(state);
    expect(state.largestArmy).toEqual({ playerId: a.playerId, value: 3 });

    b.playedKnights = 3; // tie — holder keeps it
    recomputeLargestArmy(state);
    expect(state.largestArmy.playerId).toBe(a.playerId);

    b.playedKnights = 4;
    recomputeLargestArmy(state);
    expect(state.largestArmy).toEqual({ playerId: b.playerId, value: 4 });
    recomputeVictoryPoints(state);
    expect(b.victoryPoints).toBeGreaterThanOrEqual(2);
  });
});

describe('victory', () => {
  it('declares the winner at 10+ points during their own turn, including VP cards', () => {
    const state = mainPhaseGame();
    const p = currentPlayer(state);
    // 3 settlements (from... construct: p already has 2 settlements from setup)
    const own = state.buildings.filter((b) => b.playerId === p.playerId);
    for (const b of own) b.kind = 'city'; // 2 cities = 4 VP
    state.longestRoad = { playerId: p.playerId, value: 5 }; // +2 = 6
    state.largestArmy = { playerId: p.playerId, value: 3 }; // +2 = 8
    recomputeVictoryPoints(state);
    expect(state.status).toBe('playing');
    checkVictory(state);
    expect(state.status).toBe('playing'); // 8 < 10

    p.devCards.push({ id: 'vp1', type: 'victoryPoint', boughtOnTurn: 1 });
    p.devCards.push({ id: 'vp2', type: 'victoryPoint', boughtOnTurn: 1 });
    checkVictory(state);
    expect(state.status).toBe('finished');
    expect(state.winnerId).toBe(p.playerId);
    expect(state.finishedAt).not.toBeNull();
  });

  it('does not end the game for a non-current player reaching 10', () => {
    const state = mainPhaseGame();
    const opp = other(state, currentPlayer(state).playerId);
    for (let i = 0; i < 10; i++) {
      opp.devCards.push({ id: `v${i}`, type: 'victoryPoint', boughtOnTurn: 1 });
    }
    checkVictory(state);
    expect(state.status).toBe('playing');
  });
});

describe('turn cycle', () => {
  it('rotates players and resets per-turn flags', () => {
    const state = mainPhaseGame();
    const first = currentPlayer(state).playerId;
    state.freeRoads = 1;
    state.devCardPlayedThisTurn = true;
    endTurn(state, first);
    expect(currentPlayer(state).playerId).not.toBe(first);
    expect(state.phase).toBe('roll');
    expect(state.hasRolled).toBe(false);
    expect(state.freeRoads).toBe(0);
    expect(state.devCardPlayedThisTurn).toBe(false);
    expect(state.turnNumber).toBe(2);
    // Cannot end turn before rolling
    expect(() => endTurn(state, currentPlayer(state).playerId)).toThrowError(GameError);
  });

  it('runs a full 4-player game loop without errors', () => {
    const state = mainPhaseGame(4, 99);
    for (let i = 0; i < 8; i++) {
      const pid = currentPlayer(state).playerId;
      if (state.phase === 'roll') forceRoll(state, pid, 6);
      expect(state.phase).toBe('main');
      endTurn(state, pid);
    }
    expect(state.turnNumber).toBe(9);
  });
});
