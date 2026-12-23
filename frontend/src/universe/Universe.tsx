
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, OrbitControls, Stars } from "@react-three/drei";
import * as THREE from "three";

import Planet from "./Planet";
import { moonNames } from "./moonConfig";
import MoonPanel from "../MoonPanel";
import { planets, type PlanetInfo } from "./planetData";

const ORBIT_RADIUS = 8.5;
const ORBIT_SPEED = 0.035;

const INITIAL_CAMERA_POSITION: [number, number, number] = [0, 14, 25];

const workspaceFeatures = moonNames;

function getOrbitalPosition(
  index: number,
  elapsedTime: number,
): [number, number, number] {
  const angle =
    (index / planets.length) * Math.PI * 2 +
    elapsedTime * ORBIT_SPEED;

  return [
    Math.cos(angle) * ORBIT_RADIUS,
    Math.sin(angle * 2) * 0.25,
    Math.sin(angle) * ORBIT_RADIUS,
  ];
}

function AnimatedPlanet({
  planet,
  index,
  isSelected,
  onSelect,
  onSelectMoon,
}: {
  planet: PlanetInfo;
  index: number;
  isSelected: boolean;
  onSelect: (planet: PlanetInfo) => void;
  onSelectMoon: (moon: string, object?: THREE.Object3D) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const [x, y, z] = getOrbitalPosition(
      index,
      clock.elapsedTime,
    );

    groupRef.current?.position.set(x, y, z);
  });

  return (
    <group ref={groupRef} position={planet.position}>
      <Planet
        planet={planet}
        position={[0, 0, 0]}
        isSelected={isSelected}
        onSelect={onSelect}
        onSelectMoon={onSelectMoon}
      />
    </group>
  );
}

function UniverseScene({
  focusRef,
  selectedPlanet,
  onSelect,
  onSelectMoon,
}: {
  selectedPlanet: PlanetInfo | null;
  focusRef: { current: THREE.Object3D | null };
  onSelect: (planet: PlanetInfo) => void;
  onSelectMoon: (moon: string, object?: THREE.Object3D) => void;
}) {
  const controlsRef = useRef<any>(null);
  const foregroundStarsRef = useRef<THREE.Group>(null);
  const distantStarsRef = useRef<THREE.Group>(null);

  const { camera } = useThree();

  const cameraTarget = useMemo(
    () => new THREE.Vector3(0, 0, 0),
    [],
  );

  const desiredCameraPosition = useMemo(
    () => new THREE.Vector3(...INITIAL_CAMERA_POSITION),
    [],
  );

  const selectedPlanetIndex = selectedPlanet
    ? planets.findIndex((planet) => planet.id === selectedPlanet.id)
    : -1;

  useFrame(({ clock }, delta) => {
    const elapsedTime = clock.elapsedTime;
    const smoothness = 1 - Math.exp(-delta * 2.2);

    // Background movement
    if (foregroundStarsRef.current) {
      foregroundStarsRef.current.rotation.y += delta * 0.0025;
      foregroundStarsRef.current.rotation.x += delta * 0.0005;
    }

    if (distantStarsRef.current) {
      distantStarsRef.current.rotation.y -= delta * 0.0012;
    }

    // Camera follows the selected planet.
    if (selectedPlanetIndex >= 0) {
      const [x, y, z] = getOrbitalPosition(
        selectedPlanetIndex,
        elapsedTime,
      );

      cameraTarget.set(x, y, z);

      desiredCameraPosition.set(
        x,
        y + 2.8,
        z + 6.5,
      );
    } else {
      cameraTarget.set(0, 0, 0);
      desiredCameraPosition.set(...INITIAL_CAMERA_POSITION);
    }

    if (focusRef.current) {
      focusRef.current.getWorldPosition(cameraTarget);
      desiredCameraPosition.set(cameraTarget.x, cameraTarget.y + 0.6, cameraTarget.z + 2.6);
    }
    camera.position.lerp(
      desiredCameraPosition,
      smoothness,
    );

    if (controlsRef.current) {
      controlsRef.current.target.lerp(
        cameraTarget,
        smoothness,
      );

      controlsRef.current.update();
    }
  });

  return (
    <>
      <color attach="background" args={["#05040B"]} />
      <fog attach="fog" args={["#05040B", 30, 75]} />

      {/* Lighting */}
      <ambientLight intensity={0.38} />

      <directionalLight
        position={[-8, 10, 7]}
        intensity={2.2}
        color="#FFF0DF"
        castShadow
      />

      <pointLight
        position={[0, 2, 0]}
        intensity={16}
        color="#A875FF"
        distance={22}
      />

      <pointLight
        position={[5, 4, 5]}
        intensity={5}
        color="#55C8FF"
        distance={24}
      />

      {/* Foreground starfield */}
      <group ref={foregroundStarsRef}>
        <Stars
          radius={100}
          depth={65}
          count={4200}
          factor={3.5}
          saturation={0.15}
          fade
          speed={0.35}
        />
      </group>

      {/* Distant starfield */}
      <group ref={distantStarsRef}>
        <Stars
          radius={150}
          depth={100}
          count={2200}
          factor={2}
          saturation={0.1}
          fade
          speed={0.15}
        />
      </group>

      {/* Central ORBITAL core */}
      <mesh>
        <sphereGeometry args={[1.15, 96, 96]} />
        <meshStandardMaterial
          color="#40305C"
          emissive="#6D32FF"
          emissiveIntensity={0.75}
          metalness={0.25}
          roughness={0.72}
        />
      </mesh>

      {/* Inner core atmosphere */}
      <mesh scale={1.12}>
        <sphereGeometry args={[1.15, 64, 64]} />
        <meshBasicMaterial
          color="#9B65FF"
          transparent
          opacity={0.07}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>

      {/* Outer core glow */}
      <mesh scale={1.2}>
        <sphereGeometry args={[1.15, 48, 48]} />
        <meshBasicMaterial
          color="#7C3AED"
          transparent
          opacity={0.025}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>

      {/* Main planetary orbit */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[ORBIT_RADIUS, 0.009, 8, 240]} />
        <meshBasicMaterial
          color="#A78BFA"
          transparent
          opacity={0.2}
        />
      </mesh>

      {/* Secondary orbital line */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[ORBIT_RADIUS + 0.18, 0.004, 8, 240]} />
        <meshBasicMaterial
          color="#55C8FF"
          transparent
          opacity={0.1}
        />
      </mesh>

      {/* Animated planets */}
      <Html><span /></Html>
      {planets.map((planet, index) => (
        <AnimatedPlanet
          key={planet.id}
          planet={planet}
          index={index}
          isSelected={selectedPlanet?.id === planet.id}
          onSelect={onSelect}
          onSelectMoon={onSelectMoon}
        />
      ))}

      {/* Camera controls */}
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableZoom
        minDistance={2.5}
        maxDistance={30}
        minPolarAngle={0.35}
        maxPolarAngle={1.7}
        enableDamping
        dampingFactor={0.06}
        autoRotate={false}
      />
    </>
  );
}

export default function Universe() {
  const [selectedPlanet, setSelectedPlanet] =
    useState<PlanetInfo | null>(null);

  const [selectedMoon, setSelectedMoon] =
    useState<string | null>(null);

  function handlePlanetSelect(planet: PlanetInfo) {
    focusRef.current = null;
    setFlying(null);
    setSelectedPlanet(planet);
    setSelectedMoon(null);
  }

  function returnToUniverse() {
    focusRef.current = null;
    setFlying(null);
    setSelectedPlanet(null);
    setSelectedMoon(null);
  }

  const features = selectedPlanet
    ? workspaceFeatures[selectedPlanet.id] ?? []
    : [];

  const focusRef = useRef<THREE.Object3D | null>(null);
  const [flying, setFlying] = useState<string | null>(null);
  function flyToMoon(moon: string, object?: THREE.Object3D) {
    focusRef.current = object ?? null;
    setFlying(moon);
  }
  function backToPlanet() {
    focusRef.current = null;
    setSelectedMoon(null);
  }
  useEffect(() => {
    if (!flying) return;
    const timer = window.setTimeout(() => { setSelectedMoon(flying); setFlying(null); }, 900);
    return () => window.clearTimeout(timer);
  }, [flying]);
  useEffect(() => {
    window.addEventListener("ws-universe", returnToUniverse);
    return () => window.removeEventListener("ws-universe", returnToUniverse);
  }, []);

  return (
    <main className="relative h-screen w-full overflow-hidden bg-[#05040B] text-white">

      <Canvas
        shadows
        dpr={[1, 1.7]}
        camera={{
          position: INITIAL_CAMERA_POSITION,
          fov: 48,
        }}
        gl={{
          antialias: true,
          alpha: false,
        }}
      >
        <UniverseScene
          selectedPlanet={selectedPlanet}
          onSelect={handlePlanetSelect}
          onSelectMoon={flyToMoon}
          focusRef={focusRef}
        />
      </Canvas>

      {/* ORBITAL header */}
      <header className="pointer-events-none absolute left-0 right-0 top-6 z-10 text-center">
        <img src="/orbital-logo.png" alt="" className="mx-auto mb-2 h-10 w-10" />
        <p className="text-[10px] tracking-[0.65em] text-violet-300/80 sm:text-xs">
          WORKFORCE INTELLIGENCE
        </p>

        <h1 className="mt-2 text-3xl font-semibold tracking-[0.24em] text-white sm:text-4xl">
          ORBITAL
        </h1>

        <p className="mt-2 text-xs tracking-wide text-violet-100/55 sm:text-sm">
          {selectedPlanet
            ? `Universe > ${selectedPlanet.name}`
            : "Explore your universe of operations"}
        </p>
      </header>

      {/* Return navigation */}
      {selectedPlanet && (
        <button
          onClick={returnToUniverse}
          className="absolute left-5 top-6 z-20 rounded-full border border-white/15 bg-black/40 px-4 py-2 text-xs text-white/80 backdrop-blur-md transition hover:border-violet-300/60 hover:bg-violet-500/15 sm:left-8 sm:top-8"
        >
          ← Universe
        </button>
      )}

      {/* Department information */}
      {selectedPlanet && (
        <section className="absolute bottom-5 left-1/2 z-10 w-[min(92%,460px)] -translate-x-1/2 rounded-2xl border border-violet-300/20 bg-[#100D1B]/85 p-4 shadow-2xl backdrop-blur-xl sm:bottom-7 sm:p-5">

          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] tracking-[0.3em] text-violet-300/80">
                DEPARTMENT SYSTEM
              </p>

              <h2 className="mt-1 text-lg font-semibold">
                {selectedPlanet.name}
              </h2>

              <p className="mt-1 text-xs text-gray-400">
                {selectedPlanet.subtitle}
              </p>
            </div>

            <span className="rounded-full border border-white/10 px-3 py-1 text-[10px] text-gray-300">
              {features.length} moons
            </span>
          </div>

          <div className="mt-4 border-t border-white/10 pt-3">
            {selectedMoon ? (
              <>
                <p className="text-[10px] tracking-[0.25em] text-cyan-300">
                  SELECTED SUBSYSTEM
                </p>

                <p className="mt-1 text-base font-medium text-white">
                  {selectedMoon}
                </p>

                <MoonPanel moonId={selectedMoon} onClose={backToPlanet} planet={selectedPlanet.name} moons={features} onSelect={setSelectedMoon} />
              </>
            ) : (
              <>
                <p className="text-xs font-medium text-violet-200">
                  Select a revolving moon
                </p>

                <p className="mt-1 text-xs text-gray-400">
                  Click one of the orbiting moons to open its subsystem.
                </p>
              </>
            )}
          </div>
        </section>
      )}

      {/* Universe instruction */}
      {!selectedPlanet && (
        <div className="pointer-events-none absolute bottom-7 left-0 right-0 text-center">
          <p className="text-[10px] tracking-[0.3em] text-white/35">
            SELECT A PLANET TO EXPLORE ITS DEPARTMENT
          </p>
        </div>
      )}

    </main>
  );
}
