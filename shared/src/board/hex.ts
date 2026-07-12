import type { AxialCoord } from '../types';

/** Hex circumradius in world units. All 3D rendering derives from this. */
export const HEX_SIZE = 1;

export const tileId = (c: AxialCoord): string => `tile_q${c.q}_r${c.r}`;

/** All axial coords of a hexagon of given radius (radius 2 → 19 tiles) */
export function hexagonCoords(radius: number): AxialCoord[] {
  const out: AxialCoord[] = [];
  for (let q = -radius; q <= radius; q++) {
    for (let r = Math.max(-radius, -q - radius); r <= Math.min(radius, -q + radius); r++) {
      out.push({ q, r });
    }
  }
  // Deterministic order: rows top→bottom, left→right
  out.sort((a, b) => (a.r - b.r) || (a.q - b.q));
  return out;
}

/** World position (x, z) of a tile center — pointy-top layout */
export function tileCenter(c: AxialCoord): { x: number; z: number } {
  return {
    x: HEX_SIZE * Math.sqrt(3) * (c.q + c.r / 2),
    z: HEX_SIZE * 1.5 * c.r,
  };
}

/** The 6 corner positions of a pointy-top hex, k = 0..5 */
export function tileCorner(c: AxialCoord, k: number): { x: number; z: number } {
  const center = tileCenter(c);
  const angle = (Math.PI / 180) * (60 * k - 30);
  return {
    x: center.x + HEX_SIZE * Math.cos(angle),
    z: center.z + HEX_SIZE * Math.sin(angle),
  };
}

/** Stable geometric key for a corner position (corners are ~1 unit apart) */
export function positionKey(x: number, z: number): string {
  return `${Math.round(x * 100)}:${Math.round(z * 100)}`;
}
