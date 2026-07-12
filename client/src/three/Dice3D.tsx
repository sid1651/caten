import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';

// Two physical-feeling 3D dice rendered in a small transparent overlay canvas.
// The values always come from the server; this component only animates them.

const faceCache = new Map<number, THREE.CanvasTexture>();
function pipTexture(n: number): THREE.CanvasTexture {
  const hit = faceCache.get(n);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f6f1e6';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#22201c';
  const pos: Record<number, [number, number][]> = {
    1: [[64, 64]],
    2: [[38, 38], [90, 90]],
    3: [[34, 34], [64, 64], [94, 94]],
    4: [[38, 38], [90, 38], [38, 90], [90, 90]],
    5: [[36, 36], [92, 36], [64, 64], [36, 92], [92, 92]],
    6: [[38, 32], [90, 32], [38, 64], [90, 64], [38, 96], [90, 96]],
  };
  for (const [x, y] of pos[n] ?? []) {
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  faceCache.set(n, tex);
  return tex;
}

/** Euler rotation that puts a given value face-up (+y) */
const FACE_UP: Record<number, [number, number, number]> = {
  1: [0, 0, 0],
  6: [Math.PI, 0, 0],
  2: [-Math.PI / 2, 0, 0],
  5: [Math.PI / 2, 0, 0],
  3: [0, 0, Math.PI / 2],
  4: [0, 0, -Math.PI / 2],
};

function Die({ value, offset, delay }: { value: number; offset: [number, number, number]; delay: number }): JSX.Element {
  const group = useRef<THREE.Group>(null);
  const t = useRef(-delay);
  const spin = useRef(new THREE.Vector3(4 + Math.random() * 3, 5 + Math.random() * 3, 3 + Math.random() * 2));
  const targetQ = useMemo(() => {
    const e = FACE_UP[value] ?? [0, 0, 0];
    // Random flat spin so the two dice never land identically aligned
    const yaw = Math.floor(Math.random() * 4) * (Math.PI / 2);
    return new THREE.Quaternion()
      .setFromEuler(new THREE.Euler(0, yaw, 0))
      .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...e)));
  }, [value]);

  useEffect(() => {
    t.current = -delay;
  }, [value, delay]);

  useFrame((_, dt) => {
    if (!group.current) return;
    t.current += dt;
    const time = t.current;
    if (time < 0) return;
    const SPIN = 0.9;
    if (time < SPIN) {
      const damp = 1 - time / SPIN;
      group.current.rotation.x += spin.current.x * dt * damp;
      group.current.rotation.y += spin.current.y * dt * damp;
      group.current.rotation.z += spin.current.z * dt * damp;
      group.current.position.y = offset[1] + Math.abs(Math.sin(time * 9)) * 0.35 * damp;
    } else {
      group.current.quaternion.slerp(targetQ, Math.min(1, dt * 10));
      group.current.position.y = THREE.MathUtils.damp(group.current.position.y, offset[1], 10, dt);
    }
  });

  const materials = useMemo(
    () =>
      // Box material order: +x, -x, +y, -y, +z, -z → 3, 4, 1, 6, 2, 5
      [3, 4, 1, 6, 2, 5].map((n) => new THREE.MeshStandardMaterial({ map: pipTexture(n), roughness: 0.35 })),
    [],
  );

  return (
    <group ref={group} position={offset}>
      <RoundedBox args={[0.72, 0.72, 0.72]} radius={0.1} smoothness={3} material={materials} castShadow />
    </group>
  );
}

export function DiceOverlay({ d1, d2 }: { d1: number; d2: number }): JSX.Element {
  return (
    <Canvas
      camera={{ position: [0, 2.6, 2.2], fov: 40 }}
      gl={{ alpha: true, antialias: true }}
      style={{ background: 'transparent', pointerEvents: 'none' }}
    >
      <ambientLight intensity={0.9} />
      <directionalLight position={[2, 4, 2]} intensity={1.4} />
      <Die value={d1} offset={[-0.55, 0, 0]} delay={0} />
      <Die value={d2} offset={[0.55, 0, 0]} delay={0.12} />
    </Canvas>
  );
}
