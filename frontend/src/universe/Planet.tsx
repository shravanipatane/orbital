
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";

import type { PlanetInfo } from "./planetData";
import { createPlanetTextures } from "./planetTextures";

interface PlanetProps {
  planet: PlanetInfo;
  isSelected: boolean;
  onSelect: (planet: PlanetInfo) => void;
  onSelectMoon: (moon: string) => void;
  position?: [number, number, number];
}

const moonNames: Record<string, string[]> = {
  people: ["Employee Hub", "Availability", "Leave Station", "Comp-Off Orbit"],
  teams: ["Pod Network", "Lead Station", "Team Workload"],
  brands: ["Brand Registry", "Process Lab", "Resource Mapping"],
  time: ["Calendar Control", "Holiday Station", "Rule Engine"],
  roster: ["Monthly Planner", "Schedule Matrix", "Roster Versions"],
  conflicts: ["Coverage Scanner", "Conflict Centre", "Resolution Lab"],
  ai: ["ORBITAL Chat", "Insights", "Recommendations"],
  analytics: ["Analytics", "Performance", "Export Station"],
  automation: ["Workflow Engine", "Notifications", "Approvals"],
};

function MoonOrbit({
  planet,
  onSelectMoon,
}: {
  planet: PlanetInfo;
  onSelectMoon: (moon: string) => void;
}) {
  const orbitRef = useRef<THREE.Group>(null);
  const moons = moonNames[planet.id] ?? [];

  const orbitRadius = planet.size + 1.05;
  const orbitDepth = 0.72;

  // Continuously revolve the moons.
  useFrame((_, delta) => {
    if (orbitRef.current) {
      orbitRef.current.rotation.y += delta * 0.12;
    }
  });

  const moonTextures = useMemo(
    () =>
      moons.map((_, index) =>
        createPlanetTextures(
          index % 2 === 0 ? "#9B9AA8" : "#B5AFA6",
          index + planet.id.length * 17,
        ),
      ),
    [planet.id, moons.length],
  );

  return (
    <group ref={orbitRef} rotation={[0.38, 0, -0.15]}>

      {/* Elliptical orbital path */}
      <mesh scale={[1, 1, orbitDepth]}>
        <torusGeometry args={[orbitRadius, 0.006, 8, 160]} />
        <meshBasicMaterial
          color="#D9D5E8"
          transparent
          opacity={0.35}
        />
      </mesh>

      {moons.map((moon, index) => {
        const angle = (index / moons.length) * Math.PI * 2;

        const x = Math.cos(angle) * orbitRadius;
        const z = Math.sin(angle) * orbitRadius * orbitDepth;

        const moonSize = 0.17 + (index % 2) * 0.025;
        const texture = moonTextures[index];

        return (
          <group key={moon} position={[x, 0, z]}>

            {/* Moon surface */}
            <mesh
              castShadow
              receiveShadow
              onClick={(event) => {
                event.stopPropagation();
                onSelectMoon(moon);
              }}
            >
              <sphereGeometry args={[moonSize, 48, 48]} />

              <meshStandardMaterial
                map={texture.map}
                bumpMap={texture.bumpMap}
                bumpScale={0.035}
                roughness={0.98}
                metalness={0}
              />
            </mesh>

            {/* Moon label */}
            <Html
              position={[0, moonSize + 0.24, 0]}
              center
              distanceFactor={9}
              style={{
                pointerEvents: "none",
                whiteSpace: "nowrap",
                color: "#F4F1FF",
                fontSize: "11px",
                fontWeight: 600,
                letterSpacing: "0.025em",
                textShadow: "0 2px 8px #000, 0 0 12px #000",
                userSelect: "none",
              }}
            >
              {moon}
            </Html>
          </group>
        );
      })}
    </group>
  );
}

export default function Planet({
  planet,
  isSelected,
  onSelect,
  onSelectMoon,
  position,
}: PlanetProps) {
  const planetRef = useRef<THREE.Mesh>(null);

  // Generate planet textures once per planet.
  const textures = useMemo(
    () =>
      createPlanetTextures(
        planet.color,
        planet.id.length * 37,
      ),
    [planet.color, planet.id],
  );

  // Rotate the planet on its own axis.
  useFrame((_, delta) => {
    if (planetRef.current) {
      planetRef.current.rotation.y += delta * 0.025;
    }
  });

  return (
    <group position={position ?? planet.position}>

      {/* Main realistic planet */}
      <mesh
        ref={planetRef}
        castShadow
        receiveShadow
        onClick={(event) => {
          event.stopPropagation();
          onSelect(planet);
        }}
      >
        <sphereGeometry args={[planet.size, 128, 128]} />

        <meshStandardMaterial
          map={textures.map}
          bumpMap={textures.bumpMap}
          bumpScale={0.085}
          roughness={0.88}
          metalness={0.04}
        />
      </mesh>

      {/* Inner atmospheric halo */}
      <mesh scale={1.035}>
        <sphereGeometry args={[planet.size, 96, 96]} />

        <meshBasicMaterial
          color={planet.color}
          side={THREE.BackSide}
          transparent
          opacity={0.16}
          depthWrite={false}
        />
      </mesh>

      {/* Outer atmospheric glow */}
      <mesh scale={1.085}>
        <sphereGeometry args={[planet.size, 64, 64]} />

        <meshBasicMaterial
          color={planet.color}
          side={THREE.BackSide}
          transparent
          opacity={0.055}
          depthWrite={false}
        />
      </mesh>

      {/* Display moons when planet is selected */}
      {isSelected && (
        <MoonOrbit
          planet={planet}
          onSelectMoon={onSelectMoon}
        />
      )}

      {/* Planet name */}
      <Html
        position={[0, planet.size + 0.45, 0]}
        center
        distanceFactor={12}
        style={{ pointerEvents: "none" }}
      >
        <div
          style={{
            color: "#FFFFFF",
            fontSize: "13px",
            fontWeight: 650,
            letterSpacing: "0.04em",
            whiteSpace: "nowrap",
            textShadow: "0 2px 10px #000, 0 0 16px #000",
          }}
        >
          {planet.name}
        </div>
      </Html>

    </group>
  );
}
