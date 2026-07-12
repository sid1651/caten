import type { AxialCoord } from '../types';
import { hexagonCoords, positionKey, tileCenter, tileCorner, tileId } from './hex';

// ---------------------------------------------------------------------------
// The board graph is pure geometry and identical for every game: 19 tiles,
// 54 vertices, 72 edges. IDs are deterministic (discovery order over tiles
// sorted by (r, q)), so the server and every client agree on every id.
// ---------------------------------------------------------------------------

export interface GraphVertex {
  id: string;
  x: number;
  z: number;
  /** Adjacent tile ids (1-3) */
  tiles: string[];
  /** Neighbouring vertex ids (2-3) */
  vertices: string[];
  /** Incident edge ids (2-3) */
  edges: string[];
  /** True if on the coast (fewer than 3 adjacent tiles) */
  coastal: boolean;
}

export interface GraphEdge {
  id: string;
  a: string; // vertex id (numerically smaller)
  b: string;
  x: number; // midpoint
  z: number;
  /** Rotation around Y for rendering a road along this edge */
  rotation: number;
  /** Adjacent tile ids (1-2) */
  tiles: string[];
  coastal: boolean;
}

export interface GraphTile {
  id: string;
  coord: AxialCoord;
  x: number;
  z: number;
  /** Corner vertex ids in order k = 0..5 */
  vertices: string[];
  edges: string[];
}

export interface BoardGraph {
  radius: number;
  tiles: Map<string, GraphTile>;
  vertices: Map<string, GraphVertex>;
  edges: Map<string, GraphEdge>;
  /** Coastal edge ids ordered as a loop around the island */
  coastalLoop: string[];
}

const vertexNum = (id: string): number => parseInt(id.slice(1), 10);

export const edgeIdFor = (v1: string, v2: string): string => {
  const [a, b] = vertexNum(v1) < vertexNum(v2) ? [v1, v2] : [v2, v1];
  return `edge_${a}_${b}`;
};

function buildGraph(radius: number): BoardGraph {
  const coords = hexagonCoords(radius);
  const tiles = new Map<string, GraphTile>();
  const vertices = new Map<string, GraphVertex>();
  const edges = new Map<string, GraphEdge>();
  const keyToVertex = new Map<string, string>();

  // Discover vertices in deterministic order
  for (const coord of coords) {
    const tid = tileId(coord);
    const center = tileCenter(coord);
    const tileVertexIds: string[] = [];
    for (let k = 0; k < 6; k++) {
      const { x, z } = tileCorner(coord, k);
      const key = positionKey(x, z);
      let vid = keyToVertex.get(key);
      if (!vid) {
        vid = `v${keyToVertex.size}`;
        keyToVertex.set(key, vid);
        vertices.set(vid, { id: vid, x, z, tiles: [], vertices: [], edges: [], coastal: false });
      }
      const v = vertices.get(vid)!;
      if (!v.tiles.includes(tid)) v.tiles.push(tid);
      tileVertexIds.push(vid);
    }
    tiles.set(tid, { id: tid, coord, x: center.x, z: center.z, vertices: tileVertexIds, edges: [] });
  }

  // Edges between consecutive corners of each tile
  for (const tile of tiles.values()) {
    for (let k = 0; k < 6; k++) {
      const v1 = tile.vertices[k];
      const v2 = tile.vertices[(k + 1) % 6];
      const eid = edgeIdFor(v1, v2);
      let edge = edges.get(eid);
      if (!edge) {
        const [a, b] = vertexNum(v1) < vertexNum(v2) ? [v1, v2] : [v2, v1];
        const va = vertices.get(a)!;
        const vb = vertices.get(b)!;
        edge = {
          id: eid,
          a,
          b,
          x: (va.x + vb.x) / 2,
          z: (va.z + vb.z) / 2,
          rotation: Math.atan2(-(vb.z - va.z), vb.x - va.x),
          tiles: [],
          coastal: false,
        };
        edges.set(eid, edge);
        va.edges.push(eid);
        vb.edges.push(eid);
        va.vertices.push(b);
        vb.vertices.push(a);
      }
      if (!edge.tiles.includes(tile.id)) edge.tiles.push(tile.id);
      tile.edges.push(eid);
    }
  }

  for (const v of vertices.values()) v.coastal = v.tiles.length < 3;
  for (const e of edges.values()) e.coastal = e.tiles.length === 1;

  // Order coastal edges into a loop by walking shared vertices
  const coastalSet = new Set([...edges.values()].filter((e) => e.coastal).map((e) => e.id));
  const coastalLoop: string[] = [];
  if (coastalSet.size > 0) {
    let current = [...coastalSet].sort()[0];
    let prevVertex: string | null = null;
    while (true) {
      coastalLoop.push(current);
      coastalSet.delete(current);
      const e = edges.get(current)!;
      const nextVertex: string = prevVertex === null || e.a === prevVertex ? e.b : e.a;
      const next = vertices
        .get(nextVertex)!
        .edges.find((eid) => coastalSet.has(eid));
      if (!next) break;
      prevVertex = nextVertex;
      current = next;
    }
  }

  return { radius, tiles, vertices, edges, coastalLoop };
}

let cached: BoardGraph | null = null;

/** The standard radius-2 board graph (memoized — geometry never changes) */
export function getBoardGraph(): BoardGraph {
  if (!cached) cached = buildGraph(2);
  return cached;
}

/** Distance rule helper: vertex plus its direct neighbours */
export function vertexNeighborhood(graph: BoardGraph, vertexId: string): string[] {
  const v = graph.vertices.get(vertexId);
  if (!v) return [vertexId];
  return [vertexId, ...v.vertices];
}
