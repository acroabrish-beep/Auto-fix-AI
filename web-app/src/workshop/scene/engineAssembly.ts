import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { normalizeCycleDeg, pistonTravel, valveLift } from '../engineKinematics';
import type { WorkshopPartId } from '../workshopData';

/**
 * Animated DOHC inline-4 internals and accessories for the Vitz-inspired
 * training car. Everything is procedural geometry; motion is driven by the
 * shared four-stroke kinematics (720° cycle, firing order 1-3-4-2).
 *
 * Kinematics are educational approximations, not engineering-certified
 * tolerances. Spark/combustion glows are visual effects, not real combustion.
 */

export interface EngineAssemblyState {
  crankDeg: number;
  rpm: number;
  throttlePct: number;
  elapsed: number;
  delta: number;
  engineRunning: boolean;
  cranking: boolean;
  misfire: boolean;
  coil2Ok: boolean;
  canRun: boolean;
  cutaway: boolean;
  oilDraining: boolean;
  coolantC: number;
  fanSpeedPct: number;
}

export interface EngineAssemblyHandles {
  update: (state: EngineAssemblyState) => void;
  dispose: () => void;
}

export interface EngineAssemblyDeps {
  car: THREE.Group;
  register: (partId: WorkshopPartId, mesh: THREE.Mesh) => void;
}

const CYL_Z = [-0.18, -0.06, 0.06, 0.18] as const;
const FIRING_OFFSET = [0, 540, 180, 360] as const;

export function buildEngineAssembly(deps: EngineAssemblyDeps): EngineAssemblyHandles {
  const { car, register } = deps;
  const materials: THREE.Material[] = [];

  const mat = (
    color: number,
    metalness = 0.6,
    roughness = 0.4,
    extra: Partial<THREE.MeshStandardMaterialParameters> = {},
  ): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
    materials.push(m);
    return m;
  };

  const forged = mat(0x8f9aa8, 0.9, 0.26);
  const polished = mat(0xd7dee6, 0.95, 0.16);
  const camSteel = mat(0x6b7480, 0.88, 0.24);
  const springSteel = mat(0xaab4c0, 0.9, 0.22);
  const dark = mat(0x1f2937, 0.35, 0.66);
  const rubber = mat(0x101318, 0.05, 0.92);
  const brassMat = mat(0xd4a84b, 0.9, 0.3);
  const coolantMat = mat(0xf472b6, 0.15, 0.32, { transparent: true, opacity: 0.75 });

  const flameBlueMat = new THREE.MeshBasicMaterial({
    color: 0xbfdbfe,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const flameOrangeMat = new THREE.MeshBasicMaterial({
    color: 0xfb923c,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const injectorMistMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.25,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const oilStreamMat = new THREE.MeshStandardMaterial({
    color: 0x7c4a12,
    roughness: 0.22,
    metalness: 0.15,
    transparent: true,
    opacity: 0.9,
  });
  materials.push(flameBlueMat, flameOrangeMat, injectorMistMat, oilStreamMat);

  const registerMesh = (partId: WorkshopPartId, mesh: THREE.Mesh): THREE.Mesh => {
    mesh.userData.partId = partId;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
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
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, Math.min(w, h, d) * 0.45)), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // ------------------------------------------------------------ Crankshaft
  const CRANK_Y = 0.62;
  const CRANK_R = 0.032;
  const crank = new THREE.Group();
  crank.position.set(1.22, CRANK_Y, 0.02);
  car.add(crank);
  const crankShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.52, 14), forged);
  crankShaft.rotation.x = Math.PI / 2;
  registerMesh('crankshaft', crankShaft);
  crank.add(crankShaft);
  for (let i = 0; i < 4; i += 1) {
    const cw = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.03, 0.07), forged);
    cw.position.set(0, -0.026, CYL_Z[i] - 0.02);
    cw.rotation.x = (i % 2) * Math.PI;
    registerMesh('crankshaft', cw);
    crank.add(cw);
    const journal = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 12), polished);
    journal.position.set(0, 0, CYL_Z[i]);
    journal.rotation.x = Math.PI / 2;
    registerMesh('crankshaft', journal);
    crank.add(journal);
  }

  // ------------------------------------------------------------ Connecting rods
  const rods: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i += 1) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 1, 8), polished);
    rod.position.set(1.22, 0.7, CYL_Z[i]);
    registerMesh('pistons', rod);
    car.add(rod);
    rods.push(rod);
  }

  // ------------------------------------------------------------ DOHC valvetrain
  const camshafts: THREE.Group[] = [];
  const camConfigs: Array<{ x: number; y: number; phase: number }> = [
    { x: 1.155, y: 0.935, phase: 0 },
    { x: 1.285, y: 0.935, phase: Math.PI * 0.5 },
  ];
  for (const cfg of camConfigs) {
    const cam = new THREE.Group();
    cam.position.set(cfg.x, cfg.y, 0.02);
    car.add(cam);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.48, 10), camSteel);
    shaft.rotation.x = Math.PI / 2;
    registerMesh('valves', shaft);
    cam.add(shaft);
    for (let i = 0; i < 4; i += 1) {
      const lobe = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.022, 14), camSteel);
      lobe.position.set(0, 0, CYL_Z[i]);
      lobe.scale.set(1.25, 0.72, 1);
      lobe.rotation.z = cfg.phase + (i / 4) * Math.PI * 2;
      registerMesh('valves', lobe);
      cam.add(lobe);
    }
    camshafts.push(cam);
  }

  // Helical valve springs share one geometry; each valve compresses its spring.
  const springGeometry = new THREE.TorusGeometry(0.019, 0.0055, 5, 10);
  const springs: THREE.Object3D[] = [];
  for (let i = 0; i < 8; i += 1) {
    const springGroup = new THREE.Group();
    for (let ring = 0; ring < 4; ring += 1) {
      const ringMesh = new THREE.Mesh(springGeometry, springSteel);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.y = -0.018 + ring * 0.012;
      springGroup.add(ringMesh);
    }
    springGroup.position.set(1.22, 0.93, CYL_Z[Math.floor(i / 2)] + (i % 2 === 0 ? 0.045 : -0.045));
    car.add(springGroup);
    springs.push(springGroup);
  }

  // Timing chain and sprockets on the front face of the engine.
  const timingGroup = new THREE.Group();
  timingGroup.position.x = 1.47;
  car.add(timingGroup);
  const sprocketGeometry = new THREE.CylinderGeometry(0.045, 0.045, 0.022, 18);
  sprocketGeometry.rotateZ(Math.PI / 2);
  const tCrankSprocket = new THREE.Mesh(sprocketGeometry, forged);
  tCrankSprocket.position.set(0, 0.56, 0.02);
  timingGroup.add(tCrankSprocket);
  const camSprocketGeometry = new THREE.CylinderGeometry(0.055, 0.055, 0.022, 18);
  camSprocketGeometry.rotateZ(Math.PI / 2);
  const camSprockets: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const sprocket = new THREE.Mesh(camSprocketGeometry, forged);
    sprocket.position.set(0, 0.93, 0.02 + side * 0.11);
    timingGroup.add(sprocket);
    camSprockets.push(sprocket);
  }
  const chainPts = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, 0.56 - 0.05, 0.02),
      new THREE.Vector3(0, 0.66, 0.02 - 0.08),
      new THREE.Vector3(0, 0.88, 0.02 - 0.16),
      new THREE.Vector3(0, 0.93 + 0.06, 0.02 - 0.11),
      new THREE.Vector3(0, 0.93 + 0.06, 0.02 + 0.11),
      new THREE.Vector3(0, 0.88, 0.02 + 0.16),
      new THREE.Vector3(0, 0.66, 0.02 + 0.08),
    ],
    true,
    'catmullrom',
    0.5,
  );
  const chain = new THREE.Mesh(new THREE.TubeGeometry(chainPts, 48, 0.007, 6, true), camSteel);
  timingGroup.add(chain);

  // ------------------------------------------------------------ Spark & combustion FX
  const sparkFlashes: THREE.Mesh[] = [];
  const combustionGlows: THREE.Mesh[] = [];
  const injectorMists: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i += 1) {
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), flameBlueMat.clone());
    spark.userData.ignoreLabelOcclusion = true;
    materials.push(spark.material as THREE.Material);
    spark.position.set(1.22, 0.865, CYL_Z[i]);
    car.add(spark);
    sparkFlashes.push(spark);

    const glowMat = flameOrangeMat.clone();
    materials.push(glowMat);
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 12, 1, true), glowMat);
    glow.userData.ignoreLabelOcclusion = true;
    glow.position.set(1.22, 0.74, CYL_Z[i]);
    car.add(glow);
    combustionGlows.push(glow);

    const mist = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.045, 8, 1, true), injectorMistMat);
    mist.userData.ignoreLabelOcclusion = true;
    mist.position.set(1.22, 0.86, CYL_Z[i] + (i % 2 === 0 ? 0.03 : -0.03));
    mist.rotation.x = Math.PI;
    car.add(mist);
    injectorMists.push(mist);
  }

  // Individual coil-on-plug pack #2 darkens when the faulty coil fault is active.
  const coil2Mat = mat(0x1f2937, 0.2, 0.65);
  const coil2Marker = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.1, 12), coil2Mat);
  coil2Marker.position.set(1.18, 1.0, CYL_Z[1]);
  registerMesh('sparkPlug', coil2Marker);
  car.add(coil2Marker);

  // ------------------------------------------------------------ Serpentine belt drive
  const accessoryPlaneX = 1.735;
  const pulleyDefs: Array<{ y: number; z: number; radius: number; ratio: number }> = [
    { y: 0.56, z: 0.02, radius: 0.075, ratio: 1 },
    { y: 0.66, z: 0.32, radius: 0.058, ratio: 1.9 },
    { y: 0.8, z: 0.08, radius: 0.05, ratio: 1.25 },
    { y: 0.5, z: -0.26, radius: 0.055, ratio: 0.85 },
  ];
  const pulleys: THREE.Group[] = [];
  for (const def of pulleyDefs) {
    const group = new THREE.Group();
    group.position.set(accessoryPlaneX, def.y, def.z);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(def.radius, def.radius, 0.03, 20), dark);
    rim.rotation.z = Math.PI / 2;
    rim.castShadow = true;
    group.add(rim);
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.034, def.radius * 0.9, 0.012), polished);
    mark.position.y = def.radius * 0.45;
    group.add(mark);
    car.add(group);
    pulleys.push(group);
  }
  const beltPts = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(accessoryPlaneX, 0.56 + 0.085, 0.02),
      new THREE.Vector3(accessoryPlaneX, 0.66, 0.32 + 0.068),
      new THREE.Vector3(accessoryPlaneX, 0.8 + 0.06, 0.08),
      new THREE.Vector3(accessoryPlaneX, 0.62, -0.18),
      new THREE.Vector3(accessoryPlaneX, 0.5 - 0.063, -0.26),
      new THREE.Vector3(accessoryPlaneX, 0.48, -0.2),
      new THREE.Vector3(accessoryPlaneX, 0.47, 0.0),
    ],
    true,
    'catmullrom',
    0.5,
  );
  const belt = new THREE.Mesh(new THREE.TubeGeometry(beltPts, 56, 0.011, 6, true), rubber);
  belt.castShadow = true;
  car.add(belt);

  // ------------------------------------------------------------ Fuel rail & injectors
  const fuelRail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.44, 12), brassMat);
  fuelRail.rotation.x = Math.PI / 2;
  fuelRail.position.set(1.24, 0.955, 0.0);
  registerMesh('engineBlock', fuelRail);
  car.add(fuelRail);
  for (let i = 0; i < 4; i += 1) {
    const injector = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.01, 0.05, 8), dark);
    injector.position.set(1.24, 0.915, CYL_Z[i]);
    injector.rotation.z = 0.35;
    registerMesh('engineBlock', injector);
    car.add(injector);
  }
  const fuelPulse = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), injectorMistMat.clone());
  fuelPulse.userData.ignoreLabelOcclusion = true;
  materials.push(fuelPulse.material as THREE.Material);
  fuelPulse.position.set(1.24, 0.955, 0.1);
  fuelPulse.visible = false;
  car.add(fuelPulse);

  // ------------------------------------------------------------ Air intake & throttle
  const filterMat = mat(0xc7a25a, 0.05, 0.95);
  for (let i = 0; i < 9; i += 1) {
    const pleat = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.105, 0.24), filterMat);
    pleat.position.set(0.96 + i * 0.032, 0.855, -0.5);
    pleat.rotation.y = 0.22;
    registerMesh('airFilterBox', pleat);
    car.add(pleat);
  }
  const maf = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 14), dark);
  maf.rotation.x = Math.PI / 2;
  maf.position.set(1.4, 0.86, -0.42);
  registerMesh('airFilterBox', maf);
  car.add(maf);
  const mafPlug = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.035), mat(0x475569, 0.3, 0.6));
  mafPlug.position.set(1.4, 0.9, -0.42);
  registerMesh('airFilterBox', mafPlug);
  car.add(mafPlug);

  const throttleBody = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.09, 16, 1, true), polished);
  throttleBody.rotation.z = Math.PI / 2;
  throttleBody.position.set(1.43, 0.83, -0.04);
  registerMesh('throttleBody', throttleBody);
  car.add(throttleBody);
  const throttleButterfly = new THREE.Group();
  throttleButterfly.position.set(1.43, 0.83, -0.04);
  const flap = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.008, 16), brassMat);
  flap.rotation.z = Math.PI / 2;
  throttleButterfly.add(flap);
  car.add(throttleButterfly);

  // ------------------------------------------------------------ Cooling flow & reservoir
  const coolantCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(1.83, 0.88, 0.28),
      new THREE.Vector3(1.68, 0.92, 0.2),
      new THREE.Vector3(1.48, 0.89, 0.16),
      new THREE.Vector3(1.38, 0.86, 0.08),
      new THREE.Vector3(1.2, 0.7, 0.02),
      new THREE.Vector3(1.33, 0.6, 0.08),
      new THREE.Vector3(1.42, 0.56, 0.18),
      new THREE.Vector3(1.62, 0.52, 0.28),
      new THREE.Vector3(1.83, 0.5, 0.33),
    ],
    false,
    'catmullrom',
    0.5,
  );
  const BEAD_COUNT = 18;
  const beadGeometry = new THREE.SphereGeometry(0.013, 8, 6);
  const beadMaterial = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.9 });
  materials.push(beadMaterial);
  const coolantBeads = new THREE.InstancedMesh(beadGeometry, beadMaterial, BEAD_COUNT);
  coolantBeads.userData.ignoreLabelOcclusion = true;
  coolantBeads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  coolantBeads.frustumCulled = false;
  for (let i = 0; i < BEAD_COUNT; i += 1) coolantBeads.setColorAt(i, new THREE.Color(0x60a5fa));
  car.add(coolantBeads);

  const reservoirLevel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.01, 0.14), coolantMat);
  reservoirLevel.position.set(1.6, 0.83, 0.55);
  registerMesh('radiator', reservoirLevel);
  car.add(reservoirLevel);

  // ------------------------------------------------------------ Oil drain stream & pan
  const drainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.3, 0.4, 0.1),
    new THREE.Vector3(1.29, 0.3, 0.09),
    new THREE.Vector3(1.26, 0.18, 0.08),
    new THREE.Vector3(1.24, 0.12, 0.06),
  ]);
  const oilStream = new THREE.Mesh(new THREE.TubeGeometry(drainCurve, 12, 0.009, 6, false), oilStreamMat);
  oilStream.userData.ignoreLabelOcclusion = true;
  oilStream.visible = false;
  car.add(oilStream);
  const drainPan = rbox(0.52, 0.09, 0.36, 0.04, mat(0x0f172a, 0.25, 0.62));
  drainPan.position.set(1.24, 0.075, 0.05);
  car.add(drainPan);
  const drainPanPool = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.012, 0.28), oilStreamMat);
  drainPanPool.userData.ignoreLabelOcclusion = true;
  drainPanPool.position.set(1.24, 0.114, 0.05);
  drainPanPool.visible = false;
  car.add(drainPanPool);
  for (const [wx, wz] of [
    [1.03, -0.08],
    [1.45, -0.08],
    [1.03, 0.18],
    [1.45, 0.18],
  ] as const) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.025, 10), rubber);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.035, wz);
    car.add(wheel);
  }

  // Reusable frame temporaries.
  const up = new THREE.Vector3(0, 1, 0);
  const startVec = new THREE.Vector3();
  const endVec = new THREE.Vector3();
  const dirVec = new THREE.Vector3();
  const midVec = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  const beadPos = new THREE.Vector3();
  const beadScale = new THREE.Vector3();
  const identityQuat = new THREE.Quaternion();
  const coolColor = new THREE.Color(0x38bdf8);
  const warmColor = new THREE.Color(0xf59e0b);
  const hotColor = new THREE.Color(0xef4444);

  const update = (state: EngineAssemblyState): void => {
    const {
      crankDeg,
      rpm,
      throttlePct,
      elapsed,
      delta,
      engineRunning,
      cranking,
      misfire,
      coil2Ok,
      canRun,
      cutaway,
      oilDraining,
      coolantC,
      fanSpeedPct,
    } = state;

    // Crank rotation follows live angle; when off, angle is 0.
    crank.rotation.z = -(crankDeg * Math.PI) / 180;
    for (const cam of camshafts) cam.rotation.z = -(crankDeg * Math.PI) / 360;
    tCrankSprocket.rotation.x = (crankDeg * Math.PI) / 180;
    for (const sprocket of camSprockets) sprocket.rotation.x = (crankDeg * Math.PI) / 360;

    // Connecting rods follow the slider-crank approximation.
    for (let i = 0; i < 4; i += 1) {
      const travel = engineRunning || cranking ? pistonTravel(crankDeg, i) : 0.5;
      const pistonY = 0.76 - travel * 0.06;
      const crankPinY = CRANK_Y + CRANK_R * (1 - 2 * travel);
      startVec.set(1.22, crankPinY, CYL_Z[i]);
      endVec.set(1.22, pistonY, CYL_Z[i]);
      dirVec.subVectors(endVec, startVec);
      const length = dirVec.length();
      midVec.addVectors(startVec, endVec).multiplyScalar(0.5);
      quat.setFromUnitVectors(up, dirVec.normalize());
      rods[i].position.copy(midVec);
      rods[i].quaternion.copy(quat);
      rods[i].scale.set(1, length, 1);
    }

    // Valve springs compress with cam lift.
    for (let i = 0; i < 8; i += 1) {
      const cylinder = Math.floor(i / 2);
      const kind = i % 2 === 0 ? 'intake' : 'exhaust';
      const lift = engineRunning || cranking ? valveLift(crankDeg, cylinder, kind) : 0;
      const spring = springs[i];
      spring.scale.y = 1 - lift * 0.32;
      spring.position.y = 0.9 + lift * 0.018;
    }

    // Spark at TDC compression and combustion glow just after.
    for (let i = 0; i < 4; i += 1) {
      const rel = normalizeCycleDeg(crankDeg - FIRING_OFFSET[i]);
      let spark = 0;
      let burn = 0;
      if (engineRunning) {
        const sparkDist = Math.abs(rel - 360);
        spark = sparkDist < 10 ? 1 - sparkDist / 10 : 0;
        if (rel >= 360 && rel < 540) {
          burn = 1 - (rel - 360) / 180;
        }
        if (misfire && i === 1) {
          spark = 0;
          burn = 0;
        }
        if (!coil2Ok && i === 1) {
          spark = 0;
        }
      }
      const sparkMesh = sparkFlashes[i];
      const sMat = sparkMesh.material as THREE.MeshBasicMaterial;
      sMat.opacity = spark * (0.85 + 0.15 * Math.sin(elapsed * 90));
      const s = 0.4 + spark * 1.1;
      sparkMesh.scale.setScalar(s);

      const glowMesh = combustionGlows[i];
      const gMat = glowMesh.material as THREE.MeshBasicMaterial;
      gMat.opacity = burn * 0.42;
      glowMesh.scale.set(1, 0.6 + burn * 0.7, 1);

      // Fuel injector micro-mist during the intake stroke.
      const mistMesh = injectorMists[i];
      const mMat = mistMesh.material as THREE.MeshBasicMaterial;
      const intake = engineRunning && rel > 10 && rel < 120;
      const pulse = intake ? Math.sin(((rel - 10) / 110) * Math.PI) : 0;
      mMat.opacity = pulse * 0.55;
      mistMesh.scale.setScalar(0.6 + pulse * 0.7);
    }

    // Belt and accessory pulleys spin with RPM; belt shivers slightly.
    if (engineRunning || cranking) {
      const omega = cranking ? 14 : rpm * 0.0016;
      pulleys.forEach((pulley, index) => {
        const def = pulleyDefs[index];
        pulley.rotation.x -= delta * omega * 40 * def.ratio;
      });
      const jitter = misfire ? 0.006 : 0.0015;
      belt.position.y = Math.sin(elapsed * 55) * jitter;
    }
    // Throttle butterfly opens with the throttle slider.
    throttleButterfly.rotation.z = 0.12 + (Math.min(100, Math.max(0, throttlePct)) / 100) * 1.15;

    // Fuel pulse flicker.
    fuelPulse.visible = engineRunning && canRun;
    if (fuelPulse.visible) {
      const t = ((elapsed * 2.4) % 1) * 0.4;
      fuelPulse.position.z = -0.18 + t;
      (fuelPulse.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.35 * Math.abs(Math.sin(elapsed * 16));
    }

    // Coolant beads circulate faster as the engine warms/fan runs.
    const flowSpeed = engineRunning ? 0.07 + fanSpeedPct * 0.0006 : 0;
    const heat = Math.min(1, Math.max(0, (coolantC - 28) / 82));
    if (heat < 0.5) color.copy(coolColor).lerp(warmColor, heat * 2);
    else color.copy(warmColor).lerp(hotColor, (heat - 0.5) * 2);
    for (let i = 0; i < BEAD_COUNT; i += 1) {
      const t = flowSpeed > 0 ? (elapsed * flowSpeed + i / BEAD_COUNT) % 1 : i / BEAD_COUNT;
      coolantCurve.getPointAt(t, beadPos);
      beadScale.setScalar(flowSpeed > 0 ? 1 : 0.4);
      matrix.compose(beadPos, identityQuat, beadScale);
      coolantBeads.setMatrixAt(i, matrix);
      coolantBeads.setColorAt(i, color);
    }
    coolantBeads.instanceMatrix.needsUpdate = true;
    if (coolantBeads.instanceColor) coolantBeads.instanceColor.needsUpdate = true;

    reservoirLevel.position.y = 0.775 + heat * 0.085;
    reservoirLevel.scale.y = 0.8 + heat * 1.6;

    oilStream.visible = oilDraining;
    drainPanPool.visible = oilDraining;
    if (oilDraining) {
      oilStreamMat.opacity = 0.75 + 0.2 * Math.sin(elapsed * 18);
    }

    // Internal parts only need to cast shadows in cutaway; the opaque block
    // hides them in normal mode anyway.
    if (cutaway) {
      coil2Mat.color.setHex(coil2Ok ? 0x1f2937 : 0x0b0d10);
    }
  };

  return { update, dispose: () => materials.forEach((m) => m.dispose()) };
}
