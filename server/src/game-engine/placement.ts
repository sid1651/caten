import { getBoardGraph } from '@catan/shared';
import type { Building, GameState, Road } from '@catan/shared';

// Pure placement-legality queries. Used both for server-side validation and
// to precompute the "legal" hints sent to the acting client.

const buildingAt = (state: GameState, vertexId: string): Building | undefined =>
  state.buildings.find((b) => b.vertexId === vertexId);

const roadAt = (state: GameState, edgeId: string): Road | undefined =>
  state.roads.find((r) => r.edgeId === edgeId);

/** Distance rule: the vertex and all adjacent vertices must be building-free */
export function satisfiesDistanceRule(state: GameState, vertexId: string): boolean {
  const graph = getBoardGraph();
  const v = graph.vertices.get(vertexId);
  if (!v) return false;
  if (buildingAt(state, vertexId)) return false;
  return v.vertices.every((n) => !buildingAt(state, n));
}

/** Does one of the vertex's incident edges hold this player's road? */
export function touchesOwnRoad(state: GameState, vertexId: string, playerId: string): boolean {
  const graph = getBoardGraph();
  const v = graph.vertices.get(vertexId);
  if (!v) return false;
  return v.edges.some((e) => roadAt(state, e)?.playerId === playerId);
}

export function isLegalSetupSettlement(state: GameState, vertexId: string): boolean {
  return satisfiesDistanceRule(state, vertexId);
}

export function isLegalSettlement(state: GameState, vertexId: string, playerId: string): boolean {
  return satisfiesDistanceRule(state, vertexId) && touchesOwnRoad(state, vertexId, playerId);
}

/**
 * Road legality: edge free, and connected to the player's network through at
 * least one endpoint. A vertex occupied by an opponent's building blocks the
 * connection through that vertex (but the player's own building connects).
 */
export function isLegalRoad(state: GameState, edgeId: string, playerId: string): boolean {
  const graph = getBoardGraph();
  const edge = graph.edges.get(edgeId);
  if (!edge || roadAt(state, edgeId)) return false;

  for (const vid of [edge.a, edge.b]) {
    const building = buildingAt(state, vid);
    if (building?.playerId === playerId) return true;
    if (building) continue; // opponent building blocks continuation through this vertex
    const v = graph.vertices.get(vid)!;
    const hasOwnRoad = v.edges.some(
      (e) => e !== edgeId && roadAt(state, e)?.playerId === playerId,
    );
    if (hasOwnRoad) return true;
  }
  return false;
}

/** Setup road: must touch the settlement the player just placed */
export function isLegalSetupRoad(state: GameState, edgeId: string, settlementVertexId: string): boolean {
  const graph = getBoardGraph();
  const edge = graph.edges.get(edgeId);
  if (!edge || roadAt(state, edgeId)) return false;
  return edge.a === settlementVertexId || edge.b === settlementVertexId;
}

export function isLegalCity(state: GameState, vertexId: string, playerId: string): boolean {
  const b = buildingAt(state, vertexId);
  return !!b && b.playerId === playerId && b.kind === 'settlement';
}

// --- Bulk queries for the legal-action hints --------------------------------

export function legalSetupSettlementVertices(state: GameState): string[] {
  const graph = getBoardGraph();
  return [...graph.vertices.keys()].filter((v) => isLegalSetupSettlement(state, v));
}

export function legalSettlementVertices(state: GameState, playerId: string): string[] {
  const graph = getBoardGraph();
  return [...graph.vertices.keys()].filter((v) => isLegalSettlement(state, v, playerId));
}

export function legalRoadEdges(state: GameState, playerId: string): string[] {
  const graph = getBoardGraph();
  return [...graph.edges.keys()].filter((e) => isLegalRoad(state, e, playerId));
}

export function legalSetupRoadEdges(state: GameState, settlementVertexId: string): string[] {
  const graph = getBoardGraph();
  return [...graph.edges.keys()].filter((e) => isLegalSetupRoad(state, e, settlementVertexId));
}

export function legalCityVertices(state: GameState, playerId: string): string[] {
  return state.buildings
    .filter((b) => b.playerId === playerId && b.kind === 'settlement')
    .map((b) => b.vertexId);
}

/** The settlement the current player placed during this setup step */
export function lastSetupSettlement(state: GameState, playerId: string): string | null {
  const own = state.buildings.filter((b) => b.playerId === playerId);
  return own.length ? own[own.length - 1].vertexId : null;
}
