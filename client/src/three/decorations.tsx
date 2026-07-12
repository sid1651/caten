import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mulberry32 } from '@catan/shared';
import type { TerrainType } from '@catan/shared';

// Procedural low-poly decorations scattered on each tile. Positions derive
// from a per-tile seed so every client renders the identical island.

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Random points inside the hex, keeping clear of the token at the center */
function scatter(seed: number, count: number, rMin = 0.25, rMax = 0.72): { x: number; z: number; r: number }[] {
  const rand = mulberry32(seed);
  const pts: { x: number; z: number; r: number }[] = [];
  for (let i = 0; i < count; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = rMin + rand() * (rMax - rMin);
    pts.push({ x: Math.cos(angle) * radius, z: Math.sin(angle) * radius, r: rand() });
  }
  return pts;
}

function Tree({ scale = 1 }: { scale?: number }): JSX.Element {
  return (
    <group scale={scale}>
      <mesh castShadow position={[0, 0.05, 0]}>
        <cylinderGeometry args={[0.018, 0.025, 0.1, 6]} />
        <meshStandardMaterial color="#5a4028" roughness={0.9} />
      </mesh>
      <mesh castShadow position={[0, 0.16, 0]}>
        <coneGeometry args={[0.09, 0.18, 7]} />
        <meshStandardMaterial color="#1e5231" roughness={0.8} />
      </mesh>
      <mesh castShadow position={[0, 0.26, 0]}>
        <coneGeometry args={[0.065, 0.14, 7]} />
        <meshStandardMaterial color="#276b3f" roughness={0.8} />
      </mesh>
    </group>
  );
}

function Forest({ seed }: { seed: number }): JSX.Element {
  const pts = useMemo(() => scatter(seed, 7), [seed]);
  return (
    <group>
      {pts.map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]}>
          <Tree scale={0.8 + p.r * 0.5} />
        </group>
      ))}
      <mesh position={[0.32, 0.02, -0.3]} castShadow>
        <dodecahedronGeometry args={[0.045, 0]} />
        <meshStandardMaterial color="#7d8288" roughness={0.9} />
      </mesh>
    </group>
  );
}

function Hills({ seed }: { seed: number }): JSX.Element {
  const pts = useMemo(() => scatter(seed, 3, 0.3, 0.6), [seed]);
  return (
    <group>
      {pts.map((p, i) => (
        <mesh key={i} castShadow position={[p.x, 0.02, p.z]} scale={[1, 0.5, 1]}>
          <sphereGeometry args={[0.16 + p.r * 0.08, 10, 8]} />
          <meshStandardMaterial color="#a0522d" roughness={0.85} />
        </mesh>
      ))}
      {pts.slice(0, 2).map((p, i) => (
        <mesh
          key={`b${i}`}
          castShadow
          position={[p.x * 0.6, 0.035, p.z * 0.6 + 0.12]}
          rotation={[0, p.r * Math.PI, 0]}
        >
          <boxGeometry args={[0.09, 0.05, 0.055]} />
          <meshStandardMaterial color="#c26a3d" roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

function Sheep({ r }: { r: number }): JSX.Element {
  return (
    <group rotation={[0, r * Math.PI * 2, 0]}>
      <mesh castShadow position={[0, 0.06, 0]} scale={[1.25, 1, 1]}>
        <sphereGeometry args={[0.05, 10, 8]} />
        <meshStandardMaterial color="#f2efe6" roughness={0.95} />
      </mesh>
      <mesh castShadow position={[0.07, 0.075, 0]}>
        <sphereGeometry args={[0.028, 8, 6]} />
        <meshStandardMaterial color="#3b3630" roughness={0.9} />
      </mesh>
    </group>
  );
}

function Pasture({ seed }: { seed: number }): JSX.Element {
  const sheep = useMemo(() => scatter(seed, 3, 0.28, 0.6), [seed]);
  const tufts = useMemo(() => scatter(seed + 7, 6, 0.2, 0.75), [seed]);
  return (
    <group>
      {sheep.map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]}>
          <Sheep r={p.r} />
        </group>
      ))}
      {tufts.map((p, i) => (
        <mesh key={`t${i}`} position={[p.x, 0.03, p.z]}>
          <coneGeometry args={[0.02, 0.06, 5]} />
          <meshStandardMaterial color="#5f9e3e" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function Fields({ seed }: { seed: number }): JSX.Element {
  const rows = useMemo(() => scatter(seed, 9, 0.22, 0.7), [seed]);
  const sway = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (sway.current) sway.current.rotation.z = Math.sin(clock.elapsedTime * 1.4) * 0.035;
  });
  return (
    <group ref={sway}>
      {rows.map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]} rotation={[0, p.r * Math.PI, 0]}>
          <mesh castShadow position={[0, 0.07, 0]}>
            <cylinderGeometry args={[0.012, 0.02, 0.14, 5]} />
            <meshStandardMaterial color="#e0b83f" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.15, 0]}>
            <coneGeometry args={[0.028, 0.07, 5]} />
            <meshStandardMaterial color="#f0ce62" roughness={0.85} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Mountains({ seed }: { seed: number }): JSX.Element {
  const peaks = useMemo(() => scatter(seed, 3, 0.15, 0.45), [seed]);
  return (
    <group>
      {peaks.map((p, i) => {
        const h = 0.34 + p.r * 0.22;
        return (
          <group key={i} position={[p.x, 0, p.z]}>
            <mesh castShadow position={[0, h / 2, 0]}>
              <coneGeometry args={[0.2 + p.r * 0.06, h, 6]} />
              <meshStandardMaterial color="#6f7681" roughness={0.85} flatShading />
            </mesh>
            <mesh position={[0, h - 0.05, 0]}>
              <coneGeometry args={[0.07 + p.r * 0.02, 0.11, 6]} />
              <meshStandardMaterial color="#e8ecf2" roughness={0.6} flatShading />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function Desert({ seed }: { seed: number }): JSX.Element {
  const dunes = useMemo(() => scatter(seed, 4, 0.25, 0.65), [seed]);
  return (
    <group>
      {dunes.map((p, i) => (
        <mesh key={i} castShadow position={[p.x, 0.008, p.z]} scale={[1.4, 0.3, 1]} rotation={[0, p.r * Math.PI, 0]}>
          <sphereGeometry args={[0.14 + p.r * 0.07, 10, 8]} />
          <meshStandardMaterial color="#d3b878" roughness={0.95} />
        </mesh>
      ))}
      <mesh position={[0.3, 0.02, 0.35]} castShadow>
        <dodecahedronGeometry args={[0.04, 0]} />
        <meshStandardMaterial color="#a98f5c" roughness={0.9} />
      </mesh>
    </group>
  );
}

export function TerrainDecorations({ terrain, tileId }: { terrain: TerrainType; tileId: string }): JSX.Element | null {
  const seed = hashId(tileId);
  switch (terrain) {
    case 'forest':
      return <Forest seed={seed} />;
    case 'hills':
      return <Hills seed={seed} />;
    case 'pasture':
      return <Pasture seed={seed} />;
    case 'fields':
      return <Fields seed={seed} />;
    case 'mountains':
      return <Mountains seed={seed} />;
    case 'desert':
      return <Desert seed={seed} />;
    default:
      return null;
  }
}
