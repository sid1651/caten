import {
  HARBOR_COMPOSITION,
  NUMBER_TOKENS,
  TILE_COMPOSITION,
  getBoardGraph,
  hexagonCoords,
  mulberry32,
  shuffled,
  tileId,
} from '@catan/shared';
import type { BoardState, HarborState, TerrainType, TileState } from '@catan/shared';

/** Axial neighbour offsets */
const NEIGHBORS = [
  [1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1],
] as const;

function hasAdjacentRedTokens(tiles: TileState[]): boolean {
  const byCoord = new Map(tiles.map((t) => [`${t.coord.q},${t.coord.r}`, t]));
  for (const t of tiles) {
    if (t.token !== 6 && t.token !== 8) continue;
    for (const [dq, dr] of NEIGHBORS) {
      const n = byCoord.get(`${t.coord.q + dq},${t.coord.r + dr}`);
      if (n && (n.token === 6 || n.token === 8)) return true;
    }
  }
  return false;
}

/**
 * Generate a random standard board from a seed. Re-shuffles until the 6/8
 * tokens are never adjacent (matching the recommended official setup).
 */
export function generateBoard(seed: number): BoardState {
  const rand = mulberry32(seed);
  const coords = hexagonCoords(2);
  const graph = getBoardGraph();

  let tiles: TileState[] = [];
  for (let attempt = 0; attempt < 500; attempt++) {
    const terrains = shuffled<TerrainType>(TILE_COMPOSITION, rand);
    const tokens = shuffled(NUMBER_TOKENS, rand);
    let tokenIdx = 0;
    tiles = coords.map((coord, i) => ({
      id: tileId(coord),
      coord,
      terrain: terrains[i],
      token: terrains[i] === 'desert' ? null : tokens[tokenIdx++],
    }));
    if (!hasAdjacentRedTokens(tiles)) break;
  }

  // Harbors: spread 9 harbors around the 30-edge coastal loop
  const loop = graph.coastalLoop;
  const gaps = [3, 4, 3, 3, 4, 3, 3, 4, 3];
  const types = shuffled(HARBOR_COMPOSITION, rand);
  const harbors: HarborState[] = [];
  let idx = Math.floor(rand() * loop.length);
  for (let i = 0; i < 9; i++) {
    const edgeId = loop[idx % loop.length];
    const edge = graph.edges.get(edgeId)!;
    harbors.push({
      id: `harbor_${i}`,
      type: types[i],
      vertexIds: [edge.a, edge.b],
      edgeId,
    });
    idx += gaps[i];
  }

  const desert = tiles.find((t) => t.terrain === 'desert')!;
  return { seed, tiles, harbors, robberTileId: desert.id };
}
