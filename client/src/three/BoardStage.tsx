import { Suspense, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls, Stars } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { getBoardGraph } from '@catan/shared';
import { WATER_COLOR } from './palette';

function Water(): JSX.Element {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) {
      ref.current.position.y = -0.14 + Math.sin(clock.elapsedTime * 0.6) * 0.012;
      ref.current.rotation.y = clock.elapsedTime * 0.004;
    }
  });
  return (
    <group>
      <mesh ref={ref} receiveShadow position={[0, -0.14, 0]}>
        <cylinderGeometry args={[16, 16, 0.1, 64]} />
        <meshStandardMaterial
          color={WATER_COLOR}
          roughness={0.25}
          metalness={0.15}
          transparent
          opacity={0.92}
        />
      </mesh>
      {/* Faint highlight ring around the island */}
      <mesh position={[0, -0.075, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.95, 4.35, 64]} />
        <meshBasicMaterial color="#3d6f96" transparent opacity={0.35} />
      </mesh>
    </group>
  );
}

function Lights(): JSX.Element {
  return (
    <>
      <ambientLight intensity={0.55} color="#cdd6ff" />
      <directionalLight
        castShadow
        position={[6, 9, 4]}
        intensity={1.6}
        color="#ffe6bd"
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-6, 4, -6]} intensity={0.35} color="#7d9fdd" />
      <hemisphereLight args={['#b8c8ff', '#3d2f1c', 0.35]} />
    </>
  );
}

/** Eases the camera toward a focused tile, then hands control back */
function CameraRig({
  focusTileId,
  controls,
}: {
  focusTileId: string | null;
  controls: React.RefObject<OrbitControlsImpl | null>;
}): JSX.Element | null {
  const graph = useMemo(() => getBoardGraph(), []);
  const { camera } = useThree();
  const target = useMemo(() => {
    if (!focusTileId) return null;
    const t = graph.tiles.get(focusTileId);
    return t ? new THREE.Vector3(t.x, 0, t.z) : null;
  }, [focusTileId, graph]);

  useFrame((_, dt) => {
    const ctl = controls.current;
    if (!ctl || !target) return;
    ctl.target.x = THREE.MathUtils.damp(ctl.target.x, target.x, 3, dt);
    ctl.target.z = THREE.MathUtils.damp(ctl.target.z, target.z, 3, dt);
    const desired = new THREE.Vector3(target.x + 1.6, 4.2, target.z + 3.4);
    camera.position.x = THREE.MathUtils.damp(camera.position.x, desired.x, 2, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, desired.y, 2, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, desired.z, 2, dt);
    ctl.update();
  });
  return null;
}

function AutoOrbit({ controls, speed = 0.12 }: { controls: React.RefObject<OrbitControlsImpl | null>; speed?: number }): null {
  useFrame((_, dt) => {
    const ctl = controls.current;
    if (ctl) {
      ctl.setAzimuthalAngle(ctl.getAzimuthalAngle() + dt * speed);
      ctl.update();
    }
  });
  return null;
}

export interface BoardStageProps {
  children: React.ReactNode;
  /** Slow cinematic auto-rotation (landing page) */
  cinematic?: boolean;
  focusTileId?: string | null;
  interactive?: boolean;
  className?: string;
}

/** Shared Canvas wrapper: camera, lights, water, sky, controls */
export function BoardStage({
  children,
  cinematic = false,
  focusTileId = null,
  interactive = true,
}: BoardStageProps): JSX.Element {
  const controls = useRef<OrbitControlsImpl | null>(null);
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: cinematic ? [4.5, 4.4, 6.4] : [0, 6.4, 7.6], fov: 42, near: 0.1, far: 80 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      style={{ touchAction: 'none' }}
    >
      <color attach="background" args={['#0a0e1c']} />
      <fog attach="fog" args={['#0a0e1c', 18, 34]} />
      <Suspense fallback={null}>
        <Lights />
        <Stars radius={60} depth={30} count={1400} factor={3} saturation={0} fade speed={0.6} />
        <Water />
        {children}
        <ContactShadows position={[0, -0.08, 0]} opacity={0.5} scale={12} blur={2.4} far={2} resolution={512} frames={60} />
      </Suspense>
      <OrbitControls
        ref={controls}
        enabled={interactive}
        enablePan={false}
        minDistance={4.2}
        maxDistance={14}
        minPolarAngle={0.3}
        maxPolarAngle={1.28}
        enableDamping
        dampingFactor={0.08}
        target={[0, 0, 0]}
      />
      {cinematic && <AutoOrbit controls={controls} />}
      <CameraRig focusTileId={focusTileId} controls={controls} />
    </Canvas>
  );
}
