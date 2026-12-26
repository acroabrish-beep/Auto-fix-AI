import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { FlowSegmentId, ElectricalSnapshot } from '../vitz/electricalSystem';
import type { WorkshopPartId } from '../workshopData';
import { createBatteryLabelTexture } from './textures';

/**
 * Detailed 12 V battery, starter, alternator, fuse/relay box and physically
 * routed wiring harness. Flow shaders travel along each TubeGeometry UV path
 * with speed/brightness driven by the simulated electrical solver; a broken
 * fuse or loose ground visibly stops the pulses at the break.
 */

interface FlowRoute {
  id: FlowSegmentId;
  points: Array<[number, number, number]>;
  radius: number;
  color: number;
  label: string;
}

const FLOW_ROUTES: readonly FlowRoute[] = [
  {
    id: 'batteryToStarter',
    label: 'B+ starter feed',
    radius: 0.014,
    color: 0xef4444,
    points: [
      [0.86, 0.96, 0.56],
      [1.0, 1.0, 0.52],
      [1.12, 0.9, 0.47],
      [1.08, 0.78, 0.43],
      [1.04, 0.72, 0.4],
    ],
  },
  {
    id: 'batteryToFuse',
    label: 'Main fuse feed',
    radius: 0.011,
    color: 0xdc2626,
    points: [
      [0.86, 0.97, 0.54],
      [0.94, 1.0, 0.32],
      [0.9, 0.98, 0.02],
      [0.86, 0.93, -0.34],
      [0.84, 0.9, -0.5],
    ],
  },
  {
    id: 'fuseToIgnition',
    label: 'Ignition feed',
    radius: 0.0075,
    color: 0xfbbf24,
    points: [
      [0.84, 0.9, -0.48],
      [0.74, 0.92, -0.32],
      [0.63, 0.93, -0.02],
      [0.56, 0.95, 0.32],
      [0.54, 0.96, 0.48],
    ],
  },
  {
    id: 'ignitionToStarterRelay',
    label: 'Starter relay control',
    radius: 0.007,
    color: 0x38bdf8,
    points: [
      [0.52, 0.97, 0.47],
      [0.66, 0.9, 0.44],
      [0.82, 0.86, 0.38],
      [0.94, 0.82, 0.36],
      [1.0, 0.78, 0.38],
    ],
  },
  {
    id: 'starterRelayToStarter',
    label: 'Starter solenoid cable',
    radius: 0.012,
    color: 0xf97316,
    points: [
      [1.0, 0.78, 0.39],
      [1.03, 0.74, 0.4],
      [1.04, 0.71, 0.4],
    ],
  },
  {
    id: 'alternatorToBattery',
    label: 'Charging output B+',
    radius: 0.014,
    color: 0xf59e0b,
    points: [
      [1.57, 0.84, 0.38],
      [1.52, 0.98, 0.3],
      [1.24, 1.02, 0.14],
      [0.98, 1.0, 0.06],
      [0.88, 0.98, 0.5],
      [0.86, 0.97, 0.56],
    ],
  },
  {
    id: 'groundReturn',
    label: 'Ground return strap',
    radius: 0.013,
    color: 0xf97316,
    points: [
      [0.7, 0.96, 0.56],
      [0.62, 0.9, 0.56],
      [0.62, 0.78, 0.5],
      [0.7, 0.62, 0.42],
      [0.9, 0.52, 0.32],
      [1.08, 0.58, 0.26],
    ],
  },
  {
    id: 'ecmToSensors',
    label: 'ECM sensor sub-harness',
    radius: 0.0055,
    color: 0x22d3ee,
    points: [
      [0.88, 0.86, 0.2],
      [1.04, 0.88, 0.06],
      [1.24, 0.82, -0.1],
      [1.32, 0.84, -0.38],
      [1.36, 0.87, -0.46],
    ],
  },
  {
    id: 'ecmToInjectors',
    label: 'Injector harness',
    radius: 0.006,
    color: 0x34d399,
    points: [
      [0.9, 0.88, 0.14],
      [1.1, 0.96, 0.04],
      [1.24, 0.97, -0.12],
      [1.24, 0.97, 0.16],
    ],
  },
  {
    id: 'ecmToCoils',
    label: 'Coil-on-plug harness',
    radius: 0.006,
    color: 0xa78bfa,
    points: [
      [0.88, 0.89, 0.18],
      [1.0, 1.04, 0.08],
      [1.16, 1.08, -0.16],
      [1.18, 1.08, 0.16],
    ],
  },
  {
    id: 'fuelPumpFeed',
    label: 'Fuel pump feed',
    radius: 0.007,
    color: 0xf472b6,
    points: [
      [0.84, 0.89, -0.54],
      [0.62, 0.58, -0.5],
      [0.0, 0.42, -0.52],
      [-0.9, 0.4, -0.48],
      [-1.36, 0.5, -0.34],
    ],
  },
];

interface FlowMaterial {
  material: THREE.ShaderMaterial;
  route: FlowRoute;
}

export interface HarnessHandles {
  update: (snapshot: ElectricalSnapshot, elapsed: number, delta: number) => void;
  dispose: () => void;
}

export interface HarnessDeps {
  car: THREE.Group;
  register: (partId: WorkshopPartId, mesh: THREE.Mesh) => void;
}

function flowMaterial(color: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uIntensity: { value: 0 },
      uReverse: { value: 0 },
      uDash: { value: 14 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uReverse;
      uniform float uDash;
      varying vec2 vUv;
      void main() {
        float u = mix(vUv.x, 1.0 - vUv.x, uReverse);
        float speed = 1.1 + uIntensity * 2.6;
        float phase = fract(u * uDash - uTime * speed);
        float pulse = smoothstep(0.72, 0.97, phase);
        vec3 base = mix(vec3(0.045, 0.05, 0.06), uColor * 0.35, 0.35 + 0.25 * uIntensity);
        vec3 lit = base + uColor * pulse * (0.55 + 1.5 * uIntensity);
        lit += vec3(1.0) * pow(pulse, 6.0) * 0.55 * uIntensity;
        gl_FragColor = vec4(lit, 1.0);
      }
    `,
  });
}

/** Small physical clamp placed along a routed wire. */
function wireClamp(material: THREE.Material): THREE.Mesh {
  const clamp = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.006, 6, 12), material);
  clamp.castShadow = true;
  return clamp;
}

export function buildElectricalHarness(deps: HarnessDeps): HarnessHandles {
  const { car, register } = deps;
  const disposables: THREE.Material[] = [];
  const flowMaterials: FlowMaterial[] = [];

  const rubber = new THREE.MeshStandardMaterial({ color: 0x14181e, roughness: 0.86, metalness: 0.08 });
  const copper = new THREE.MeshStandardMaterial({
    color: 0xc2703a,
    roughness: 0.28,
    metalness: 0.95,
  });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd4a84b, roughness: 0.3, metalness: 0.9 });
  const redPlastic = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45, metalness: 0.05 });
  const blackPlastic = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6, metalness: 0.05 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.32, metalness: 0.88 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.48, metalness: 0.7 });
  disposables.push(rubber, copper, brass, redPlastic, blackPlastic, steel, darkSteel);

  const registerMesh = (partId: WorkshopPartId, mesh: THREE.Mesh): THREE.Mesh => {
    mesh.userData.partId = partId;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (!mesh.parent) car.add(mesh);
    register(partId, mesh);
    return mesh;
  };

  const rbox = (
    w: number,
    h: number,
    d: number,
    r: number,
    material: THREE.Material,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(
      new RoundedBoxGeometry(w, h, d, 3, Math.min(r, Math.min(w, h, d) * 0.45)),
      material,
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // ------------------------------------------------------------ Battery detail
  const labelTexture = createBatteryLabelTexture();
  if (labelTexture) {
    const labelMat = new THREE.MeshStandardMaterial({
      map: labelTexture,
      roughness: 0.55,
      metalness: 0.05,
    });
    disposables.push(labelMat);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.18), labelMat);
    label.rotation.x = -Math.PI / 2;
    label.position.set(0.78, 0.9095, 0.56);
    registerMesh('battery', label);

    const sideLabel = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.17), labelMat);
    sideLabel.rotation.y = Math.PI / 2;
    sideLabel.position.set(0.953, 0.79, 0.56);
    registerMesh('battery', sideLabel);
  }

  const holdDown = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.01, 6, 4), steel);
  holdDown.rotation.x = Math.PI / 2;
  holdDown.rotation.z = Math.PI / 4;
  holdDown.scale.set(1.25, 0.86, 1);
  holdDown.position.set(0.78, 0.905, 0.56);
  car.add(holdDown);
  const holdDownBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 8), steel);
  holdDownBolt.position.set(0.62, 0.91, 0.66);
  car.add(holdDownBolt);

  const batteryRib = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.018, 0.012), blackPlastic);
  batteryRib.position.set(0.78, 0.87, 0.685);
  registerMesh('battery', batteryRib);

  // Positive terminal: red protective boot + crimp. Negative: dark clamp.
  const redBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.05, 16), redPlastic);
  redBoot.position.set(0.86, 0.955, 0.56);
  registerMesh('batteryPositive', redBoot);
  const negativeBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.045, 16), blackPlastic);
  negativeBoot.position.set(0.7, 0.95, 0.56);
  registerMesh('batteryNegative', negativeBoot);

  // Braided bare-copper ground strap from the negative post to the shock tower.
  const groundStrapPts: Array<[number, number, number]> = [
    [0.7, 0.97, 0.56],
    [0.65, 0.98, 0.58],
    [0.61, 0.92, 0.6],
    [0.6, 0.84, 0.6],
    [0.63, 0.79, 0.56],
  ];
  const groundCurve = new THREE.CatmullRomCurve3(groundStrapPts.map((p) => new THREE.Vector3(...p)));
  const groundStrap = new THREE.Mesh(
    new THREE.TubeGeometry(groundCurve, 26, 0.011, 8, false),
    copper,
  );
  groundStrap.castShadow = true;
  registerMesh('batteryNegative', groundStrap);
  const towerBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 6), brass);
  towerBolt.position.set(0.63, 0.79, 0.56);
  towerBolt.rotation.x = Math.PI / 2;
  registerMesh('batteryNegative', towerBolt);

  // ------------------------------------------------------------ Fuse & relay box
  const fuseRowConfigs: Array<[number, number, number, string]> = [
    [0.036, 0.055, 0xd97706, '10A'], // amber (red-orange) blade fuse
    [0.036, 0.055, 0x2563eb, '15A'],
    [0.036, 0.055, 0xeab308, '20A'],
    [0.052, 0.062, 0xdc2626, '40A'],
    [0.06, 0.07, 0xdc2626, '80A'],
  ];
  const fuses: THREE.Mesh[] = [];
  fuseRowConfigs.forEach(([, , color], index) => {
    const fuseMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.4,
      metalness: 0.1,
      emissive: color,
      emissiveIntensity: 0,
    });
    disposables.push(fuseMat);
    const fuse = index === 3 || index === 4
      ? rbox(index === 4 ? 0.055 : 0.045, 0.026, 0.04, 0.006, fuseMat)
      : new THREE.Mesh(
          new THREE.BoxGeometry(0.022, 0.026, 0.032),
          fuseMat,
        );
    fuse.position.set(0.775 + index * 0.032, 0.895, -0.565 - (index % 2) * 0.045);
    fuse.userData.fuseIndex = index;
    car.add(fuse);
    fuses.push(fuse);
  });

  // Blown-gap indicator for the 40A main fuse.
  const fuseGapMat = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    emissive: 0xf97316,
    emissiveIntensity: 0,
    roughness: 0.5,
  });
  disposables.push(fuseGapMat);
  const fuseGap = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.03, 0.03), fuseGapMat);
  fuseGap.position.set(0.775 + 3 * 0.032, 0.912, -0.565 - 0.045);
  car.add(fuseGap);

  // Two removable relays beside the fuses.
  const relayPositions: Array<[number, number, number]> = [
    [0.915, 0.9, -0.6],
    [0.915, 0.9, -0.52],
  ];
  const relays: THREE.Mesh[] = [];
  for (const pos of relayPositions) {
    const relay = rbox(0.038, 0.034, 0.05, 0.006, blackPlastic);
    relay.position.set(...pos);
    car.add(relay);
    relays.push(relay);
  }

  // Slightly open translucent lid so the fuses remain readable.
  const lidMat = new THREE.MeshPhysicalMaterial({
    color: 0x93c5fd,
    roughness: 0.18,
    metalness: 0.05,
    transparent: true,
    opacity: 0.32,
    clearcoat: 0.6,
    depthWrite: false,
  });
  disposables.push(lidMat);
  const lid = rbox(0.22, 0.018, 0.18, 0.008, lidMat);
  lid.position.set(0.845, 0.94, -0.57);
  lid.rotation.x = -0.14;
  car.add(lid);

  // ------------------------------------------------------------ Alternator detail
  const stator = new THREE.Group();
  for (let i = 0; i < 3; i += 1) {
    const winding = new THREE.Mesh(new THREE.TorusGeometry(0.098 - i * 0.018, 0.012, 6, 22), copper);
    winding.rotation.y = Math.PI / 2;
    winding.position.x = 1.5 + i * 0.045;
    stator.add(winding);
  }
  // Vent window frames hide gaps around the windings.
  for (let i = 0; i < 8; i += 1) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.09), steel);
    const angle = (i / 8) * Math.PI * 2;
    vent.position.set(1.55, 0.66 + Math.cos(angle) * 0.09, 0.32 + Math.sin(angle) * 0.09);
    vent.rotation.x = -angle;
    stator.add(vent);
  }
  car.add(stator);
  const altPulley = new THREE.Group();
  altPulley.position.set(1.7, 0.66, 0.32);
  const altPulleyRim = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.045, 20), darkSteel);
  altPulleyRim.rotation.z = Math.PI / 2;
  altPulley.add(altPulleyRim);
  const altPulleyBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 6), steel);
  altPulleyBolt.rotation.z = Math.PI / 2;
  altPulley.add(altPulleyBolt);
  car.add(altPulley);

  // ------------------------------------------------------------ Starter detail
  const starterBand = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.03, 20), darkSteel);
  starterBand.rotation.z = Math.PI / 2;
  starterBand.position.set(1.12, 0.48, 0.4);
  registerMesh('starter', starterBand);
  const starterTerminalMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.3,
    metalness: 0.9,
  });
  disposables.push(starterTerminalMat);
  const starterTerminal = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.06, 10), starterTerminalMat);
  starterTerminal.position.set(1.04, 0.72, 0.4);
  registerMesh('starterSolenoid', starterTerminal);

  const pinion = new THREE.Group();
  const pinionGear = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.035, 14), steel);
  pinionGear.rotation.z = Math.PI / 2;
  pinion.add(pinionGear);
  for (let i = 0; i < 12; i += 1) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.012, 0.012), steel);
    const a = (i / 12) * Math.PI * 2;
    tooth.position.set(0, Math.cos(a) * 0.044, Math.sin(a) * 0.044);
    tooth.rotation.x = -a;
    pinion.add(tooth);
  }
  pinion.position.set(0.89, 0.48, 0.4);
  registerMesh('starter', pinionGear);

  // ------------------------------------------------------------ Routed harness
  const clampMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5, metalness: 0.5 });
  disposables.push(clampMat);

  for (const route of FLOW_ROUTES) {
    const curve = new THREE.CatmullRomCurve3(
      route.points.map((p) => new THREE.Vector3(...p)),
      false,
      'catmullrom',
      0.4,
    );
    const segmentCount = Math.max(24, Math.round(curve.getLength() * 34));
    const geometry = new THREE.TubeGeometry(curve, segmentCount, route.radius, 8, false);
    const material = flowMaterial(route.color);
    disposables.push(material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = false;
    mesh.name = `wire-${route.id}`;
    car.add(mesh);
    registerMesh(route.id === 'groundReturn' ? 'engineGround' : 'mainHarness', mesh);
    flowMaterials.push({ material, route });

    // Physical loom clips every ~0.35 m along longer wires.
    if (curve.getLength() > 0.35) {
      const clampCount = Math.max(1, Math.floor(curve.getLength() / 0.35));
      for (let i = 1; i <= clampCount; i += 1) {
        const t = i / (clampCount + 1);
        const point = curve.getPointAt(t);
        const tangent = curve.getTangentAt(t);
        const clamp = wireClamp(clampMat);
        clamp.position.copy(point);
        clamp.lookAt(point.clone().add(tangent));
        car.add(clamp);
      }
    }

    // Multi-pin connector at the start of each route.
    const connector = rbox(
      route.radius * 3.4,
      route.radius * 2.6,
      route.radius * 2.8,
      0.004,
      route.id === 'groundReturn' ? copper : blackPlastic,
    );
    connector.position.fromArray(route.points[0]);
    car.add(connector);
  }

  // ------------------------------------------------------------ Fault spark
  const faultArcMat = new THREE.MeshBasicMaterial({
    color: 0xbfdbfe,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  disposables.push(faultArcMat);
  const faultArc = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), faultArcMat);
  faultArc.userData.ignoreLabelOcclusion = true;
  faultArc.position.set(0.84, 0.99, -0.5);
  car.add(faultArc);

  const update = (snapshot: ElectricalSnapshot, elapsed: number, delta: number): void => {
    for (const fm of flowMaterials) {
      const seg = snapshot.segments[fm.route.id];
      const m = fm.material;
      m.uniforms.uTime.value = elapsed;
      m.uniforms.uIntensity.value = seg.active ? seg.intensity : 0;
      m.uniforms.uReverse.value = seg.reverse ? 1 : 0;
    }

    const cranking = snapshot.keyState === 'cranking' && snapshot.starterCurrentA > 0;
    const pinionTarget = cranking ? 0.85 : 0.89;
    pinion.position.x = THREE.MathUtils.lerp(pinion.position.x, pinionTarget, 0.18);
    pinion.rotation.x += cranking ? delta * 34 : 0;
    altPulley.rotation.x += snapshot.alternatorA > 0 ? delta * (6 + snapshot.alternatorA * 0.4) : 0;

    // Blown main fuse: expose the open gap and flicker a small warning arc.
    const fuseBlown = !snapshot.mainFuseOk;
    fuseGap.visible = true;
    fuseGapMat.emissiveIntensity = fuseBlown ? 1.2 + Math.sin(elapsed * 22) * 0.5 : 0;
    const mainFuse = fuses[3];
    if (mainFuse) {
      const mat = mainFuse.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = fuseBlown ? 0.65 + Math.sin(elapsed * 17) * 0.25 : 0;
      mainFuse.scale.y = fuseBlown ? 0.72 : 1;
    }
    const arcActive = fuseBlown || !snapshot.groundOk;
    if (arcActive) {
      faultArc.position.set(
        fuseBlown ? 0.84 : 0.7,
        fuseBlown ? 0.98 : 0.95,
        fuseBlown ? -0.5 : 0.56,
      );
      faultArcMat.opacity = 0.25 + Math.max(0, Math.sin(elapsed * 19)) * 0.6;
    } else {
      faultArcMat.opacity = 0;
    }

  };

  return {
    update,
    dispose: () => {
      for (const material of disposables) material.dispose();
    },
  };
}
