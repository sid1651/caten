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
import type { BoardState, TerrainType } from '@catan/shared';

/** A fixed, attractive island for the landing-page cinematic (client-only). */
export function demoBoard(seed = 7): BoardState {
  const rand = mulberry32(seed);
  const coords = hexagonCoords(2);
  const terrains = shuffled<TerrainType>(TILE_COMPOSITION, rand);
  const tokens = shuffled(NUMBER_TOKENS, rand);
  let tokenIdx = 0;
  const tiles = coords.map((coord, i) => ({
    id: tileId(coord),
    coord,
    terrain: terrains[i],
    token: terrains[i] === 'desert' ? null : tokens[tokenIdx++],
  }));

  const graph = getBoardGraph();
  const gaps = [3, 4, 3, 3, 4, 3, 3, 4, 3];
  const types = shuffled(HARBOR_COMPOSITION, rand);
  let idx = 2;
  const harbors = gaps.map((gap, i) => {
    const edgeId = graph.coastalLoop[idx % graph.coastalLoop.length];
    const e = graph.edges.get(edgeId)!;
    idx += gap;
    return { id: `harbor_${i}`, type: types[i], vertexIds: [e.a, e.b] as [string, string], edgeId };
  });

  return {
    seed,
    tiles,
    harbors,
    robberTileId: tiles.find((t) => t.terrain === 'desert')!.id,
  };
}
