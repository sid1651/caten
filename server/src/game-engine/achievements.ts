import { MIN_LARGEST_ARMY, MIN_LONGEST_ROAD, getBoardGraph } from '@catan/shared';
import type { GameState } from '@catan/shared';
import { pushLog } from './state';

/**
 * Longest road for one player: the longest trail (no edge reused) through the
 * player's road network. Opponent buildings sever the path at that vertex.
 */
export function longestRoadLength(state: GameState, playerId: string): number {
  const graph = getBoardGraph();
  const ownEdges = new Set(
    state.roads.filter((r) => r.playerId === playerId).map((r) => r.edgeId),
  );
  if (ownEdges.size === 0) return 0;

  const blocked = new Set(
    state.buildings.filter((b) => b.playerId !== playerId).map((b) => b.vertexId),
  );

  const walk = (vertexId: string, visited: Set<string>): number => {
    if (blocked.has(vertexId)) return 0; // opponent building: cannot continue through
    let best = 0;
    const v = graph.vertices.get(vertexId)!;
    for (const eid of v.edges) {
      if (!ownEdges.has(eid) || visited.has(eid)) continue;
      const e = graph.edges.get(eid)!;
      const nextVertex = e.a === vertexId ? e.b : e.a;
      visited.add(eid);
      best = Math.max(best, 1 + walk(nextVertex, visited));
      visited.delete(eid);
    }
    return best;
  };

  let best = 0;
  for (const eid of ownEdges) {
    const e = graph.edges.get(eid)!;
    for (const start of [e.a, e.b]) {
      const visited = new Set([eid]);
      const other = e.a === start ? e.b : e.a;
      best = Math.max(best, 1 + walk(other, visited));
    }
  }
  return best;
}

/**
 * Recompute the Longest Road holder after any road/settlement change.
 * Rules: needs >= 5; a challenger must be strictly longer than the holder;
 * if the holder's road is broken below 5 the card is re-awarded to the unique
 * maximum (>= 5) or set aside on a tie.
 */
export function recomputeLongestRoad(state: GameState): void {
  const lengths = state.players.map((p) => ({
    playerId: p.playerId,
    len: longestRoadLength(state, p.playerId),
  }));
  const holder = state.longestRoad.playerId;
  const holderLen = holder ? lengths.find((l) => l.playerId === holder)!.len : 0;
  const max = Math.max(...lengths.map((l) => l.len));
  const leaders = lengths.filter((l) => l.len === max && l.len >= MIN_LONGEST_ROAD);

  let next: { playerId: string | null; value: number } = { playerId: null, value: 0 };
  if (holder && holderLen >= MIN_LONGEST_ROAD && holderLen >= max) {
    next = { playerId: holder, value: holderLen }; // ties keep the current holder
  } else if (leaders.length === 1) {
    next = { playerId: leaders[0].playerId, value: leaders[0].len };
  } else if (holder && holderLen >= MIN_LONGEST_ROAD) {
    next = { playerId: holder, value: holderLen };
  }

  if (next.playerId !== state.longestRoad.playerId && next.playerId) {
    const p = state.players.find((pl) => pl.playerId === next.playerId)!;
    pushLog(state, '🛣️', `${p.username} claimed the Longest Road (${next.value})`, p.color);
  }
  state.longestRoad = next;
}

/** Largest Army: first to 3+ knights; must be strictly exceeded to transfer */
export function recomputeLargestArmy(state: GameState): void {
  const holder = state.largestArmy.playerId;
  let best: { playerId: string | null; value: number } = holder
    ? { playerId: holder, value: state.players.find((p) => p.playerId === holder)!.playedKnights }
    : { playerId: null, value: 0 };
  for (const p of state.players) {
    if (p.playedKnights >= MIN_LARGEST_ARMY && p.playedKnights > best.value) {
      best = { playerId: p.playerId, value: p.playedKnights };
    }
  }
  if (best.playerId !== state.largestArmy.playerId && best.playerId) {
    const p = state.players.find((pl) => pl.playerId === best.playerId)!;
    pushLog(state, '⚔️', `${p.username} claimed the Largest Army (${best.value} knights)`, p.color);
  }
  state.largestArmy = best;
}

/** Recompute public VPs for everyone (buildings + achievements) */
export function recomputeVictoryPoints(state: GameState): void {
  for (const p of state.players) {
    const settlements = state.buildings.filter(
      (b) => b.playerId === p.playerId && b.kind === 'settlement',
    ).length;
    const cities = state.buildings.filter(
      (b) => b.playerId === p.playerId && b.kind === 'city',
    ).length;
    let vp = settlements + cities * 2;
    if (state.longestRoad.playerId === p.playerId) vp += 2;
    if (state.largestArmy.playerId === p.playerId) vp += 2;
    p.victoryPoints = vp;
  }
}
