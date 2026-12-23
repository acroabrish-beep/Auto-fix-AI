import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * XP130-inspired exterior trim details layered onto the procedural hatchback.
 *
 * These are educational, recognisable styling cues (character line, door shut
 * lines, emblems, lamps, mud flaps), not Toyota CAD geometry or OEM dimensions.
 * Keeping them in one module makes the vehicle replaceable by a licensed GLB
 * without touching the workshop UI.
 */
export interface VitzDetailMaterials {
  body: THREE.Material;
  trim: THREE.Material;
  chrome: THREE.Material;
  amber: THREE.Material;
  red: THREE.Material;
}

export interface VitzDetailDeps {
  car: THREE.Group;
  materials: VitzDetailMaterials;
}

export interface VitzDetailHandles {
  group: THREE.Group;
  namedParts: Map<string, THREE.Object3D>;
}

function mesh(
  parent: THREE.Group,
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: [number, number, number],
  rotation: [number, number, number] = [0, 0, 0],
  namedParts?: Map<string, THREE.Object3D>,
): THREE.Mesh {
  const object = new THREE.Mesh(geometry, material);
  object.name = name;
  object.position.set(...position);
  object.rotation.set(...rotation);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  namedParts?.set(name, object);
  return object;
}

export function buildVitzExteriorDetails({ car, materials }: VitzDetailDeps): VitzDetailHandles {
  const group = new THREE.Group();
  group.name = 'xp130-inspired-exterior-details';
  car.add(group);
  const namedParts = new Map<string, THREE.Object3D>();

  for (const side of [1, -1] as const) {
    const label = side === 1 ? 'left' : 'right';
    // Character line along the shoulder.
    mesh(
      group,
      `xp130-character-line-${label}`,
      new THREE.BoxGeometry(3.6, 0.012, 0.012),
      materials.trim,
      [0.02, 0.79, side * 0.854],
      [0, 0, 0],
      namedParts,
    );
    // Door shut lines give the five-door hatchback its panel structure.
    for (const [index, x] of [0.22, -0.36, -1.14].entries()) {
      mesh(
        group,
        `xp130-door-seam-${label}-${index + 1}`,
        new THREE.BoxGeometry(0.01, 0.4, 0.012),
        materials.trim,
        [x, 0.66, side * 0.856],
        [0, 0, 0],
        namedParts,
      );
    }
    // Rubber beltline seal under the side glass.
    mesh(
      group,
      `xp130-window-belt-seal-${label}`,
      new THREE.BoxGeometry(1.72, 0.018, 0.018),
      materials.trim,
      [-0.38, 1.055, side * 0.858],
      [0, 0, 0],
      namedParts,
    );
    // Rocker/sill extension and mud flaps.
    mesh(
      group,
      `xp130-side-sill-${label}`,
      new RoundedBoxGeometry(2.65, 0.055, 0.07, 2, 0.02),
      materials.trim,
      [-0.1, 0.31, side * 0.815],
      [0, 0, 0],
      namedParts,
    );
    for (const [index, x] of [0.92, -0.9].entries()) {
      mesh(
        group,
        `xp130-mud-flap-${label}-${index + 1}`,
        new THREE.BoxGeometry(0.16, 0.15, 0.025),
        materials.trim,
        [x, 0.2, side * 0.79],
        [0, 0, 0],
        namedParts,
      );
    }
    // Side indicator repeater on the front fender.
    mesh(
      group,
      `xp130-side-indicator-${label}`,
      new THREE.BoxGeometry(0.055, 0.028, 0.018),
      materials.amber,
      [0.9, 0.8, side * 0.862],
      [0, 0, 0],
      namedParts,
    );
  }

  // Fuel filler door on the rear quarter.
  mesh(
    group,
    'xp130-fuel-filler-door',
    new THREE.CylinderGeometry(0.085, 0.085, 0.012, 24),
    materials.body,
    [-1.48, 0.72, 0.842],
    [Math.PI / 2, 0, 0],
    namedParts,
  );

  // Front and rear emblems (stylised, not OEM artwork).
  mesh(
    group,
    'xp130-front-emblem',
    new THREE.CylinderGeometry(0.052, 0.052, 0.018, 20),
    materials.chrome,
    [2.078, 0.63, 0],
    [0, 0, Math.PI / 2],
    namedParts,
  );
  mesh(
    group,
    'xp130-rear-emblem',
    new THREE.CylinderGeometry(0.045, 0.045, 0.015, 20),
    materials.chrome,
    [-2.072, 0.67, 0],
    [0, 0, Math.PI / 2],
    namedParts,
  );

  // Front lip, fog lamps and rear diffuser/reflectors.
  mesh(
    group,
    'xp130-front-lip',
    new RoundedBoxGeometry(0.12, 0.07, 1.34, 2, 0.025),
    materials.trim,
    [2.035, 0.29, 0],
    [0, 0, 0],
    namedParts,
  );
  for (const side of [1, -1] as const) {
    mesh(
      group,
      `xp130-fog-lamp-${side === 1 ? 'left' : 'right'}`,
      new THREE.CylinderGeometry(0.045, 0.045, 0.025, 16),
      materials.chrome,
      [2.055, 0.41, side * 0.63],
      [0, 0, Math.PI / 2],
      namedParts,
    );
    mesh(
      group,
      `xp130-rear-reflector-${side === 1 ? 'left' : 'right'}`,
      new THREE.BoxGeometry(0.018, 0.045, 0.13),
      materials.red,
      [-2.052, 0.41, side * 0.62],
      [0, 0, 0],
      namedParts,
    );
  }
  mesh(
    group,
    'xp130-rear-diffuser',
    new RoundedBoxGeometry(0.12, 0.075, 1.28, 2, 0.025),
    materials.trim,
    [-2.035, 0.3, 0],
    [0, 0, 0],
    namedParts,
  );

  // High-mount stop lamp and hatch handle.
  mesh(
    group,
    'xp130-high-mount-stop-lamp',
    new THREE.BoxGeometry(0.055, 0.025, 0.48),
    materials.red,
    [-1.43, 1.53, 0],
    [0, 0, 0],
    namedParts,
  );
  mesh(
    group,
    'xp130-hatch-handle',
    new RoundedBoxGeometry(0.03, 0.03, 0.24, 2, 0.01),
    materials.chrome,
    [-2.07, 0.64, 0],
    [0, 0, 0],
    namedParts,
  );

  // Short roof antenna and front wiper arms.
  mesh(
    group,
    'xp130-antenna-base',
    new THREE.CylinderGeometry(0.022, 0.028, 0.03, 10),
    materials.trim,
    [-0.92, 1.56, 0],
    [0, 0, 0],
    namedParts,
  );
  mesh(
    group,
    'xp130-antenna-rod',
    new THREE.CylinderGeometry(0.006, 0.01, 0.26, 8),
    materials.trim,
    [-0.99, 1.68, 0],
    [0, 0, 0.35],
    namedParts,
  );
  for (const [index, z] of [0.26, -0.2].entries()) {
    mesh(
      group,
      `xp130-wiper-${index + 1}`,
      new THREE.BoxGeometry(0.42, 0.012, 0.018),
      materials.trim,
      [0.84, 1.05, z],
      [0, 0, 0.08],
      namedParts,
    );
  }

  // Simple license-plate mounts front and rear.
  for (const [name, x] of [['front', 2.092], ['rear', -2.086]] as const) {
    mesh(
      group,
      `xp130-${name}-plate-mount`,
      new THREE.BoxGeometry(0.012, 0.12, 0.32),
      materials.chrome,
      [x, 0.5, 0],
      [0, 0, 0],
      namedParts,
    );
  }

  return { group, namedParts };
}
