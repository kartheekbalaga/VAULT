'use client';

import { useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { resolveGarmentHex } from '@/features/avatar/constants';
import { computeParametricBodyScale } from '@/features/avatar/units';
import type { AvatarConfig, CameraView3D, TryOnSelection } from '@/features/avatar/types';

interface Avatar3DSceneProps {
  config: AvatarConfig;
  selection: Partial<TryOnSelection>;
  cameraView: CameraView3D;
  autoRotate: boolean;
}

const CAMERA_POSITIONS: Record<CameraView3D, [number, number, number]> = {
  front: [0, 1.05, 3.3],
  side: [3.2, 1.05, 0.1],
  back: [0, 1.05, -3.3],
};

function CameraController({
  cameraView,
  controlsRef,
}: {
  cameraView: CameraView3D;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();

  useEffect(() => {
    const [x, y, z] = CAMERA_POSITIONS[cameraView];
    camera.position.set(x, y, z);
    camera.lookAt(0, 0.95, 0);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0.95, 0);
      controlsRef.current.update();
    }
  }, [cameraView, camera, controlsRef]);

  return null;
}

function ParametricHumanRig({
  config,
  selection,
  autoRotate,
}: {
  config: AvatarConfig;
  selection: Partial<TryOnSelection>;
  autoRotate: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const scale = computeParametricBodyScale(config);

  useFrame((_, delta) => {
    if (autoRotate && groupRef.current) {
      groupRef.current.rotation.y += delta * 0.45;
    }
  });

  const topColor = resolveGarmentHex(selection.top?.primary_color, '#27272e');
  const bottomColor = resolveGarmentHex(selection.bottom?.primary_color, '#191a1f');
  const shoeColor = resolveGarmentHex(selection.footwear?.primary_color, '#121215');
  const outerwearColor = selection.outerwear
    ? resolveGarmentHex(selection.outerwear.primary_color, '#473c32')
    : null;
  const beltColor = selection.belt
    ? resolveGarmentHex(selection.belt.primary_color, '#1f1916')
    : null;
  const bagColor = selection.bag ? resolveGarmentHex(selection.bag.primary_color, '#583B2B') : null;

  const isDress = selection.top?.subcategory_slug === 'dresses';
  const isShorts = selection.bottom?.subcategory_slug === 'shorts';
  const hasSunglasses = selection.accessory?.subcategory_slug === 'sunglasses';
  const hasHat =
    selection.accessory?.subcategory_slug === 'caps' ||
    selection.accessory?.subcategory_slug === 'hats';
  const hasWatch = selection.accessory?.subcategory_slug === 'watches';

  const armAngle = config.pose === 'editorial' ? 0.24 : config.pose === 'walk' ? 0.16 : 0.1;

  return (
    <group ref={groupRef} scale={[1, scale.heightScale, 1]}>
      {/* Studio Pedestal */}
      <mesh position={[0, -0.02, 0]} receiveShadow>
        <cylinderGeometry args={[0.72, 0.78, 0.04, 48]} />
        <meshStandardMaterial color="#18181c" roughness={0.6} metalness={0.2} />
      </mesh>

      {/* Head */}
      <mesh position={[0, 1.72, 0]} castShadow>
        <sphereGeometry args={[0.135, 32, 32]} />
        <meshStandardMaterial color={config.skin_tone} roughness={0.65} />
      </mesh>

      {/* Hair Cap */}
      <mesh position={[0, 1.76, -0.015]} castShadow>
        <sphereGeometry
          args={[
            config.hair_style === 'curls' ? 0.155 : 0.143,
            24,
            24,
            0,
            Math.PI * 2,
            0,
            Math.PI * 0.62,
          ]}
        />
        <meshStandardMaterial color={config.hair_color} roughness={0.8} />
      </mesh>

      {config.hair_style === 'bun' ? (
        <mesh position={[0, 1.9, -0.05]}>
          <sphereGeometry args={[0.065, 20, 20]} />
          <meshStandardMaterial color={config.hair_color} roughness={0.8} />
        </mesh>
      ) : null}

      {config.hair_style === 'long-layered' ? (
        <mesh position={[0, 1.58, -0.08]}>
          <boxGeometry args={[0.25, 0.34, 0.1]} />
          <meshStandardMaterial color={config.hair_color} roughness={0.8} />
        </mesh>
      ) : null}

      {/* Sunglasses */}
      {hasSunglasses ? (
        <mesh position={[0, 1.73, 0.125]}>
          <boxGeometry args={[0.18, 0.045, 0.04]} />
          <meshStandardMaterial color="#0d0d10" metalness={0.6} roughness={0.2} />
        </mesh>
      ) : null}

      {/* Hat / Cap */}
      {hasHat ? (
        <group position={[0, 1.85, 0]}>
          <mesh>
            <cylinderGeometry args={[0.15, 0.15, 0.07, 24]} />
            <meshStandardMaterial color="#232329" roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.03, 0.06]}>
            <cylinderGeometry args={[0.22, 0.22, 0.015, 24]} />
            <meshStandardMaterial color="#d4b88c" roughness={0.5} />
          </mesh>
        </group>
      ) : null}

      {/* Neck */}
      <mesh position={[0, 1.56, 0]}>
        <cylinderGeometry args={[0.055, 0.062, 0.12, 20]} />
        <meshStandardMaterial color={config.skin_tone} roughness={0.65} />
      </mesh>

      {/* Upper Torso / Top Garment */}
      <mesh position={[0, 1.27, 0]} scale={[scale.shoulderScale, 1, scale.waistScale]} castShadow>
        <cylinderGeometry args={[0.19, 0.155, 0.48, 28]} />
        <meshStandardMaterial color={topColor} roughness={0.75} />
      </mesh>

      {/* Optional Outerwear Shell */}
      {outerwearColor ? (
        <mesh
          position={[0, 1.26, -0.01]}
          scale={[scale.shoulderScale * 1.08, 1.02, scale.waistScale * 1.08]}
          castShadow
        >
          <cylinderGeometry args={[0.205, 0.175, 0.52, 28, 1, false, 0.35, Math.PI * 1.78]} />
          <meshStandardMaterial color={outerwearColor} roughness={0.7} />
        </mesh>
      ) : null}

      {/* Left & Right Arms */}
      <group position={[-0.24 * scale.shoulderScale, 1.44, 0]} rotation={[0, 0, armAngle]}>
        <mesh position={[0, -0.24, 0]} scale={[scale.limbScale, 1, scale.limbScale]} castShadow>
          <cylinderGeometry args={[0.052, 0.042, 0.52, 20]} />
          <meshStandardMaterial color={outerwearColor ?? topColor} roughness={0.75} />
        </mesh>
        <mesh position={[0, -0.52, 0]}>
          <sphereGeometry args={[0.042, 16, 16]} />
          <meshStandardMaterial color={config.skin_tone} roughness={0.65} />
        </mesh>
        {hasWatch ? (
          <mesh position={[0, -0.45, 0]}>
            <cylinderGeometry args={[0.048, 0.048, 0.03, 18]} />
            <meshStandardMaterial color="#d4b88c" metalness={0.8} roughness={0.25} />
          </mesh>
        ) : null}
      </group>

      <group position={[0.24 * scale.shoulderScale, 1.44, 0]} rotation={[0, 0, -armAngle]}>
        <mesh position={[0, -0.24, 0]} scale={[scale.limbScale, 1, scale.limbScale]} castShadow>
          <cylinderGeometry args={[0.052, 0.042, 0.52, 20]} />
          <meshStandardMaterial color={outerwearColor ?? topColor} roughness={0.75} />
        </mesh>
        <mesh position={[0, -0.52, 0]}>
          <sphereGeometry args={[0.042, 16, 16]} />
          <meshStandardMaterial color={config.skin_tone} roughness={0.65} />
        </mesh>
      </group>

      {/* Pelvis / Belt */}
      <mesh position={[0, 0.99, 0]} scale={[scale.hipScale, 1, scale.waistScale]}>
        <cylinderGeometry args={[0.155, 0.175, 0.14, 24]} />
        <meshStandardMaterial color={isDress ? topColor : bottomColor} roughness={0.78} />
      </mesh>

      {beltColor && !isDress ? (
        <group position={[0, 1.03, 0]} scale={[scale.waistScale, 1, scale.waistScale]}>
          <mesh>
            <cylinderGeometry args={[0.165, 0.165, 0.04, 24]} />
            <meshStandardMaterial color={beltColor} roughness={0.45} />
          </mesh>
          <mesh position={[0, 0, 0.162]}>
            <boxGeometry args={[0.045, 0.045, 0.015]} />
            <meshStandardMaterial color="#d4b88c" metalness={0.85} roughness={0.2} />
          </mesh>
        </group>
      ) : null}

      {/* Lower Body: Dress Skirt OR Trousers/Shorts */}
      {isDress ? (
        <mesh position={[0, 0.66, 0]} scale={[scale.hipScale, 1, scale.hipScale]} castShadow>
          <cylinderGeometry args={[0.17, 0.28, 0.58, 28]} />
          <meshStandardMaterial color={topColor} roughness={0.75} />
        </mesh>
      ) : null}

      {/* Left & Right Legs */}
      {[-0.095 * scale.hipScale, 0.095 * scale.hipScale].map((xPos, idx) => (
        <group
          key={idx}
          position={[xPos, 0.92, 0]}
          rotation={[config.pose === 'walk' ? (idx === 0 ? 0.1 : -0.1) : 0, 0, 0]}
        >
          {/* Upper leg / Shorts / Trousers */}
          <mesh position={[0, -0.22, 0]} scale={[scale.limbScale, 1, scale.limbScale]} castShadow>
            <cylinderGeometry args={[0.072, 0.058, 0.44, 20]} />
            <meshStandardMaterial
              color={isDress ? config.skin_tone : bottomColor}
              roughness={0.75}
            />
          </mesh>

          {/* Lower leg / Shorts expose skin */}
          <mesh position={[0, -0.62, 0]} scale={[scale.limbScale, 1, scale.limbScale]} castShadow>
            <cylinderGeometry args={[0.056, 0.045, 0.42, 20]} />
            <meshStandardMaterial
              color={isDress || isShorts ? config.skin_tone : bottomColor}
              roughness={0.75}
            />
          </mesh>

          {/* Footwear */}
          <mesh position={[0, -0.86, 0.035]} castShadow>
            <boxGeometry args={[0.095 * scale.limbScale, 0.08, 0.2]} />
            <meshStandardMaterial color={shoeColor} roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Optional Bag */}
      {bagColor ? (
        <mesh position={[0.29 * scale.hipScale, 0.94, 0.03]} castShadow>
          <boxGeometry args={[0.09, 0.2, 0.16]} />
          <meshStandardMaterial color={bagColor} roughness={0.55} />
        </mesh>
      ) : null}
    </group>
  );
}

export function Avatar3DScene({ config, selection, cameraView, autoRotate }: Avatar3DSceneProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [0, 1.05, 3.3], fov: 40 }}
      className="h-full w-full"
    >
      <color attach="background" args={['#0d0d10']} />
      <ambientLight intensity={0.7} />
      <hemisphereLight args={['#f5f0e8', '#1a1a1f', 0.6]} />
      <directionalLight position={[3, 5, 4]} intensity={1.3} castShadow />
      <directionalLight position={[-3, 3, -3]} intensity={0.45} color="#d4b88c" />

      <ParametricHumanRig config={config} selection={selection} autoRotate={autoRotate} />

      <CameraController cameraView={cameraView} controlsRef={controlsRef} />
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minDistance={1.9}
        maxDistance={5.2}
        minPolarAngle={0.4}
        maxPolarAngle={Math.PI / 1.95}
      />
    </Canvas>
  );
}
