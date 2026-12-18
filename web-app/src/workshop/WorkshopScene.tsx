import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { CameraView, WorkshopPartId } from './workshopData';
import { pistonTravel, valveLift } from './engineKinematics';
import { explodeOffset, explodedPosition, isPartVisible } from './sceneControls';

export interface WorkshopSceneProps {
  selectedPart: WorkshopPartId | null;
  taskTargetPart: WorkshopPartId | null;
  redProbe: WorkshopPartId | null;
  blackProbe: WorkshopPartId | null;
  openHood: boolean;
  openDoors: boolean;
  openTrunk: boolean;
  xray: boolean;
  cameraView: CameraView;
  warningOn: boolean;
  /** Drives the four-stroke piston/valve/crankshaft animation. */
  engineRunning: boolean;
  /** Engine parts that have been removed/installed in the bay. */
  removedParts?: Set<WorkshopPartId>;
  /** Separates selectable parts outward from the engine bay center. */
  exploded?: boolean;
  /** Parts temporarily hidden via visibility toggles. */
  hiddenParts?: Set<WorkshopPartId>;
  /** Increment to reset the camera to the active view preset. */
  resetCameraTrigger?: number;
  onSelectPart: (part: WorkshopPartId) => void;
}

interface SceneHandles {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  target: THREE.Vector3;
  spherical: THREE.Spherical;
  partMeshes: Map<WorkshopPartId, THREE.Mesh[]>;
  markers: { red: THREE.Mesh; black: THREE.Mesh };
  hood: THREE.Group;
  leftDoor: THREE.Group;
  rightDoor: THREE.Group;
  trunk: THREE.Group;
  hoodTarget: number;
  leftDoorTarget: number;
  rightDoorTarget: number;
  trunkTarget: number;
  bodyMaterials: THREE.MeshStandardMaterial[];
  warningMaterial: THREE.MeshStandardMaterial | null;
  animationId: number;
  xray: boolean;
  exploded: boolean;
  engineRunning: boolean;
  pistons: THREE.Mesh[];
  valves: THREE.Mesh[];
  crankshaft: THREE.Object3D;
}

const VIEW_PRESETS: Record<
  CameraView,
  { position: [number, number, number]; target: [number, number, number] }
> = {
  exterior: { position: [5.6, 2.8, 6.8], target: [0, 0.8, 0] },
  engine: { position: [3.2, 2.2, 3.6], target: [0.9, 0.9, 0] },
  underbody: { position: [3.6, 0.8, 3.4], target: [0.8, 0.35, 0] },
  interior: { position: [-0.15, 1.28, 0.45], target: [0.75, 1.05, 0.05] },
};

/** Positions of the six electrical test points, used for probe markers. */
const PART_ANCHORS: Partial<Record<WorkshopPartId, [number, number, number]>> = {
  batteryPositive: [0.76, 1.01, 0.62],
  batteryNegative: [0.56, 1.01, 0.62],
  starterSolenoid: [0.85, 0.8, -0.55],
  starterCase: [0.85, 0.55, -0.55],
  alternatorBPlus: [1.15, 0.98, -0.35],
  alternatorCase: [1.15, 0.75, -0.45],
};

function setMeshEmissive(mesh: THREE.Mesh, color: number, intensity: number): void {
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const material of materials) {
    if (material instanceof THREE.MeshStandardMaterial) {
      material.emissive.setHex(color);
      material.emissiveIntensity = intensity;
    }
  }
}

export default function WorkshopScene({
  selectedPart,
  taskTargetPart,
  redProbe,
  blackProbe,
  openHood,
  openDoors,
  openTrunk,
  xray,
  cameraView,
  warningOn,
  engineRunning,
  removedParts,
  exploded = false,
  hiddenParts,
  resetCameraTrigger = 0,
  onSelectPart,
}: WorkshopSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SceneHandles | null>(null);
  const selectRef = useRef(onSelectPart);

  useEffect(() => {
    selectRef.current = onSelectPart;
  }, [onSelectPart]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070d14);
    scene.fog = new THREE.Fog(0x070d14, 14, 32);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 80);
    const target = new THREE.Vector3(0, 0.8, 0);
    camera.position.set(5.6, 2.8, 6.8);
    camera.lookAt(target);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    canvas.setAttribute('aria-label', 'Interactive 3D vehicle workshop');
    container.appendChild(canvas);

    const partMeshes = new Map<WorkshopPartId, THREE.Mesh[]>();
    const bodyMaterials: THREE.MeshStandardMaterial[] = [];
    const anchors = new THREE.Group();
    anchors.name = 'workshop-anchors';
    scene.add(anchors);

    const makeBodyMaterial = (color = 0x1d3b62): THREE.MeshStandardMaterial => {
      const material = new THREE.MeshStandardMaterial({
        color,
        metalness: 0.55,
        roughness: 0.34,
      });
      bodyMaterials.push(material);
      return material;
    };

    const makeMaterial = (
      color: number,
      metalness = 0.2,
      roughness = 0.6,
    ): THREE.MeshStandardMaterial =>
      new THREE.MeshStandardMaterial({ color, metalness, roughness });

    const addPart = (partId: WorkshopPartId, mesh: THREE.Mesh): THREE.Mesh => {
      mesh.userData.partId = partId;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const existing = partMeshes.get(partId);
      if (existing) existing.push(mesh);
      else partMeshes.set(partId, [mesh]);
      return mesh;
    };

    const addPartMesh = (
      parent: THREE.Object3D,
      partId: WorkshopPartId,
      mesh: THREE.Mesh,
    ): THREE.Mesh => {
      addPart(partId, mesh);
      parent.add(mesh);
      return mesh;
    };

    const box = (
      w: number,
      h: number,
      d: number,
      material: THREE.Material,
      partId?: WorkshopPartId,
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (partId) addPart(partId, mesh);
      return mesh;
    };

    const cylinder = (
      radiusTop: number,
      radiusBottom: number,
      height: number,
      material: THREE.Material,
      partId?: WorkshopPartId,
      segments = 24,
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments),
        material,
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (partId) addPart(partId, mesh);
      return mesh;
    };

    // ---------------------------------------------------------------- Workshop
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.MeshStandardMaterial({ color: 0x0d1721, roughness: 0.95 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(24, 24, 0x1e3a5f, 0x122232);
    grid.position.y = 0.002;
    scene.add(grid);

    const wallMaterial = new THREE.MeshStandardMaterial({
      color: 0x0b1520,
      roughness: 0.9,
    });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(22, 7, 0.2), wallMaterial);
    backWall.position.set(0, 3.5, -7);
    backWall.receiveShadow = true;
    scene.add(backWall);
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 7, 14), wallMaterial);
    sideWall.position.set(-8, 3.5, 0);
    sideWall.receiveShadow = true;
    scene.add(sideWall);

    const benchMat = makeMaterial(0x263244, 0.3, 0.7);
    const benchTop = box(3.2, 0.1, 1.2, makeMaterial(0x3b4a5f, 0.5, 0.5));
    benchTop.position.set(-4.8, 0.95, -4.4);
    scene.add(benchTop);
    const benchLegA = box(0.12, 0.9, 0.12, benchMat);
    benchLegA.position.set(-6.2, 0.45, -4.9);
    scene.add(benchLegA);
    const benchLegB = box(0.12, 0.9, 0.12, benchMat);
    benchLegB.position.set(-3.4, 0.45, -4.9);
    scene.add(benchLegB);
    const cabinet = box(1.2, 1.9, 0.65, makeMaterial(0x1f2a3a, 0.4, 0.6));
    cabinet.position.set(-6.8, 0.95, -2.9);
    scene.add(cabinet);

    // ---------------------------------------------------------------- Lighting
    scene.add(new THREE.HemisphereLight(0xa9c8ff, 0x0a1018, 0.9));
    scene.add(new THREE.AmbientLight(0xffffff, 0.18));

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
    keyLight.position.set(5, 9, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -8;
    keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 30;
    scene.add(keyLight);
    scene.add(keyLight.target);

    const fillLight = new THREE.PointLight(0x7dd3fc, 18, 14);
    fillLight.position.set(-2, 3.6, 2.5);
    scene.add(fillLight);

    const warmLight = new THREE.PointLight(0xf59e0b, 8, 8);
    warmLight.position.set(-5, 2.8, -3.5);
    scene.add(warmLight);

    // ---------------------------------------------------------------- Car
    const car = new THREE.Group();
    scene.add(car);

    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.32, 1.88), makeBodyMaterial());
    lowerBody.position.set(0, 0.55, 0);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    car.add(lowerBody);

    const frontNose = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.32, 1.76), makeBodyMaterial(0x18395f));
    frontNose.position.set(2.15, 0.56, 0);
    frontNose.castShadow = true;
    car.add(frontNose);

    const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.3, 1.72), makeBodyMaterial(0x18395f));
    rearDeck.position.set(-1.55, 0.84, 0);
    rearDeck.castShadow = true;
    car.add(rearDeck);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.6, 1.66), makeBodyMaterial(0x1f4573));
    cabin.position.set(-0.35, 1.1, 0);
    cabin.castShadow = true;
    cabin.receiveShadow = true;
    car.add(cabin);

    const glassMaterial = new THREE.MeshStandardMaterial({
      color: 0x0b1a2b,
      metalness: 0.6,
      roughness: 0.15,
      transparent: true,
      opacity: 0.82,
    });
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 1.48), glassMaterial);
    windshield.position.set(0.65, 1.2, 0);
    car.add(windshield);
    const rearWindow = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 1.46), glassMaterial);
    rearWindow.position.set(-1.35, 1.2, 0);
    car.add(rearWindow);
    const leftWindow = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, 0.03), glassMaterial);
    leftWindow.position.set(-0.35, 1.22, 0.845);
    car.add(leftWindow);
    const rightWindow = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, 0.03), glassMaterial);
    rightWindow.position.set(-0.35, 1.22, -0.845);
    car.add(rightWindow);

    for (const z of [0.9, -0.9]) {
      const fenderFront = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.3, 0.12), makeBodyMaterial(0x18395f));
      fenderFront.position.set(1.1, 0.84, z);
      fenderFront.castShadow = true;
      car.add(fenderFront);
      const fenderRear = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.28, 0.12), makeBodyMaterial(0x18395f));
      fenderRear.position.set(-1.45, 0.84, z);
      fenderRear.castShadow = true;
      car.add(fenderRear);
    }

    const bumperMaterial = makeMaterial(0x111827, 0.3, 0.75);
    const frontBumper = box(0.16, 0.2, 1.86, bumperMaterial);
    frontBumper.position.set(2.42, 0.52, 0);
    car.add(frontBumper);
    const rearBumper = box(0.16, 0.2, 1.86, bumperMaterial);
    rearBumper.position.set(-2.28, 0.52, 0);
    car.add(rearBumper);

    // ---------------------------------------------------------------- Wheels
    const tireMaterial = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.95 });
    const rimMaterial = new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      metalness: 0.85,
      roughness: 0.28,
    });
    for (const x of [1.35, -1.35]) {
      for (const z of [0.92, -0.92]) {
        const tire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.36, 0.36, 0.22, 28),
          tireMaterial,
        );
        tire.rotation.x = Math.PI / 2;
        tire.position.set(x, 0.36, z);
        tire.castShadow = true;
        car.add(tire);

        const rim = new THREE.Mesh(
          new THREE.CylinderGeometry(0.2, 0.2, 0.24, 20),
          rimMaterial,
        );
        rim.rotation.x = Math.PI / 2;
        rim.position.set(x, 0.36, z);
        car.add(rim);
      }
    }

    // ---------------------------------------------------------------- Hood
    const hood = new THREE.Group();
    hood.position.set(0.55, 1.04, 0);
    car.add(hood);
    const hoodPanel = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 1.7), makeBodyMaterial());
    hoodPanel.position.set(0.475, 0, 0);
    hoodPanel.castShadow = true;
    addPartMesh(hood, 'hood', hoodPanel);

    // ---------------------------------------------------------------- Doors
    const leftDoor = new THREE.Group();
    leftDoor.position.set(0.25, 0.9, 0.93);
    car.add(leftDoor);
    const leftDoorPanel = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.5, 0.05), makeBodyMaterial());
    leftDoorPanel.position.set(-0.5, 0, 0);
    leftDoorPanel.castShadow = true;
    addPartMesh(leftDoor, 'leftDoor', leftDoorPanel);
    const leftDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.26, 0.03), glassMaterial);
    leftDoorGlass.position.set(-0.5, 0.16, 0.03);
    addPartMesh(leftDoor, 'leftDoor', leftDoorGlass);

    const rightDoor = new THREE.Group();
    rightDoor.position.set(0.25, 0.9, -0.93);
    car.add(rightDoor);
    const rightDoorPanel = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.5, 0.05), makeBodyMaterial());
    rightDoorPanel.position.set(-0.5, 0, 0);
    rightDoorPanel.castShadow = true;
    addPartMesh(rightDoor, 'rightDoor', rightDoorPanel);
    const rightDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.26, 0.03), glassMaterial);
    rightDoorGlass.position.set(-0.5, 0.16, -0.03);
    addPartMesh(rightDoor, 'rightDoor', rightDoorGlass);

    // ---------------------------------------------------------------- Trunk
    const trunk = new THREE.Group();
    trunk.position.set(-1.0, 1.04, 0);
    car.add(trunk);
    const trunkPanel = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 1.7), makeBodyMaterial(0x18395f));
    trunkPanel.position.set(-0.475, 0, 0);
    trunkPanel.castShadow = true;
    addPartMesh(trunk, 'trunk', trunkPanel);

    // ---------------------------------------------------------------- Engine bay
    const engineBlock = box(0.75, 0.32, 0.85, makeMaterial(0x374151, 0.55, 0.55), 'engineBlock');
    engineBlock.position.set(0.95, 0.74, 0);
    car.add(engineBlock);

    const valveCover = box(0.7, 0.08, 0.8, makeMaterial(0x64748b, 0.75, 0.35), 'valveCover');
    valveCover.position.set(0.95, 0.94, 0);
    car.add(valveCover);

    const sparkMaterial = makeMaterial(0xe5e7eb, 0.2, 0.4);
    for (const z of [-0.3, -0.1, 0.1, 0.3]) {
      const plug = cylinder(0.035, 0.035, 0.08, sparkMaterial, 'sparkPlug', 12);
      plug.position.set(0.95, 0.98, z);
      car.add(plug);
    }

    // ------------------------------------------- Animated engine internals
    const pistonZs = [-0.3, -0.1, 0.1, 0.3];
    const pistonMeshes: THREE.Mesh[] = [];
    const pistonMaterial = makeMaterial(0xd1d5db, 0.82, 0.24);
    for (const z of pistonZs) {
      const piston = cylinder(0.085, 0.085, 0.07, pistonMaterial.clone(), 'pistons', 18);
      piston.position.set(0.95, 0.9, z);
      car.add(piston);
      pistonMeshes.push(piston);
    }

    const valveMeshes: THREE.Mesh[] = [];
    const valveMaterial = makeMaterial(0x94a3b8, 0.85, 0.28);
    for (const z of pistonZs) {
      for (const dz of [-0.055, 0.055]) {
        const valve = cylinder(0.014, 0.014, 0.085, valveMaterial.clone(), 'valves', 10);
        valve.position.set(0.95, 0.945, z + dz);
        car.add(valve);
        valveMeshes.push(valve);
      }
    }

    const crankGroup = new THREE.Group();
    crankGroup.position.set(1.33, 0.6, 0);
    const crankPulley = cylinder(
      0.085,
      0.085,
      0.035,
      makeMaterial(0x475569, 0.85, 0.25),
      'crankshaft',
      20,
    );
    crankPulley.rotation.z = Math.PI / 2;
    crankGroup.add(crankPulley);
    for (const z of pistonZs) {
      const throwArm = box(0.025, 0.11, 0.045, makeMaterial(0x64748b, 0.8, 0.3), 'crankshaft');
      throwArm.position.set(0.012, 0.045, z * 0.55);
      crankGroup.add(throwArm);
    }
    car.add(crankGroup);

    const fillerCap = cylinder(0.07, 0.07, 0.045, makeMaterial(0xfacc15, 0.4, 0.4), 'oilFillerCap', 16);
    fillerCap.position.set(0.78, 1.0, 0.28);
    car.add(fillerCap);

    const dipstickTube = cylinder(
      0.012,
      0.012,
      0.42,
      makeMaterial(0xfacc15, 0.3, 0.5),
      'dipstick',
      10,
    );
    dipstickTube.position.set(0.55, 0.9, -0.3);
    car.add(dipstickTube);
    const dipstickHandle = new THREE.Mesh(
      new THREE.TorusGeometry(0.045, 0.012, 8, 16),
      makeMaterial(0xfacc15, 0.3, 0.5),
    );
    dipstickHandle.rotation.x = Math.PI / 2;
    dipstickHandle.position.set(0.55, 1.12, -0.3);
    addPartMesh(car, 'dipstick', dipstickHandle);

    const oilFilter = cylinder(
      0.12,
      0.12,
      0.22,
      makeMaterial(0x1d4ed8, 0.45, 0.45),
      'oilFilter',
      24,
    );
    oilFilter.rotation.z = Math.PI / 2;
    oilFilter.position.set(1.28, 0.68, 0.3);
    car.add(oilFilter);

    const oilPan = box(0.6, 0.16, 0.7, makeMaterial(0x1f2937, 0.5, 0.6), 'oilPan');
    oilPan.position.set(0.95, 0.52, 0);
    car.add(oilPan);

    const drainPlug = cylinder(0.045, 0.045, 0.04, makeMaterial(0xb45309, 0.6, 0.45), 'oilDrainPlug', 12);
    drainPlug.position.set(0.95, 0.41, 0.1);
    car.add(drainPlug);

    const battery = box(0.38, 0.22, 0.24, makeMaterial(0x111827, 0.35, 0.65), 'battery');
    battery.position.set(0.66, 0.82, 0.62);
    car.add(battery);
    const batteryPost = cylinder(0.035, 0.035, 0.06, makeMaterial(0xef4444, 0.4, 0.4), 'batteryPositive', 14);
    batteryPost.position.set(0.76, 0.96, 0.62);
    car.add(batteryPost);
    const batteryNegative = cylinder(
      0.035,
      0.035,
      0.06,
      makeMaterial(0x0f172a, 0.4, 0.4),
      'batteryNegative',
      14,
    );
    batteryNegative.position.set(0.56, 0.96, 0.62);
    car.add(batteryNegative);

    const starterCase = cylinder(
      0.13,
      0.13,
      0.32,
      makeMaterial(0x374151, 0.6, 0.45),
      'starterCase',
      20,
    );
    starterCase.rotation.z = Math.PI / 2;
    starterCase.position.set(0.9, 0.55, -0.55);
    car.add(starterCase);
    const starterNose = cylinder(
      0.085,
      0.085,
      0.14,
      makeMaterial(0x4b5563, 0.6, 0.45),
      'starter',
      16,
    );
    starterNose.rotation.z = Math.PI / 2;
    starterNose.position.set(0.7, 0.55, -0.55);
    car.add(starterNose);
    const solenoid = box(0.14, 0.11, 0.14, makeMaterial(0x1f2937, 0.5, 0.5), 'starterSolenoid');
    solenoid.position.set(0.9, 0.73, -0.55);
    car.add(solenoid);
    const solenoidStud = cylinder(
      0.025,
      0.025,
      0.06,
      makeMaterial(0xf59e0b, 0.5, 0.4),
      'starterSolenoid',
      10,
    );
    solenoidStud.position.set(0.9, 0.82, -0.55);
    car.add(solenoidStud);

    const alternatorCase = cylinder(
      0.16,
      0.16,
      0.3,
      makeMaterial(0x9ca3af, 0.85, 0.3),
      'alternatorCase',
      24,
    );
    alternatorCase.rotation.z = Math.PI / 2;
    alternatorCase.position.set(1.15, 0.75, -0.45);
    car.add(alternatorCase);
    const alternatorPulley = cylinder(
      0.09,
      0.09,
      0.07,
      makeMaterial(0x374151, 0.7, 0.35),
      'alternator',
      18,
    );
    alternatorPulley.rotation.z = Math.PI / 2;
    alternatorPulley.position.set(1.34, 0.75, -0.45);
    car.add(alternatorPulley);
    const alternatorStud = cylinder(
      0.028,
      0.028,
      0.08,
      makeMaterial(0xf59e0b, 0.6, 0.35),
      'alternatorBPlus',
      12,
    );
    alternatorStud.position.set(1.15, 0.96, -0.35);
    car.add(alternatorStud);

    const radiator = box(0.12, 0.55, 1.5, makeMaterial(0x111827, 0.35, 0.7), 'radiator');
    radiator.position.set(1.78, 0.72, 0);
    car.add(radiator);
    for (let i = 0; i < 7; i += 1) {
      const fin = box(0.02, 0.5, 0.04, makeMaterial(0x374151, 0.4, 0.7), 'radiator');
      fin.position.set(1.72, 0.72, -0.6 + i * 0.2);
      car.add(fin);
    }

    const airBox = box(0.45, 0.18, 0.4, makeMaterial(0x1f2937, 0.3, 0.7), 'airFilterBox');
    airBox.position.set(1.05, 0.88, 0.5);
    car.add(airBox);
    const airLid = box(0.47, 0.04, 0.42, makeMaterial(0x374151, 0.3, 0.7), 'airFilterBox');
    airLid.position.set(1.05, 0.98, 0.5);
    car.add(airLid);

    const masterCylinder = cylinder(
      0.08,
      0.08,
      0.3,
      makeMaterial(0x94a3b8, 0.6, 0.4),
      'brakeMasterCylinder',
      18,
    );
    masterCylinder.rotation.z = Math.PI / 2;
    masterCylinder.position.set(-0.2, 0.95, 0.45);
    car.add(masterCylinder);
    const brakeReservoir = box(0.18, 0.15, 0.16, makeMaterial(0xd1d5db, 0.2, 0.5), 'brakeMasterCylinder');
    brakeReservoir.position.set(-0.2, 1.1, 0.45);
    car.add(brakeReservoir);

    const caliper = box(0.12, 0.18, 0.12, makeMaterial(0xdc2626, 0.4, 0.5), 'brakeCaliper');
    caliper.position.set(1.35, 0.36, 0.98);
    car.add(caliper);

    const strut = cylinder(
      0.075,
      0.075,
      0.5,
      makeMaterial(0xf59e0b, 0.5, 0.45),
      'suspensionStrut',
      16,
    );
    strut.position.set(-1.35, 0.6, 0.9);
    car.add(strut);

    const transmission = box(0.5, 0.32, 0.5, makeMaterial(0x1f2937, 0.5, 0.55), 'transmission');
    transmission.position.set(-0.5, 0.55, 0);
    car.add(transmission);

    // ---------------------------------------------------------------- Interior
    const dashboard = box(0.25, 0.2, 1.4, makeMaterial(0x111827, 0.3, 0.6), 'dashboard');
    dashboard.position.set(0.45, 1.05, 0);
    car.add(dashboard);

    const steeringColumn = cylinder(0.035, 0.035, 0.32, makeMaterial(0x1f2937, 0.5, 0.5), undefined, 12);
    steeringColumn.rotation.z = Math.PI / 2;
    steeringColumn.position.set(0.2, 1.12, 0.4);
    car.add(steeringColumn);
    const steeringWheel = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.025, 10, 24),
      makeMaterial(0x111827, 0.4, 0.5),
    );
    steeringWheel.rotation.y = Math.PI / 2;
    steeringWheel.position.set(0.02, 1.15, 0.4);
    addPartMesh(car, 'steeringWheel', steeringWheel);

    const ignition = cylinder(0.04, 0.04, 0.04, makeMaterial(0xd1d5db, 0.6, 0.4), 'ignitionSwitch', 12);
    ignition.rotation.x = Math.PI / 2;
    ignition.position.set(0.33, 1.02, 0.56);
    car.add(ignition);
    const ignitionKey = box(0.03, 0.03, 0.08, makeMaterial(0xfacc15, 0.5, 0.4), 'ignitionSwitch');
    ignitionKey.position.set(0.33, 1.02, 0.62);
    car.add(ignitionKey);

    for (const z of [0.38, -0.38]) {
      const seat = box(0.5, 0.18, 0.42, makeMaterial(0x1f2937, 0.2, 0.8));
      seat.position.set(-0.35, 0.88, z);
      car.add(seat);
      const seatBack = box(0.18, 0.5, 0.42, makeMaterial(0x1f2937, 0.2, 0.8));
      seatBack.position.set(-0.62, 1.1, z);
      seatBack.rotation.z = -0.12;
      car.add(seatBack);
    }

    const warningMaterial = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      emissive: 0xef4444,
      emissiveIntensity: 0.05,
    });
    const warningLight = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 12), warningMaterial);
    warningLight.position.set(0.53, 1.12, 0.25);
    car.add(warningLight);

    // ---------------------------------------------------------------- Underbody
    const jackPoint = box(0.18, 0.06, 0.25, makeMaterial(0xfacc15, 0.4, 0.5), 'jackPoint');
    jackPoint.position.set(0.55, 0.28, 0.9);
    car.add(jackPoint);

    const drainArea = box(0.65, 0.02, 0.55, makeMaterial(0x0f172a, 0.2, 0.8), 'drainArea');
    drainArea.position.set(0.95, 0.03, 0);
    car.add(drainArea);

    // Capture every local position once, after the whole car is assembled.
    // Exploded view must always be able to restore these exact values.
    for (const meshes of partMeshes.values()) {
      for (const mesh of meshes) {
        mesh.userData.basePosition = mesh.position.clone();
      }
    }

    // ---------------------------------------------------------------- Markers
    const markerGeometry = new THREE.SphereGeometry(0.055, 12, 12);
    const redMarker = new THREE.Mesh(
      markerGeometry,
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 1.4,
      }),
    );
    redMarker.visible = false;
    redMarker.name = 'red-probe-marker';
    redMarker.raycast = () => undefined;
    anchors.add(redMarker);

    const blackMarker = new THREE.Mesh(
      markerGeometry,
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0xe2e8f0,
        emissiveIntensity: 0.7,
      }),
    );
    blackMarker.visible = false;
    blackMarker.name = 'black-probe-marker';
    blackMarker.raycast = () => undefined;
    anchors.add(blackMarker);

    // ---------------------------------------------------------------- Controls
    const spherical = new THREE.Spherical();
    spherical.setFromVector3(camera.position.clone().sub(target));

    const updateCamera = (): void => {
      const offset = new THREE.Vector3().setFromSpherical(spherical);
      camera.position.copy(target).add(offset);
      camera.lookAt(target);
    };

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let moved = 0;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const pick = (event: PointerEvent): void => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);

      const targets: THREE.Object3D[] = sceneRef.current?.xray
        ? Array.from(partMeshes.values()).flat()
        : scene.children.filter((child) => child !== redMarker && child !== blackMarker);

      const hits = raycaster.intersectObjects(targets, true);
      const first = hits.find((hit) => hit.object.visible);
      const partId = first?.object.userData.partId;
      if (typeof partId === 'string') {
        selectRef.current(partId as WorkshopPartId);
      }
    };

    const onPointerDown = (event: PointerEvent): void => {
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
      moved = 0;
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is optional; ignore unsupported environments.
      }
    };

    const onPointerMove = (event: PointerEvent): void => {
      if (!dragging) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      spherical.theta -= dx * 0.006;
      spherical.phi = THREE.MathUtils.clamp(
        spherical.phi - dy * 0.006,
        0.12,
        Math.PI - 0.12,
      );
      updateCamera();
    };

    const onPointerUp = (event: PointerEvent): void => {
      if (!dragging) return;
      dragging = false;
      try {
        if (typeof canvas.hasPointerCapture === 'function' && canvas.hasPointerCapture(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore pointer-capture failures.
      }
      if (moved < 6) pick(event);
    };

    const onPointerCancel = (): void => {
      dragging = false;
    };

    const onWheel = (event: WheelEvent): void => {
      event.preventDefault();
      spherical.radius = THREE.MathUtils.clamp(
        spherical.radius * (1 + Math.sign(event.deltaY) * 0.08),
        2.4,
        14,
      );
      updateCamera();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    const onResize = (): void => {
      const nextWidth = container.clientWidth || 800;
      const nextHeight = container.clientHeight || 600;
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(nextWidth, nextHeight, false);
    };

    window.addEventListener('resize', onResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    resizeObserver?.observe(container);

    const handles: SceneHandles = {
      renderer,
      scene,
      camera,
      target,
      spherical,
      partMeshes,
      markers: { red: redMarker, black: blackMarker },
      hood,
      leftDoor,
      rightDoor,
      trunk,
      hoodTarget: 0,
      leftDoorTarget: 0,
      rightDoorTarget: 0,
      trunkTarget: 0,
      bodyMaterials,
      warningMaterial,
      animationId: 0,
      xray: false,
      exploded: false,
      engineRunning: false,
      pistons: pistonMeshes,
      valves: valveMeshes,
      crankshaft: crankGroup,
    };
    sceneRef.current = handles;

    let crankAngle = 0;
    const animate = (): void => {
      handles.animationId = requestAnimationFrame(animate);

      hood.rotation.z = THREE.MathUtils.lerp(hood.rotation.z, handles.hoodTarget, 0.14);
      leftDoor.rotation.y = THREE.MathUtils.lerp(
        leftDoor.rotation.y,
        handles.leftDoorTarget,
        0.14,
      );
      rightDoor.rotation.y = THREE.MathUtils.lerp(
        rightDoor.rotation.y,
        handles.rightDoorTarget,
        0.14,
      );
      trunk.rotation.z = THREE.MathUtils.lerp(
        trunk.rotation.z,
        handles.trunkTarget,
        0.14,
      );

      if (handles.engineRunning) {
        crankAngle += 0.09;
        const crankDeg = (crankAngle * 180) / Math.PI;
        const pistonLift = handles.exploded ? explodeOffset('pistons').y : 0;
        const valveLiftOffset = handles.exploded ? explodeOffset('valves').y : 0;
        handles.pistons.forEach((piston, index) => {
          piston.position.y = 0.9 - pistonTravel(crankDeg, index) * 0.05 + pistonLift;
        });
        handles.valves.forEach((valve, index) => {
          const cylinderIndex = Math.floor(index / 2);
          const kind = index % 2 === 0 ? 'intake' : 'exhaust';
          valve.position.y =
            0.945 - valveLift(crankDeg, cylinderIndex, kind) * 0.02 + valveLiftOffset;
        });
        handles.crankshaft.rotation.x = crankAngle;
      }

      const pulse = 1 + Math.sin(performance.now() * 0.005) * 0.16;
      if (redMarker.visible) redMarker.scale.setScalar(pulse);
      if (blackMarker.visible) blackMarker.scale.setScalar(2 - pulse);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(handles.animationId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('wheel', onWheel);

      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const materials = (mesh as unknown as { material?: THREE.Material | THREE.Material[] }).material;
        if (Array.isArray(materials)) materials.forEach((material) => material.dispose());
        else materials?.dispose();
      });

      renderer.dispose();
      renderer.forceContextLoss?.();
      if (canvas.parentNode === container) container.removeChild(canvas);
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;

    for (const meshes of handles.partMeshes.values()) {
      for (const mesh of meshes) setMeshEmissive(mesh, 0x000000, 0);
    }

    if (selectedPart) {
      for (const mesh of handles.partMeshes.get(selectedPart) ?? []) {
        setMeshEmissive(mesh, 0x00b4d8, 0.55);
      }
    }

    if (taskTargetPart && taskTargetPart !== selectedPart) {
      for (const mesh of handles.partMeshes.get(taskTargetPart) ?? []) {
        setMeshEmissive(mesh, 0xf59e0b, 0.5);
      }
    }

    if (redProbe) {
      for (const mesh of handles.partMeshes.get(redProbe) ?? []) {
        setMeshEmissive(mesh, 0xef4444, 0.45);
      }
    }

    if (blackProbe) {
      for (const mesh of handles.partMeshes.get(blackProbe) ?? []) {
        setMeshEmissive(mesh, 0x94a3b8, 0.35);
      }
    }
  }, [selectedPart, taskTargetPart, redProbe, blackProbe]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;

    const applyMarker = (marker: THREE.Mesh, part: WorkshopPartId | null): void => {
      const anchor = part ? PART_ANCHORS[part] : undefined;
      if (!part || !anchor) {
        marker.visible = false;
        return;
      }
      const offset = exploded ? explodeOffset(part) : { x: 0, y: 0, z: 0 };
      marker.position.set(anchor[0] + offset.x, anchor[1] + offset.y, anchor[2] + offset.z);
      marker.visible = true;
    };

    applyMarker(handles.markers.red, redProbe);
    applyMarker(handles.markers.black, blackProbe);
  }, [redProbe, blackProbe, exploded]);

  useEffect(() => {
    if (sceneRef.current) sceneRef.current.hoodTarget = openHood ? 0.72 : 0;
  }, [openHood]);

  useEffect(() => {
    if (!sceneRef.current) return;
    sceneRef.current.leftDoorTarget = openDoors ? 0.75 : 0;
    sceneRef.current.rightDoorTarget = openDoors ? -0.75 : 0;
  }, [openDoors]);

  useEffect(() => {
    if (sceneRef.current) sceneRef.current.trunkTarget = openTrunk ? -0.65 : 0;
  }, [openTrunk]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    handles.xray = xray;
    for (const material of handles.bodyMaterials) {
      material.transparent = xray;
      material.opacity = xray ? 0.2 : 1;
      material.depthWrite = !xray;
      material.needsUpdate = true;
    }
  }, [xray]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    handles.exploded = exploded;
    for (const [partId, meshes] of handles.partMeshes.entries()) {
      for (const mesh of meshes) {
        const base = mesh.userData.basePosition as THREE.Vector3 | undefined;
        if (!base) continue;
        const next = explodedPosition(
          { x: base.x, y: base.y, z: base.z },
          partId,
          exploded,
        );
        mesh.position.set(next.x, next.y, next.z);
      }
    }
  }, [exploded]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    for (const [partId, meshes] of handles.partMeshes.entries()) {
      const visible = isPartVisible(partId, removedParts, hiddenParts);
      for (const mesh of meshes) {
        mesh.visible = visible;
      }
    }
  }, [removedParts, hiddenParts]);

  useEffect(() => {
    if (!resetCameraTrigger) return;
    const handles = sceneRef.current;
    if (!handles) return;
    const preset = VIEW_PRESETS[cameraView];
    handles.target.set(...preset.target);
    handles.camera.position.set(...preset.position);
    handles.spherical.setFromVector3(handles.camera.position.clone().sub(handles.target));
    handles.camera.lookAt(handles.target);
  }, [resetCameraTrigger, cameraView]);

  useEffect(() => {
    if (sceneRef.current) sceneRef.current.engineRunning = engineRunning;
  }, [engineRunning]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    const preset = VIEW_PRESETS[cameraView];
    handles.target.set(preset.target[0], preset.target[1], preset.target[2]);
    handles.camera.position.set(preset.position[0], preset.position[1], preset.position[2]);
    handles.camera.lookAt(handles.target);
    handles.spherical.setFromVector3(handles.camera.position.clone().sub(handles.target));
  }, [cameraView]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles?.warningMaterial) return;
    handles.warningMaterial.emissiveIntensity = warningOn ? 1.6 : 0.05;
  }, [warningOn]);

  return <div ref={containerRef} className="h-full w-full" data-testid="workshop-canvas" />;
}
