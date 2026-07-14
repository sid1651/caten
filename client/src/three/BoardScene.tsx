import { useMemo, useState } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { getBoardGraph } from '@catan/shared';
import type { BoardState, Building, PlayerColor, Road } from '@catan/shared';
import { useRef } from 'react';
import { TerrainDecorations } from './decorations';
import { CityMesh, PopIn, RoadMesh, RobberMesh, SettlementMesh } from './Pieces';
import { PLAYER_COLOR_HEX, SAND_COLOR, TERRAIN_SIDE } from './palette';
import { tokenTexture } from './tokenTexture';

export interface BoardSceneProps {
  board: BoardState;
  buildings: Building[];
  roads: Road[];
  /** playerId → color for rendering pieces */
  colors: Record<string, PlayerColor>;
  myColor?: PlayerColor;
  legalVertices?: string[];
  legalEdges?: string[];
  robberTiles?: string[];
  highlightToken?: number | null;
  onVertexClick?: (vertexId: string) => void;
  onEdgeClick?: (edgeId: string) => void;
  onTileClick?: (tileId: string) => void;
}

const TILE_H = 0.22;
const TILE_RADIUS = 1.015;
const TILE_TOP_RADIUS = 0.985;
const BOARD_BASE_RADIUS = 4.05;

function Tile({
  id,
  terrain,
  token,
  x,
  z,
  robber,
  selectable,
  glow,
  texture,
  onClick,
}: {
  id: string;
  terrain: BoardState['tiles'][number]['terrain'];
  token: number | null;
  x: number;
  z: number;
  robber: boolean;
  selectable: boolean;
  glow: boolean;
  texture: THREE.Texture;
  onClick?: () => void;
}): JSX.Element {
  const [hovered, setHovered] = useState(false);
  const group = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (!group.current) return;
    const target = hovered && selectable ? 0.08 : 0;
    group.current.position.y = THREE.MathUtils.damp(group.current.position.y, target, 8, dt);
  });

  return (
    <group position={[x, 0, z]}>
      <group ref={group}>
        <mesh
          receiveShadow
          castShadow
          position={[0, TILE_H / 2, 0]}
          onClick={
            selectable && onClick
              ? (e) => {
                  e.stopPropagation();
                  onClick();
                }
              : undefined
          }
          onPointerOver={selectable ? (e) => {
            e.stopPropagation();
            setHovered(true);
            document.body.style.cursor = 'pointer';
          } : undefined}
          onPointerOut={selectable ? () => {
            setHovered(false);
            document.body.style.cursor = 'auto';
          } : undefined}
        >
          <cylinderGeometry args={[TILE_RADIUS, TILE_RADIUS, TILE_H, 6]} />
          <meshStandardMaterial color={TERRAIN_SIDE[terrain]} roughness={0.9} />
        </mesh>
        {/* Top face */}
        <mesh receiveShadow position={[0, TILE_H + 0.002, 0]}>
          <cylinderGeometry args={[TILE_TOP_RADIUS, TILE_TOP_RADIUS, 0.004, 6]} />
          <meshStandardMaterial
            map={texture}
            color={glow ? '#ffffff' : '#e0e0e0'}
            roughness={0.6}
            emissive={glow ? '#cfa84e' : selectable && hovered ? '#cfa84e' : '#000000'}
            emissiveIntensity={glow ? 0.35 : hovered && selectable ? 0.22 : 0}
          />
        </mesh>
        <group position={[0, TILE_H + 0.004, 0]}>
          <TerrainDecorations terrain={terrain} tileId={id} />
        </group>
        {token !== null && (
          <group position={[0, TILE_H + 0.006, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.22, 32]} />
              <meshBasicMaterial map={tokenTexture(token)} toneMapped={false} transparent />
            </mesh>
          </group>
        )}
        {robber && (
          <group position={[0.42, TILE_H, -0.35]}>
            <RobberMesh />
          </group>
        )}
        {/* Robber destination ring */}
        {selectable && (
          <mesh position={[0, TILE_H + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.82, 0.93, 6]} />
            <meshBasicMaterial color="#cfa84e" transparent opacity={hovered ? 0.85 : 0.4} />
          </mesh>
        )}
      </group>
    </group>
  );
}

function Pulse({ children, speed = 3.2 }: { children: React.ReactNode; speed?: number }): JSX.Element {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) {
      const s = 1 + Math.sin(clock.elapsedTime * speed) * 0.12;
      ref.current.scale.setScalar(s);
    }
  });
  return <group ref={ref}>{children}</group>;
}

function VertexMarker({
  x,
  z,
  color,
  softHover,
  onClick,
}: {
  x: number;
  z: number;
  color: string;
  /** Highlight driven by the screen-space picker (cursor is near, not on) */
  softHover: boolean;
  onClick: () => void;
}): JSX.Element {
  const [directHover, setDirectHover] = useState(false);
  const hovered = directHover || softHover;
  const handleClick = (e: ThreeEvent<MouseEvent>): void => {
    e.stopPropagation();
    if (e.delta > 6) return; // camera drag released over the marker, not a click
    onClick();
  };
  const handlePointerOver = (e: ThreeEvent<PointerEvent>): void => {
    e.stopPropagation();
    setDirectHover(true);
    document.body.style.cursor = 'pointer';
  };
  const handlePointerOut = (): void => {
    setDirectHover(false);
    document.body.style.cursor = 'auto';
  };

  return (
    <group position={[x, TILE_H + 0.06, z]}>
      <Pulse>
        <group scale={hovered ? 1.22 : 1.05}>
          <mesh
            castShadow
            position={[0, 0.065, 0]}
            onClick={handleClick}
            onPointerOver={handlePointerOver}
            onPointerOut={handlePointerOut}
          >
            <boxGeometry args={[0.2, 0.13, 0.2]} />
            <meshStandardMaterial
              color={color}
              emissive={color}
              emissiveIntensity={hovered ? 0.55 : 0.3}
              roughness={0.42}
            />
          </mesh>
          <mesh
            castShadow
            position={[0, 0.172, 0]}
            rotation={[0, Math.PI / 4, 0]}
            onClick={handleClick}
            onPointerOver={handlePointerOver}
            onPointerOut={handlePointerOut}
          >
            <coneGeometry args={[0.16, 0.11, 4]} />
            <meshStandardMaterial
              color="#ffe8a6"
              emissive={color}
              emissiveIntensity={hovered ? 0.45 : 0.22}
              roughness={0.4}
            />
          </mesh>
        </group>
      </Pulse>
      <mesh
        position={[0, 0.006, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        <ringGeometry args={[0.15, hovered ? 0.25 : 0.21, 28]} />
        <meshBasicMaterial color={color} transparent opacity={hovered ? 0.75 : 0.42} side={THREE.DoubleSide} />
      </mesh>
      {!hovered && (
        <mesh
          position={[0, 0.018, 0]}
          onClick={handleClick}
          onPointerOver={handlePointerOver}
          onPointerOut={handlePointerOut}
        >
          <sphereGeometry args={[0.045, 12, 8]} />
          <meshStandardMaterial
            color={color}
            transparent
            opacity={0.55}
            emissive={color}
            emissiveIntensity={0.45}
          />
        </mesh>
      )}
    </group>
  );
}

function EdgeMarker({
  x,
  z,
  rotation,
  color,
  softHover,
  onClick,
}: {
  x: number;
  z: number;
  rotation: number;
  color: string;
  softHover: boolean;
  onClick: () => void;
}): JSX.Element {
  const [directHover, setDirectHover] = useState(false);
  const hovered = directHover || softHover;
  return (
    <group position={[x, TILE_H, z]} rotation={[0, rotation, 0]}>
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta > 6) return; // camera drag, not a click
          onClick();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setDirectHover(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setDirectHover(false);
          document.body.style.cursor = 'auto';
        }}
        position={[0, 0.05, 0]}
      >
        <boxGeometry args={[0.56, 0.1, 0.13]} />
        <meshStandardMaterial
          color={color}
          transparent
          opacity={hovered ? 0.95 : 0.45}
          emissive={color}
          emissiveIntensity={hovered ? 0.9 : 0.4}
        />
      </mesh>
    </group>
  );
}

interface PickTarget {
  id: string;
  kind: 'vertex' | 'edge';
  pos: THREE.Vector3;
}

/** How close (in CSS pixels) the cursor must be to a marker to pick it */
const PICK_RADIUS_PX = 32;

/**
 * Screen-space picker: an invisible disc under the whole board that catches
 * pointer events missing the marker meshes. It projects every legal spot to
 * screen coordinates and picks the one nearest the cursor, so tiny markers on
 * the far side of the island are as easy to hit as the ones up close.
 */
function PickPlane({
  targets,
  hoveredId,
  onHover,
  onPick,
}: {
  targets: PickTarget[];
  hoveredId: string | null;
  onHover: (id: string | null) => void;
  onPick: (t: PickTarget) => void;
}): JSX.Element | null {
  const { camera, size } = useThree();

  const nearest = (e: ThreeEvent<PointerEvent> | ThreeEvent<MouseEvent>): PickTarget | null => {
    const px = (e.pointer.x * 0.5 + 0.5) * size.width;
    const py = (-e.pointer.y * 0.5 + 0.5) * size.height;
    const v = new THREE.Vector3();
    let best: PickTarget | null = null;
    let bestD = PICK_RADIUS_PX;
    for (const t of targets) {
      v.copy(t.pos).project(camera);
      const d = Math.hypot((v.x * 0.5 + 0.5) * size.width - px, (-v.y * 0.5 + 0.5) * size.height - py);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  };

  if (targets.length === 0) return null;
  return (
    <mesh
      position={[0, 0.01, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      onClick={(e) => {
        if (e.delta > 6) return; // camera drag, not a click
        const hit = nearest(e);
        if (hit) {
          e.stopPropagation();
          onPick(hit);
        }
      }}
      onPointerMove={(e) => {
        const hit = nearest(e);
        const id = hit ? hit.id : null;
        if (id !== hoveredId) onHover(id);
        document.body.style.cursor = hit ? 'pointer' : 'auto';
      }}
      onPointerOut={() => {
        onHover(null);
        document.body.style.cursor = 'auto';
      }}
    >
      <circleGeometry args={[14, 32]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

/** Low-poly merchant ship: wooden hull, mast, canvas sail and pennant.
 *  The sail is printed with the port's trade rate so the ship clearly
 *  belongs to its pier. Bobs gently; `phase` desyncs the harbors. */
function HarborShip({ phase, label, type }: { phase: number; label: string; type: string }): JSX.Element {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    ref.current.position.y = Math.sin(t * 1.1 + phase) * 0.022;
    ref.current.rotation.z = Math.sin(t * 0.8 + phase) * 0.05;
    ref.current.rotation.x = Math.cos(t * 0.95 + phase * 1.3) * 0.035;
  });

  return (
    <group ref={ref}>
      {/* Hull — keel, planked sides and a raised stern castle */}
      <mesh castShadow position={[0, 0.03, 0]}>
        <boxGeometry args={[0.34, 0.07, 0.13]} />
        <meshStandardMaterial color="#6b4a2a" roughness={0.85} />
      </mesh>
      <mesh castShadow position={[0, 0.075, 0]}>
        <boxGeometry args={[0.42, 0.035, 0.16]} />
        <meshStandardMaterial color="#8a6238" roughness={0.8} />
      </mesh>
      {/* Bow — tapers the front of the hull to a point */}
      <mesh castShadow position={[0.245, 0.055, 0]} rotation={[Math.PI / 4, 0, -Math.PI / 2]}>
        <coneGeometry args={[0.082, 0.13, 4]} />
        <meshStandardMaterial color="#8a6238" roughness={0.8} />
      </mesh>
      <mesh castShadow position={[-0.15, 0.115, 0]}>
        <boxGeometry args={[0.1, 0.05, 0.13]} />
        <meshStandardMaterial color="#5d4426" roughness={0.85} />
      </mesh>
      {/* Mast, boom and sail */}
      <mesh castShadow position={[0.02, 0.24, 0]}>
        <cylinderGeometry args={[0.011, 0.014, 0.34, 6]} />
        <meshStandardMaterial color="#4a3620" roughness={0.9} />
      </mesh>
      <mesh position={[0.02, 0.13, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.008, 0.008, 0.24, 6]} />
        <meshStandardMaterial color="#4a3620" roughness={0.9} />
      </mesh>
      {/* Sail printed with the trade rate, readable from both sides */}
      {[Math.PI / 2, -Math.PI / 2].map((ry) => (
        <mesh key={ry} castShadow position={[0.02, 0.25, 0]} rotation={[0, ry, 0]}>
          <planeGeometry args={[0.2, 0.21]} />
          <meshStandardMaterial
            map={sailTexture(label, type)}
            emissive="#ffffff"
            emissiveMap={sailTexture(label, type)}
            emissiveIntensity={0.3}
            roughness={0.7}
          />
        </mesh>
      ))}
      {/* Pennant at the masthead */}
      <mesh position={[0.055, 0.4, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[0.07, 0.028]} />
        <meshBasicMaterial color="#c9503c" side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function Harbor({ x, z, rotation, type }: { x: number; z: number; rotation: number; type: string }): JSX.Element {
  const label = type === 'generic' ? '3:1' : '2:1';
  // Moor the ship flush against the pier's seaward side, parallel to it,
  // so each pier unmistakably owns its ship. Bow direction alternates per port.
  const len = Math.hypot(x, z) || 1;
  const ox = x / len;
  const oz = z / len;
  const bowFlip = Math.sin(x * 12.9 + z * 7.3) > 0 ? 0 : Math.PI;
  return (
    <group position={[x, 0.02, z]}>
      <group position={[ox * 0.33, -0.1, oz * 0.33]} rotation={[0, rotation + bowFlip, 0]}>
        <HarborShip phase={x * 3.7 + z * 2.3} label={label} type={type} />
      </group>
      <group rotation={[0, rotation, 0]}>
      <mesh castShadow position={[0, 0.05, 0]}>
        <boxGeometry args={[0.5, 0.05, 0.28]} />
        <meshStandardMaterial color="#7a5a35" roughness={0.85} />
      </mesh>
      {[-0.18, 0, 0.18].map((dx) => (
        <mesh key={dx} castShadow position={[dx, 0.02, 0.12]}>
          <cylinderGeometry args={[0.02, 0.025, 0.12, 6]} />
          <meshStandardMaterial color="#5d4426" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, 0.09, -0.02]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.34, 0.18]} />
        <meshBasicMaterial map={harborTexture(label, type)} transparent toneMapped={false} />
      </mesh>
      </group>
    </group>
  );
}

const sailTexCache = new Map<string, THREE.CanvasTexture>();
/** Canvas sail with the port's trade rate painted on it */
function sailTexture(label: string, type: string): THREE.CanvasTexture {
  const key = `${label}:${type}`;
  const hit = sailTexCache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#efe3c3';
  ctx.fillRect(0, 0, 256, 256);
  // weathered trim stripes
  ctx.fillStyle = 'rgba(107,74,42,0.4)';
  ctx.fillRect(0, 16, 256, 12);
  ctx.fillRect(0, 228, 256, 12);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const icons: Record<string, string> = {
    wood: '🌲', brick: '🧱', sheep: '🐑', wheat: '🌾', ore: '⛰', generic: '⚓',
  };
  ctx.font = '64px Georgia, serif';
  ctx.fillText(icons[type] ?? '⚓', 128, 84);
  ctx.fillStyle = '#5d4426';
  ctx.font = '700 84px Georgia, serif';
  ctx.fillText(label, 128, 172);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  sailTexCache.set(key, tex);
  return tex;
}

const harborTexCache = new Map<string, THREE.CanvasTexture>();
function harborTexture(label: string, type: string): THREE.CanvasTexture {
  const key = `${label}:${type}`;
  const hit = harborTexCache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(20,16,10,0.75)';
  ctx.beginPath();
  ctx.roundRect(4, 4, 248, 120, 24);
  ctx.fill();
  ctx.fillStyle = '#ecd9a0';
  ctx.font = '700 58px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const icons: Record<string, string> = {
    wood: '🌲', brick: '🧱', sheep: '🐑', wheat: '🌾', ore: '⛰', generic: '⚓',
  };
  ctx.fillText(`${icons[type] ?? ''} ${label}`, 128, 68);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  harborTexCache.set(key, tex);
  return tex;
}

export function BoardScene({
  board,
  buildings,
  roads,
  colors,
  myColor = 'white',
  legalVertices = [],
  legalEdges = [],
  robberTiles = [],
  highlightToken = null,
  onVertexClick,
  onEdgeClick,
  onTileClick,
}: BoardSceneProps): JSX.Element {
  const graph = useMemo(() => getBoardGraph(), []);
  const markerColor = PLAYER_COLOR_HEX[myColor];
  const robberSet = useMemo(() => new Set(robberTiles), [robberTiles]);
  const [pickHover, setPickHover] = useState<string | null>(null);

  // Every legal spot as a world position, for the screen-space picker.
  const pickTargets = useMemo(() => {
    const targets: PickTarget[] = [];
    if (onVertexClick) {
      for (const vid of legalVertices) {
        const v = graph.vertices.get(vid);
        if (v) targets.push({ id: vid, kind: 'vertex', pos: new THREE.Vector3(v.x, TILE_H + 0.2, v.z) });
      }
    }
    if (onEdgeClick) {
      for (const eid of legalEdges) {
        const e = graph.edges.get(eid);
        if (e) targets.push({ id: eid, kind: 'edge', pos: new THREE.Vector3(e.x, TILE_H + 0.05, e.z) });
      }
    }
    return targets;
  }, [graph, legalVertices, legalEdges, onVertexClick, onEdgeClick]);

  const forestTex = useLoader(THREE.TextureLoader, '/textures/forest_tile.jpg');
  const hillsTex = useLoader(THREE.TextureLoader, '/textures/hills_tile.jpg');
  const pastureTex = useLoader(THREE.TextureLoader, '/textures/pasture_tile.jpg');
  const fieldsTex = useLoader(THREE.TextureLoader, '/textures/fields_tile.jpg');
  const mountainsTex = useLoader(THREE.TextureLoader, '/textures/mountains_tile.jpg');
  const desertTex = useLoader(THREE.TextureLoader, '/textures/desert_tile.jpg');

  const textures = useMemo(() => {
    const alignToHex = (texture: THREE.Texture): THREE.Texture => {
      const aligned = texture.clone();
      aligned.center.set(0.5, 0.5);
      aligned.rotation = Math.PI / 6;
      aligned.needsUpdate = true;
      return aligned;
    };

    return {
      forest: alignToHex(forestTex),
      hills: alignToHex(hillsTex),
      pasture: pastureTex,
      fields: fieldsTex,
      mountains: alignToHex(mountainsTex),
      desert: desertTex,
    };
  }, [forestTex, hillsTex, pastureTex, fieldsTex, mountainsTex, desertTex]);

  return (
    <group>
      {/* Island base */}
      <mesh receiveShadow position={[0, -0.09, 0]}>
        <cylinderGeometry args={[BOARD_BASE_RADIUS - 0.22, BOARD_BASE_RADIUS, 0.22, 6]} />
        <meshStandardMaterial color={SAND_COLOR} roughness={0.95} />
      </mesh>

      {board.tiles.map((t) => {
        const g = graph.tiles.get(t.id)!;
        return (
          <Tile
            key={t.id}
            id={t.id}
            terrain={t.terrain}
            token={t.token}
            x={g.x}
            z={g.z}
            robber={board.robberTileId === t.id}
            selectable={robberSet.has(t.id)}
            glow={highlightToken !== null && t.token === highlightToken && board.robberTileId !== t.id}
            texture={textures[t.terrain]}
            onClick={onTileClick ? () => onTileClick(t.id) : undefined}
          />
        );
      })}

      {board.harbors.map((h) => {
        const e = graph.edges.get(h.edgeId)!;
        // Push the pier outward from the island center
        const len = Math.hypot(e.x, e.z) || 1;
        const ox = (e.x / len) * 0.55;
        const oz = (e.z / len) * 0.55;
        return <Harbor key={h.id} x={e.x + ox} z={e.z + oz} rotation={e.rotation} type={h.type} />;
      })}

      {roads.map((r) => {
        const e = graph.edges.get(r.edgeId)!;
        return (
          <group key={r.edgeId} position={[e.x, TILE_H, e.z]} rotation={[0, e.rotation, 0]}>
            <PopIn>
              <RoadMesh color={colors[r.playerId] ?? 'white'} />
            </PopIn>
          </group>
        );
      })}

      {buildings.map((b) => {
        const v = graph.vertices.get(b.vertexId)!;
        return (
          <group key={`${b.vertexId}-${b.kind}`} position={[v.x, TILE_H, v.z]}>
            <PopIn>
              {b.kind === 'city' ? (
                <CityMesh color={colors[b.playerId] ?? 'white'} />
              ) : (
                <SettlementMesh color={colors[b.playerId] ?? 'white'} />
              )}
            </PopIn>
          </group>
        );
      })}

      {onVertexClick &&
        legalVertices.map((vid) => {
          const v = graph.vertices.get(vid);
          if (!v) return null;
          return (
            <VertexMarker
              key={vid}
              x={v.x}
              z={v.z}
              color={markerColor}
              softHover={pickHover === vid}
              onClick={() => onVertexClick(vid)}
            />
          );
        })}

      {onEdgeClick &&
        legalEdges.map((eid) => {
          const e = graph.edges.get(eid);
          if (!e) return null;
          return (
            <EdgeMarker
              key={eid}
              x={e.x}
              z={e.z}
              rotation={e.rotation}
              color={markerColor}
              softHover={pickHover === eid}
              onClick={() => onEdgeClick(eid)}
            />
          );
        })}

      <PickPlane
        targets={pickTargets}
        hoveredId={pickHover}
        onHover={setPickHover}
        onPick={(t) => {
          if (t.kind === 'vertex') onVertexClick?.(t.id);
          else onEdgeClick?.(t.id);
        }}
      />
    </group>
  );
}
