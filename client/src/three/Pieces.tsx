import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PlayerColor } from '@catan/shared';
import { PLAYER_COLOR_HEX } from './palette';

/** Spring-like pop-in used by every piece placed on the board */
export function PopIn({
  children,
  delay = 0,
}: {
  children: React.ReactNode;
  delay?: number;
}): JSX.Element {
  const ref = useRef<THREE.Group>(null);
  const state = useRef({ t: -delay });
  useFrame((_, dt) => {
    if (!ref.current) return;
    state.current.t += dt;
    const t = Math.max(0, state.current.t) * 3.2;
    // Slight overshoot then settle
    const s = t >= Math.PI ? 1 : Math.max(0.0001, Math.sin(Math.min(t, Math.PI * 0.72)) * 1.12);
    const k = Math.min(1, s);
    ref.current.scale.setScalar(state.current.t > 1.4 ? 1 : k);
  });
  return (
    <group ref={ref} scale={0.0001}>
      {children}
    </group>
  );
}

const pieceMat = (color: PlayerColor) => (
  <meshStandardMaterial color={PLAYER_COLOR_HEX[color]} roughness={0.45} metalness={0.12} />
);

export function SettlementMesh({ color }: { color: PlayerColor }): JSX.Element {
  return (
    <group>
      <mesh castShadow position={[0, 0.055, 0]}>
        <boxGeometry args={[0.14, 0.11, 0.14]} />
        {pieceMat(color)}
      </mesh>
      <mesh castShadow position={[0, 0.145, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.115, 0.1, 4]} />
        {pieceMat(color)}
      </mesh>
    </group>
  );
}

export function CityMesh({ color }: { color: PlayerColor }): JSX.Element {
  return (
    <group>
      <mesh castShadow position={[0, 0.07, 0]}>
        <boxGeometry args={[0.24, 0.14, 0.16]} />
        {pieceMat(color)}
      </mesh>
      <mesh castShadow position={[-0.055, 0.19, 0]}>
        <boxGeometry args={[0.12, 0.12, 0.15]} />
        {pieceMat(color)}
      </mesh>
      <mesh castShadow position={[-0.055, 0.3, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.1, 0.09, 4]} />
        {pieceMat(color)}
      </mesh>
      <mesh castShadow position={[0.07, 0.17, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[0.09, 0.07, 4]} />
        {pieceMat(color)}
      </mesh>
    </group>
  );
}

export function RoadMesh({ color }: { color: PlayerColor }): JSX.Element {
  return (
    <mesh castShadow position={[0, 0.045, 0]}>
      <boxGeometry args={[0.52, 0.07, 0.09]} />
      {pieceMat(color)}
    </mesh>
  );
}

export function RobberMesh(): JSX.Element {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.y = 0.02 + Math.sin(clock.elapsedTime * 2) * 0.015;
  });
  return (
    <group ref={ref}>
      <mesh castShadow position={[0, 0.09, 0]}>
        <cylinderGeometry args={[0.09, 0.12, 0.18, 16]} />
        <meshStandardMaterial color="#23242b" roughness={0.35} metalness={0.4} />
      </mesh>
      <mesh castShadow position={[0, 0.24, 0]}>
        <sphereGeometry args={[0.075, 16, 12]} />
        <meshStandardMaterial color="#23242b" roughness={0.35} metalness={0.4} />
      </mesh>
    </group>
  );
}
