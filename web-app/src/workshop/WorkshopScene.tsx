import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { KeyState } from '../lab/engine/circuit';
import type { CameraView, WorkshopPartId, WorkshopSystemId } from './workshopData';
import { CAMERA_VIEW_PRESETS } from './workshopData';
import { pistonTravel, valveLift } from './engineKinematics';
import { explodeOffset, explodedPosition, isPartVisible } from './sceneControls';
import type { VitzFaultId } from './vitz/vitzData';
import {
  computeElectricalSnapshot,
  type ElectricalSnapshot,
} from './vitz/electricalSystem';
import {
  GaugeClusterTexture,
  createFloorTexture,
  createFlakeBumpTexture,
  createStudioEnvironment,
  createValveCoverTexture,
  isSoftwareWebGL,
  type EnvironmentBundle,
} from './scene/textures';
import { WorkshopAudio } from './scene/audio';
import { buildElectricalHarness, type HarnessHandles } from './scene/electricalHarness';
import { buildEngineAssembly, type EngineAssemblyHandles } from './scene/engineAssembly';
import { buildVitzExteriorDetails } from './scene/vitzDetails';
import { boundingBoxForObjects, cameraFocusGoal, isObjectVisibleInHierarchy } from './scene/partFocus';
import { createComponentLabels, type ComponentLabelHandles, type LabelMode } from './scene/componentLabels';

export type SceneViewMode = 'normal' | 'ghost' | 'cutaway' | 'wire';

export interface WorkshopSceneProps {
  selectedPart: WorkshopPartId | null;
  taskTargetPart: WorkshopPartId | null;
  redProbe: WorkshopPartId | null;
  blackProbe: WorkshopPartId | null;
  openHood: boolean;
  openDoors: boolean;
  openTrunk: boolean;
  xray: boolean;
  /** Normal / Ghost body / Engine cutaway / Wire-flow emphasis. Overrides xray. */
  sceneMode?: SceneViewMode;
  cameraView: CameraView;
  warningOn: boolean;
  /** Ignition key state from the workshop simulation. */
  keyState?: KeyState;
  /** Active simulated fault scenario. */
  vitzFault?: VitzFaultId;
  throttlePct?: number;
  coolantC?: number;
  fanSpeedPct?: number;
  /** True while the oil-change practical is draining oil. */
  oilDraining?: boolean;
  /** Mute the procedural engine/relay audio. */
  audioEnabled?: boolean;
  /** Drives the four-stroke piston/valve/crankshaft animation. */
  engineRunning: boolean;
  /** Low-beam headlights, modelled with emissive lenses and a soft ground glow. */
  headlightsOn?: boolean;
  /** Hazard lamps blink the amber indicator lenses. */
  hazardOn?: boolean;
  /** Engine parts that have been removed/installed in the bay. */
  removedParts?: Set<WorkshopPartId>;
  /** Separates selectable parts outward from the engine bay center. */
  exploded?: boolean;
  /** Parts temporarily hidden via visibility toggles. */
  hiddenParts?: Set<WorkshopPartId>;
  /** Increment to reset the camera to the active view preset. */
  resetCameraTrigger?: number;
  /** Increment to focus the camera on the selected component. */
  focusCameraTrigger?: number;
  /** Floating component-label visibility. */
  labelMode?: LabelMode;
  /** Restrict labels to one automotive system, or show all. */
  labelSystem?: WorkshopSystemId | 'all';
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
  bodyMaterials: THREE.MeshPhysicalMaterial[];
  glassMaterials: THREE.MeshPhysicalMaterial[];
  cutawayMaterials: THREE.MeshStandardMaterial[];
  warningMaterial: THREE.MeshStandardMaterial | null;
  animationId: number;
  xray: boolean;
  sceneMode: SceneViewMode;
  exploded: boolean;
  engineRunning: boolean;
  keyState: KeyState;
  vitzFault: VitzFaultId;
  throttlePct: number;
  coolantC: number;
  fanSpeedPct: number;
  oilDraining: boolean;
  audioEnabled: boolean;
  electrical: ElectricalSnapshot;
  electricalKey: string;
  gauge: GaugeClusterTexture | null;
  gaugeTimer: number;
  engineAssembly: EngineAssemblyHandles;
  harness: HarnessHandles;
  audio: WorkshopAudio;
  steering: THREE.Group | null;
  wheelMeshes: THREE.Group[];
  brakeDiscs: THREE.Mesh[];
  caliperMeshes: THREE.Mesh[];
  environment: EnvironmentBundle;
  softwareRenderer: boolean;
  pistons: THREE.Mesh[];
  valves: THREE.Mesh[];
  crankshaft: THREE.Object3D;
  fan: THREE.Group;
  wheels: THREE.Group[];
  headlightMaterials: THREE.MeshStandardMaterial[];
  indicatorMaterials: THREE.MeshStandardMaterial[];
  headlightGlow: THREE.PointLight;
  headlightsOn: boolean;
  hazardOn: boolean;
  selectionBox: THREE.Box3Helper;
  labels: ComponentLabelHandles;
  labelMode: LabelMode;
  labelSystem: WorkshopSystemId | 'all';
  selectedPartId: WorkshopPartId | null;
}

/** Positions of the six electrical test points, used for probe markers. */
const PART_ANCHORS: Partial<Record<WorkshopPartId, [number, number, number]>> = {
  batteryPositive: [0.86, 0.96, 0.56],
  batteryNegative: [0.7, 0.96, 0.56],
  starterSolenoid: [1.04, 0.74, 0.4],
  starterCase: [1.05, 0.51, 0.49],
  alternatorBPlus: [1.57, 0.85, 0.38],
  alternatorCase: [1.57, 0.68, 0.44],
};

const CAMERA_MIN_RADIUS = 0.28;
const CAMERA_MAX_RADIUS = 12;
const CAMERA_MIN_POLAR = 0.12;
const CAMERA_MAX_POLAR = Math.PI - 0.12;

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
  sceneMode,
  cameraView,
  warningOn,
  keyState = 'off',
  vitzFault = 'healthy',
  throttlePct = 0,
  coolantC = 28,
  fanSpeedPct = 0,
  oilDraining = false,
  audioEnabled = true,
  engineRunning,
  headlightsOn = false,
  hazardOn = false,
  removedParts,
  exploded = false,
  hiddenParts,
  resetCameraTrigger = 0,
  focusCameraTrigger = 0,
  labelMode = 'all',
  labelSystem = 'all',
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
    let disposed = false;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070d14);
    scene.fog = new THREE.Fog(0x070d14, 16, 34);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.03, 80);
    const target = new THREE.Vector3(0, 0.82, 0);
    camera.position.set(5.6, 2.3, 5.2);
    camera.lookAt(target);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    const softwareRenderer = isSoftwareWebGL(renderer.getContext());
    renderer.setPixelRatio(
      softwareRenderer ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = !softwareRenderer;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    canvas.setAttribute('aria-label', 'Interactive 3D compact hatchback workshop');
    container.appendChild(canvas);

    const partMeshes = new Map<WorkshopPartId, THREE.Mesh[]>();
    const bodyMaterials: THREE.MeshPhysicalMaterial[] = [];
    const glassMaterials: THREE.MeshPhysicalMaterial[] = [];
    const cutawayMaterials: THREE.MeshStandardMaterial[] = [];
    const anchors = new THREE.Group();
    anchors.name = 'workshop-anchors';
    scene.add(anchors);

    const environment = createStudioEnvironment(renderer);
    if (environment.envMap) {
      scene.environment = environment.envMap;
      scene.environmentIntensity = 0.85;
    }
    const flakeBump = createFlakeBumpTexture();

    const makeBodyMaterial = (color = 0x17466f): THREE.MeshPhysicalMaterial => {
      const material = new THREE.MeshPhysicalMaterial({
        color,
        metalness: 0.58,
        roughness: 0.32,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        ior: 1.5,
        envMapIntensity: 1.15,
        bumpMap: flakeBump ?? null,
        bumpScale: 0.008,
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

    const roundedBox = (
      w: number,
      h: number,
      d: number,
      radius: number,
      material: THREE.Material,
      partId?: WorkshopPartId,
      segments = 4,
    ): THREE.Mesh => {
      const safeRadius = Math.min(radius, Math.min(w, h, d) * 0.46);
      const mesh = new THREE.Mesh(
        new RoundedBoxGeometry(w, h, d, segments, safeRadius),
        material,
      );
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

    const extrudeShape = (
      shape: THREE.Shape,
      depth: number,
      material: THREE.Material,
      bevelSize = 0.02,
      curveSegments = 18,
    ): THREE.Mesh => {
      const geometry = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: bevelSize > 0,
        bevelThickness: bevelSize,
        bevelSize,
        bevelSegments: 3,
        curveSegments,
      });
      geometry.translate(0, 0, -depth / 2);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    const beamBetween = (
      start: [number, number, number],
      end: [number, number, number],
      radius: number,
      material: THREE.Material,
      partId?: WorkshopPartId,
      radialSegments = 10,
    ): THREE.Mesh => {
      const startV = new THREE.Vector3(...start);
      const endV = new THREE.Vector3(...end);
      const length = startV.distanceTo(endV);
      const mesh = cylinder(radius, radius, length, material, partId, radialSegments);
      mesh.position.copy(startV).add(endV).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        endV.clone().sub(startV).normalize(),
      );
      return mesh;
    };

    const tubeThrough = (
      points: Array<[number, number, number]>,
      radius: number,
      material: THREE.Material,
      partId?: WorkshopPartId,
      tubularSegments = 28,
    ): THREE.Mesh => {
      const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
      const mesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, tubularSegments, radius, 8, false),
        material,
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (partId) addPart(partId, mesh);
      return mesh;
    };

    const glassMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x0b2033,
      metalness: 0.08,
      roughness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      ior: 1.52,
      envMapIntensity: 1.4,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    glassMaterials.push(glassMaterial);

    // ---------------------------------------------------------------- Workshop
    const floorTexture = createFloorTexture();
    if (floorTexture) floorTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: floorTexture,
        roughness: 0.52,
        metalness: 0.18,
        envMapIntensity: 0.7,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(24, 24, 0x1e3a5f, 0x122232);
    grid.position.y = 0.002;
    grid.material.transparent = true;
    grid.material.opacity = 0.28;
    grid.material.depthWrite = false;
    scene.add(grid);

    // Soft radial contact shadow beneath the four tires.
    const contactCanvas = document.createElement('canvas');
    contactCanvas.width = 256;
    contactCanvas.height = 256;
    const contactCtx = contactCanvas.getContext('2d');
    let contactTexture: THREE.CanvasTexture | null = null;
    if (contactCtx) {
      const grad = contactCtx.createRadialGradient(128, 128, 22, 128, 128, 126);
      grad.addColorStop(0, 'rgba(0,0,0,0.72)');
      grad.addColorStop(0.55, 'rgba(0,0,0,0.4)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      contactCtx.fillStyle = grad;
      contactCtx.fillRect(0, 0, 256, 256);
      contactTexture = new THREE.CanvasTexture(contactCanvas);
    }
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 2.9),
      new THREE.MeshBasicMaterial({
        map: contactTexture,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(-0.05, 0.006, 0);
    contactShadow.renderOrder = 1;
    scene.add(contactShadow);

    const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x0b1520, roughness: 0.9 });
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
    // 3-point warm/cool workshop rig + studio softboxes for clearcoat.
    scene.add(new THREE.HemisphereLight(0xbcd6ff, 0x0b1016, 1.05));
    scene.add(new THREE.AmbientLight(0xffffff, 0.12));

    const keyLight = new THREE.DirectionalLight(0xfff1df, 3.1);
    keyLight.position.set(5, 8, 6);
    keyLight.castShadow = !softwareRenderer;
    keyLight.shadow.mapSize.set(softwareRenderer ? 512 : 2048, softwareRenderer ? 512 : 2048);
    keyLight.shadow.camera.left = -3.8;
    keyLight.shadow.camera.right = 3.8;
    keyLight.shadow.camera.top = 3.8;
    keyLight.shadow.camera.bottom = -3.8;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 24;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);
    scene.add(keyLight.target);

    const rimLight = new THREE.DirectionalLight(0x8fb6ff, 1.9);
    rimLight.position.set(-4.5, 4, -6);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0x7dd3fc, 10, 14);
    fillLight.position.set(-2, 3.6, 2.5);
    scene.add(fillLight);

    const warmLight = new THREE.PointLight(0xf59e0b, 8, 8);
    warmLight.position.set(-5, 2.8, -3.5);
    scene.add(warmLight);

    const engineBayLight = new THREE.PointLight(0xffe4bd, 12, 5.5, 2);
    engineBayLight.position.set(1.25, 2.0, 0.18);
    scene.add(engineBayLight);

    // RectAreaLight needs a large lookup-texture library. Load it only for
    // hardware WebGL after the scene is interactive; software renderers keep
    // the directional/point rig so they do not download or parse that chunk.
    if (!softwareRenderer) {
      void import('three/examples/jsm/lights/RectAreaLightUniformsLib.js')
        .then(({ RectAreaLightUniformsLib }) => {
          if (disposed) return;
          try {
            RectAreaLightUniformsLib.init();
            const softboxA = new THREE.RectAreaLight(0xfff7ed, 6.5, 4.2, 2.0);
            softboxA.position.set(0.4, 4.3, 1.6);
            softboxA.lookAt(0, 0.7, 0);
            scene.add(softboxA);
            const softboxB = new THREE.RectAreaLight(0xdbeafe, 4.2, 3.2, 1.6);
            softboxB.position.set(-2.6, 3.9, -2.0);
            softboxB.lookAt(0.2, 0.8, 0);
            scene.add(softboxB);
          } catch {
            // RectAreaLight is optional; directional/point lights still light the bay.
          }
        })
        .catch(() => {
          // Optional studio softboxes are skipped if the lazy chunk cannot load.
        });
    }

    const car = new THREE.Group();
    car.name = 'vitz-xp130-inspired-hatchback';
    scene.add(car);

    const trimMaterial = makeMaterial(0x0b1118, 0.15, 0.82);
    const rubberMaterial = new THREE.MeshStandardMaterial({ color: 0x11161d, roughness: 0.95 });
    const silverMaterial = makeMaterial(0xb8c2cc, 0.85, 0.28);
    const darkMetalMaterial = makeMaterial(0x374151, 0.55, 0.55);

    buildVitzExteriorDetails({
      car,
      materials: {
        body: makeBodyMaterial(0x184a74),
        trim: trimMaterial,
        chrome: silverMaterial,
        amber: new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.08,
          roughness: 0.35,
        }),
        red: new THREE.MeshStandardMaterial({
          color: 0x7f1d1d,
          emissive: 0xef4444,
          emissiveIntensity: 0.08,
          roughness: 0.35,
        }),
      },
    });

    // Smooth lower side panels with open wheel arches. The extrude gives the
    // body a rounded shoulder instead of a stack of rectangular boxes.
    const sidePanelShape = new THREE.Shape();
    sidePanelShape.moveTo(-2.02, 0.3);
    sidePanelShape.lineTo(-2.05, 0.5);
    sidePanelShape.quadraticCurveTo(-2.03, 0.72, -1.92, 0.84);
    sidePanelShape.quadraticCurveTo(-1.5, 0.94, -0.6, 0.94);
    sidePanelShape.lineTo(0.92, 0.95);
    sidePanelShape.quadraticCurveTo(1.45, 0.94, 1.95, 0.8);
    sidePanelShape.quadraticCurveTo(2.06, 0.68, 2.04, 0.48);
    sidePanelShape.quadraticCurveTo(2.02, 0.34, 1.96, 0.3);
    sidePanelShape.lineTo(1.75, 0.32);
    sidePanelShape.absarc(1.33, 0.32, 0.42, 0, Math.PI, false);
    sidePanelShape.lineTo(-0.83, 0.32);
    sidePanelShape.absarc(-1.25, 0.32, 0.42, 0, Math.PI, false);
    sidePanelShape.lineTo(-2.02, 0.3);

    for (const side of [1, -1]) {
      const panel = extrudeShape(sidePanelShape, 0.11, makeBodyMaterial(0x184a74), 0.018, 22);
      panel.position.z = side * 0.765;
      car.add(panel);
    }

    const floorPan = roundedBox(
      3.45,
      0.09,
      1.42,
      0.03,
      makeMaterial(0x111820, 0.45, 0.68),
    );
    floorPan.position.set(-0.16, 0.39, 0);
    car.add(floorPan);

    const engineBayFloor = roundedBox(
      1.0,
      0.05,
      1.4,
      0.02,
      makeMaterial(0x141c24, 0.35, 0.76),
    );
    engineBayFloor.position.set(1.46, 0.46, 0);
    car.add(engineBayFloor);

    const cabinFloor = roundedBox(1.92, 0.035, 1.38, 0.012, makeMaterial(0x1a2028, 0.1, 0.92));
    cabinFloor.position.set(-0.34, 0.455, 0);
    car.add(cabinFloor);

    // Roof, pillars and glass create a recognisable tall, short hatchback cabin.
    const roof = roundedBox(1.66, 0.1, 1.54, 0.045, makeBodyMaterial(0x184a74), undefined, 5);
    roof.position.set(-0.53, 1.5, 0);
    car.add(roof);

    for (const side of [1, -1]) {
      car.add(
        beamBetween(
          [0.34, 1.46, side * 0.68],
          [-1.3, 1.46, side * 0.68],
          0.032,
          makeBodyMaterial(0x184a74),
        ),
      );
      car.add(
        beamBetween(
          [0.94, 0.94, side * 0.76],
          [0.34, 1.46, side * 0.68],
          0.042,
          makeBodyMaterial(0x184a74),
        ),
      );
      car.add(
        beamBetween(
          [-0.32, 0.92, side * 0.76],
          [-0.32, 1.45, side * 0.7],
          0.035,
          makeBodyMaterial(0x184a74),
        ),
      );
      car.add(
        beamBetween(
          [-1.25, 1.44, side * 0.68],
          [-1.9, 0.92, side * 0.76],
          0.052,
          makeBodyMaterial(0x184a74),
        ),
      );
    }

    car.add(
      beamBetween(
        [0.34, 1.46, 0.68],
        [0.34, 1.46, -0.68],
        0.028,
        makeBodyMaterial(0x184a74),
      ),
    );

    const windshield = new THREE.Mesh(
      new THREE.BoxGeometry(0.79, 0.018, 1.24),
      glassMaterial,
    );
    windshield.position.set(0.65, 1.2, 0);
    windshield.rotation.z = Math.atan2(0.48, -0.62);
    car.add(windshield);

    const cowlTrim = roundedBox(0.1, 0.035, 1.3, 0.015, trimMaterial);
    cowlTrim.position.set(0.94, 0.955, 0);
    car.add(cowlTrim);

    const sideWindowShape = (points: Array<[number, number]>): THREE.Shape => {
      const shape = new THREE.Shape();
      shape.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i += 1) shape.lineTo(points[i][0], points[i][1]);
      shape.closePath();
      return shape;
    };

    const quarterGlassShape = sideWindowShape([
      [-0.36, 0.94],
      [-0.4, 1.42],
      [-1.02, 1.42],
      [-1.34, 0.96],
    ]);
    for (const side of [1, -1]) {
      const quarterGlass = new THREE.Mesh(
        new THREE.ShapeGeometry(quarterGlassShape, 16),
        glassMaterial,
      );
      quarterGlass.position.z = side * 0.825;
      car.add(quarterGlass);
    }

    // ---------------------------------------------------------------- Hood
    const hood = new THREE.Group();
    hood.position.set(0.96, 0.98, 0);
    car.add(hood);
    const hoodPanel = roundedBox(1.05, 0.075, 1.46, 0.04, makeBodyMaterial(0x184a74), undefined, 5);
    hoodPanel.position.set(0.5, -0.045, 0);
    hoodPanel.rotation.z = -0.12;
    addPartMesh(hood, 'hood', hoodPanel);
    const hoodLiner = roundedBox(0.86, 0.02, 1.28, 0.01, trimMaterial);
    hoodLiner.position.set(0.5, -0.09, 0);
    hoodLiner.rotation.z = -0.12;
    hood.add(hoodLiner);

    // ---------------------------------------------------------------- Doors
    const makeDoor = (side: 1 | -1): THREE.Group => {
      const door = new THREE.Group();
      door.position.set(0.68, 0.86, side * 0.845);
      car.add(door);
      const panel = roundedBox(
        0.96,
        0.52,
        0.07,
        0.03,
        makeBodyMaterial(0x184a74),
        undefined,
        5,
      );
      panel.position.set(-0.48, -0.25, 0);
      addPartMesh(door, side === 1 ? 'leftDoor' : 'rightDoor', panel);
      const doorGlassMaterial = glassMaterial.clone();
      glassMaterials.push(doorGlassMaterial);
      const doorGlass = new THREE.Mesh(
        new THREE.ShapeGeometry(
          sideWindowShape([
            [0, 0],
            [-0.2, 0.56],
            [-0.72, 0.56],
            [-0.93, 0],
          ]),
          16,
        ),
        doorGlassMaterial,
      );
      doorGlass.position.z = -side * 0.02;
      addPartMesh(door, side === 1 ? 'leftDoor' : 'rightDoor', doorGlass);
      const handle = roundedBox(0.15, 0.035, 0.035, 0.012, trimMaterial);
      handle.position.set(-0.78, -0.04, side * 0.045);
      door.add(handle);
      const mirrorArm = beamBetween(
        [-0.18, 0.17, side * 0.05],
        [-0.22, 0.2, side * 0.2],
        0.018,
        trimMaterial,
      );
      door.add(mirrorArm);
      const mirror = roundedBox(
        0.18,
        0.1,
        0.09,
        0.035,
        makeBodyMaterial(0x184a74),
        side === 1 ? 'leftDoor' : 'rightDoor',
        4,
      );
      mirror.position.set(-0.23, 0.21, side * 0.22);
      door.add(mirror);
      return door;
    };

    const leftDoor = makeDoor(1);
    const rightDoor = makeDoor(-1);

    // Rear door skins remain closed but give the five-door silhouette.
    for (const side of [1, -1]) {
      const rearDoor = roundedBox(0.82, 0.5, 0.05, 0.025, makeBodyMaterial(0x184a74), undefined, 5);
      rearDoor.position.set(-0.72, 0.66, side * 0.835);
      car.add(rearDoor);
      const rearHandle = roundedBox(0.14, 0.03, 0.03, 0.01, trimMaterial);
      rearHandle.position.set(-0.98, 0.88, side * 0.862);
      car.add(rearHandle);
    }

    // ---------------------------------------------------------------- Hatch
    const trunk = new THREE.Group();
    trunk.position.set(-1.34, 1.46, 0);
    car.add(trunk);
    const hatchLower = roundedBox(0.42, 0.07, 1.36, 0.03, makeBodyMaterial(0x184a74), undefined, 5);
    hatchLower.position.set(-0.585, -0.705, 0);
    hatchLower.rotation.z = 1.25;
    addPartMesh(trunk, 'trunk', hatchLower);
    const hatchGlassMaterial = glassMaterial.clone();
    glassMaterials.push(hatchGlassMaterial);
    const hatchGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.018, 1.22),
      hatchGlassMaterial,
    );
    hatchGlass.position.set(-0.26, -0.255, 0);
    hatchGlass.rotation.z = Math.atan2(-0.51, -0.52);
    addPartMesh(trunk, 'trunk', hatchGlass);
    const rearWiper = roundedBox(0.03, 0.02, 0.52, 0.008, trimMaterial);
    rearWiper.position.set(-0.46, -0.39, -0.18);
    rearWiper.rotation.z = 0.34;
    trunk.add(rearWiper);
    const roofSpoiler = roundedBox(0.18, 0.035, 1.38, 0.015, makeBodyMaterial(0x184a74));
    roofSpoiler.position.set(-1.4, 1.49, 0);
    car.add(roofSpoiler);

    // ---------------------------------------------------------------- Bumpers
    const frontBumper = roundedBox(0.22, 0.42, 1.66, 0.09, makeBodyMaterial(0x184a74), undefined, 5);
    frontBumper.position.set(2.02, 0.48, 0);
    car.add(frontBumper);
    const rearBumper = roundedBox(0.2, 0.38, 1.64, 0.08, makeBodyMaterial(0x184a74), undefined, 5);
    rearBumper.position.set(-2.02, 0.48, 0);
    car.add(rearBumper);

    const lowerGrille = roundedBox(0.04, 0.17, 0.92, 0.03, trimMaterial);
    lowerGrille.position.set(2.14, 0.42, 0);
    car.add(lowerGrille);
    for (let i = 0; i < 5; i += 1) {
      const slat = box(0.018, 0.018, 0.82, silverMaterial);
      slat.position.set(2.165, 0.37 + i * 0.03, 0);
      car.add(slat);
    }
    const upperGrille = roundedBox(0.035, 0.075, 0.7, 0.015, trimMaterial);
    upperGrille.position.set(2.145, 0.64, 0);
    car.add(upperGrille);
    const chromeBar = roundedBox(0.025, 0.025, 0.74, 0.01, silverMaterial);
    chromeBar.position.set(2.165, 0.68, 0);
    car.add(chromeBar);

    const headlightMaterials: THREE.MeshStandardMaterial[] = [];
    const indicatorMaterials: THREE.MeshStandardMaterial[] = [];
    for (const side of [1, -1]) {
      const housing = roundedBox(0.1, 0.15, 0.38, 0.035, trimMaterial);
      housing.position.set(2.06, 0.75, side * 0.59);
      car.add(housing);
      const lensMaterial = new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        metalness: 0.35,
        roughness: 0.12,
        emissive: 0xfff1c1,
        emissiveIntensity: 0.02,
        transparent: true,
        opacity: 0.9,
      });
      headlightMaterials.push(lensMaterial);
      const lens = roundedBox(0.045, 0.1, 0.32, 0.025, lensMaterial);
      lens.position.set(2.115, 0.75, side * 0.59);
      car.add(lens);
      const indicatorMaterial = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        metalness: 0.25,
        roughness: 0.3,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.05,
      });
      indicatorMaterials.push(indicatorMaterial);
      const indicator = roundedBox(0.04, 0.075, 0.11, 0.02, indicatorMaterial);
      indicator.position.set(2.12, 0.65, side * 0.76);
      car.add(indicator);

      const tailMaterial = new THREE.MeshStandardMaterial({
        color: 0x7f1d1d,
        metalness: 0.25,
        roughness: 0.3,
        emissive: 0xef4444,
        emissiveIntensity: 0.08,
      });
      const tail = roundedBox(0.045, 0.26, 0.22, 0.025, tailMaterial);
      tail.position.set(-2.1, 0.78, side * 0.62);
      car.add(tail);
      const rearIndicatorMaterial = indicatorMaterial.clone();
      indicatorMaterials.push(rearIndicatorMaterial);
      const rearIndicator = roundedBox(0.04, 0.1, 0.16, 0.02, rearIndicatorMaterial);
      rearIndicator.position.set(-2.105, 0.61, side * 0.68);
      car.add(rearIndicator);
    }

    const headlightGlow = new THREE.PointLight(0xffe9b0, 0, 7, 2);
    headlightGlow.position.set(2.45, 0.65, 0);
    car.add(headlightGlow);

    const frontPlate = roundedBox(0.025, 0.1, 0.38, 0.012, makeMaterial(0xdbeafe, 0.1, 0.5));
    frontPlate.position.set(2.165, 0.39, 0);
    car.add(frontPlate);
    const rearPlate = roundedBox(0.025, 0.1, 0.38, 0.012, makeMaterial(0xdbeafe, 0.1, 0.5));
    rearPlate.position.set(-2.125, 0.44, 0);
    car.add(rearPlate);

    // ---------------------------------------------------------------- Engine bay
    const castAluminum = new THREE.MeshStandardMaterial({
      color: 0x8d98a6,
      metalness: 0.78,
      roughness: 0.34,
      envMapIntensity: 0.95,
    });
    const valveCoverMat = new THREE.MeshStandardMaterial({
      color: 0xd7dde4,
      metalness: 0.8,
      roughness: 0.3,
      map: createValveCoverTexture(),
      envMapIntensity: 1.0,
    });
    cutawayMaterials.push(castAluminum, valveCoverMat);
    const engineBlock = roundedBox(
      0.46,
      0.34,
      0.5,
      0.035,
      castAluminum,
      'engineBlock',
      5,
    );
    engineBlock.position.set(1.22, 0.7, 0.02);
    car.add(engineBlock);
    for (const z of [-0.19, -0.06, 0.07, 0.2]) {
      const rib = box(0.02, 0.24, 0.035, darkMetalMaterial);
      rib.position.set(1.46, 0.69, z);
      car.add(rib);
    }

    const cylinderHead = roundedBox(
      0.44,
      0.085,
      0.48,
      0.025,
      castAluminum,
      'cylinderHead',
      5,
    );
    cylinderHead.position.set(1.22, 0.86, 0.02);
    car.add(cylinderHead);

    const valveCover = roundedBox(
      0.42,
      0.12,
      0.48,
      0.03,
      valveCoverMat,
      'valveCover',
      5,
    );
    valveCover.position.set(1.22, 0.92, 0.02);
    car.add(valveCover);
    for (let i = 0; i < 4; i += 1) {
      const coil = cylinder(
        0.034,
        0.038,
        0.105,
        makeMaterial(0x1f2937, 0.2, 0.65),
        'sparkPlug',
        12,
      );
      coil.position.set(1.18, 1.0, -0.18 + i * 0.12);
      car.add(coil);
      const coilTop = cylinder(0.025, 0.025, 0.025, makeMaterial(0xb91c1c, 0.25, 0.4), 'sparkPlug', 10);
      coilTop.position.set(1.18, 1.065, -0.18 + i * 0.12);
      car.add(coilTop);
    }

    const intakePlenum = roundedBox(0.16, 0.11, 0.44, 0.03, castAluminum, 'intakeManifold', 4);
    intakePlenum.position.set(1.2, 0.82, -0.32);
    car.add(intakePlenum);
    for (const z of [-0.18, -0.06, 0.06, 0.18]) {
      const runner = cylinder(0.024, 0.024, 0.18, castAluminum, 'intakeManifold', 10);
      runner.rotation.z = Math.PI / 2;
      runner.position.set(1.3, 0.82, z);
      car.add(runner);
    }

    const heatShield = roundedBox(0.36, 0.18, 0.025, 0.012, makeMaterial(0xcbd5e1, 0.8, 0.28), 'exhaustHeatShield', 4);
    heatShield.position.set(1.22, 0.7, 0.3);
    car.add(heatShield);
    for (const z of [-0.1, 0, 0.1]) {
      const shieldBolt = cylinder(0.009, 0.009, 0.012, darkMetalMaterial, 'exhaustHeatShield', 6);
      shieldBolt.rotation.x = Math.PI / 2;
      shieldBolt.position.set(1.22 + z, 0.74, 0.315);
      car.add(shieldBolt);
    }

    const thermostatHousing = cylinder(0.05, 0.045, 0.075, castAluminum, 'thermostatHousing', 14);
    thermostatHousing.rotation.z = Math.PI / 2;
    thermostatHousing.position.set(1.4, 0.85, 0.11);
    car.add(thermostatHousing);
    const ectSensor = cylinder(0.018, 0.018, 0.045, makeMaterial(0xb45309, 0.6, 0.35), 'thermostatHousing', 8);
    ectSensor.position.set(1.4, 0.9, 0.11);
    car.add(ectSensor);

    const fillerCap = cylinder(
      0.057,
      0.062,
      0.045,
      makeMaterial(0xfacc15, 0.35, 0.4),
      'oilFillerCap',
      18,
    );
    fillerCap.position.set(1.35, 1.0, 0.16);
    car.add(fillerCap);
    const fillerNeck = cylinder(0.04, 0.04, 0.035, trimMaterial, 'oilFillerNeck');
    fillerNeck.position.set(1.35, 0.975, 0.16);
    car.add(fillerNeck);

    const dipstickTube = cylinder(0.013, 0.013, 0.25, makeMaterial(0xfacc15, 0.3, 0.5), 'dipstick', 10);
    dipstickTube.position.set(1.06, 0.86, -0.26);
    dipstickTube.rotation.z = -0.12;
    car.add(dipstickTube);
    const dipstickHandle = new THREE.Mesh(
      new THREE.TorusGeometry(0.045, 0.012, 8, 18),
      makeMaterial(0xfacc15, 0.3, 0.5),
    );
    dipstickHandle.rotation.x = Math.PI / 2;
    dipstickHandle.position.set(1.04, 0.99, -0.26);
    addPartMesh(car, 'dipstick', dipstickHandle);

    const oilFilter = cylinder(
      0.086,
      0.086,
      0.17,
      makeMaterial(0x1d4ed8, 0.4, 0.45),
      'oilFilter',
      24,
    );
    oilFilter.rotation.z = Math.PI / 2;
    oilFilter.position.set(1.47, 0.58, 0.2);
    car.add(oilFilter);
    const filterBase = cylinder(0.07, 0.07, 0.03, darkMetalMaterial);
    filterBase.rotation.z = Math.PI / 2;
    filterBase.position.set(1.39, 0.58, 0.2);
    car.add(filterBase);

    const oilPan = roundedBox(
      0.4,
      0.13,
      0.44,
      0.025,
      makeMaterial(0x1f2937, 0.5, 0.6),
      'oilPan',
      4,
    );
    oilPan.position.set(1.22, 0.48, 0.02);
    car.add(oilPan);
    const drainPlug = cylinder(
      0.037,
      0.037,
      0.045,
      makeMaterial(0xb45309, 0.65, 0.4),
      'oilDrainPlug',
      12,
    );
    drainPlug.position.set(1.3, 0.405, 0.1);
    car.add(drainPlug);
    const drainWasher = new THREE.Mesh(
      new THREE.TorusGeometry(0.038, 0.008, 6, 14),
      silverMaterial,
    );
    drainWasher.rotation.x = Math.PI / 2;
    drainWasher.position.set(1.3, 0.425, 0.1);
    car.add(drainWasher);

    // Animated four-cylinder internals, visible through X-ray or exploded view.
    const pistonZs = [-0.18, -0.06, 0.06, 0.18];
    const pistonMeshes: THREE.Mesh[] = [];
    for (const z of pistonZs) {
      const piston = cylinder(
        0.078,
        0.078,
        0.065,
        makeMaterial(0xd1d5db, 0.82, 0.24),
        'pistons',
        18,
      );
      piston.position.set(1.22, 0.76, z);
      car.add(piston);
      pistonMeshes.push(piston);
    }
    const valveMeshes: THREE.Mesh[] = [];
    for (const z of pistonZs) {
      for (const dz of [-0.045, 0.045]) {
        const valve = cylinder(
          0.012,
          0.012,
          0.075,
          makeMaterial(0x94a3b8, 0.85, 0.28),
          'valves',
          10,
        );
        valve.position.set(1.22, 0.89, z + dz);
        car.add(valve);
        valveMeshes.push(valve);
      }
    }
    const crankGroup = new THREE.Group();
    crankGroup.position.set(1.46, 0.56, 0.02);
    const crankPulley = cylinder(
      0.08,
      0.08,
      0.035,
      makeMaterial(0x475569, 0.85, 0.25),
      'crankshaft',
      20,
    );
    crankPulley.rotation.z = Math.PI / 2;
    crankGroup.add(crankPulley);
    for (const z of pistonZs) {
      const throwArm = box(0.024, 0.11, 0.04, makeMaterial(0x64748b, 0.8, 0.3), 'crankshaft');
      throwArm.position.set(0.01, 0.04, z);
      crankGroup.add(throwArm);
    }
    car.add(crankGroup);

    const transmission = roundedBox(
      0.3,
      0.28,
      0.38,
      0.03,
      makeMaterial(0x2d3748, 0.55, 0.52),
      'transmission',
      4,
    );
    transmission.position.set(0.86, 0.54, -0.06);
    car.add(transmission);

    // Battery, terminals and cables.
    const battery = roundedBox(
      0.34,
      0.22,
      0.24,
      0.025,
      makeMaterial(0x111827, 0.35, 0.65),
      'battery',
      4,
    );
    battery.position.set(0.78, 0.78, 0.56);
    car.add(battery);
    const batteryLid = roundedBox(0.32, 0.025, 0.22, 0.012, makeMaterial(0x1e3a5f, 0.3, 0.55));
    batteryLid.position.set(0.78, 0.895, 0.56);
    car.add(batteryLid);
    const holdDownBar = roundedBox(0.37, 0.025, 0.05, 0.008, darkMetalMaterial, 'batteryHoldDown');
    holdDownBar.position.set(0.78, 0.92, 0.56);
    car.add(holdDownBar);
    for (const z of [0.45, 0.67]) {
      const holdRod = cylinder(0.008, 0.008, 0.13, silverMaterial, 'batteryHoldDown', 8);
      holdRod.position.set(0.78, 0.86, z);
      car.add(holdRod);
    }
    const batteryPositive = cylinder(
      0.031,
      0.031,
      0.06,
      makeMaterial(0xdc2626, 0.45, 0.4),
      'batteryPositive',
      14,
    );
    batteryPositive.position.set(0.86, 0.925, 0.56);
    car.add(batteryPositive);
    const batteryNegative = cylinder(
      0.031,
      0.031,
      0.06,
      makeMaterial(0x0f172a, 0.4, 0.4),
      'batteryNegative',
      14,
    );
    batteryNegative.position.set(0.7, 0.925, 0.56);
    car.add(batteryNegative);
    const positiveClamp = roundedBox(0.08, 0.02, 0.07, 0.01, silverMaterial);
    positiveClamp.position.set(0.86, 0.955, 0.56);
    car.add(positiveClamp);
    const negativeClamp = roundedBox(0.08, 0.02, 0.07, 0.01, silverMaterial);
    negativeClamp.position.set(0.7, 0.955, 0.56);
    car.add(negativeClamp);
    car.add(
      tubeThrough(
        [
          [0.86, 0.96, 0.56],
          [1.0, 0.98, 0.5],
          [1.24, 0.9, 0.38],
          [1.42, 0.78, 0.3],
        ],
        0.016,
        makeMaterial(0x991b1b, 0.2, 0.65),
      ),
    );
    car.add(
      tubeThrough(
        [
          [0.7, 0.95, 0.56],
          [0.63, 0.78, 0.52],
          [0.7, 0.52, 0.32],
          [0.9, 0.46, 0.1],
        ],
        0.015,
        makeMaterial(0x111827, 0.2, 0.75),
      ),
    );

    // Starter motor and solenoid, reachable below the battery.
    const starterCase = cylinder(
      0.095,
      0.095,
      0.24,
      makeMaterial(0x374151, 0.6, 0.45),
      'starterCase',
      20,
    );
    starterCase.rotation.z = Math.PI / 2;
    starterCase.position.set(1.05, 0.48, 0.4);
    car.add(starterCase);
    const starterNose = cylinder(
      0.06,
      0.06,
      0.1,
      makeMaterial(0x4b5563, 0.6, 0.45),
      'starter',
      16,
    );
    starterNose.rotation.z = Math.PI / 2;
    starterNose.position.set(0.9, 0.48, 0.4);
    car.add(starterNose);
    const starterSolenoid = roundedBox(
      0.13,
      0.1,
      0.12,
      0.02,
      makeMaterial(0x1f2937, 0.5, 0.5),
      'starterSolenoid',
      4,
    );
    starterSolenoid.position.set(1.04, 0.63, 0.4);
    car.add(starterSolenoid);
    const solenoidStud = cylinder(
      0.022,
      0.022,
      0.055,
      makeMaterial(0xf59e0b, 0.5, 0.4),
      'starterSolenoid',
      10,
    );
    solenoidStud.position.set(1.04, 0.705, 0.4);
    car.add(solenoidStud);

    // Alternator with pulley and B+ stud.
    const alternatorCase = cylinder(
      0.115,
      0.115,
      0.22,
      makeMaterial(0x9ca3af, 0.85, 0.3),
      'alternatorCase',
      24,
    );
    alternatorCase.rotation.z = Math.PI / 2;
    alternatorCase.position.set(1.57, 0.66, 0.32);
    car.add(alternatorCase);
    const alternatorPulley = cylinder(
      0.075,
      0.075,
      0.045,
      makeMaterial(0x374151, 0.7, 0.35),
      'alternator',
      18,
    );
    alternatorPulley.rotation.z = Math.PI / 2;
    alternatorPulley.position.set(1.7, 0.66, 0.32);
    car.add(alternatorPulley);
    const alternatorStud = cylinder(
      0.026,
      0.026,
      0.07,
      makeMaterial(0xf59e0b, 0.6, 0.35),
      'alternatorBPlus',
      12,
    );
    alternatorStud.position.set(1.57, 0.81, 0.38);
    car.add(alternatorStud);
    const accessoryBelt = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.012, 6, 26),
      rubberMaterial,
    );
    accessoryBelt.position.set(1.62, 0.64, 0.28);
    accessoryBelt.rotation.y = Math.PI / 2;
    car.add(accessoryBelt);

    // Air intake, radiator, fan, coolant hoses and reservoir.
    const airBox = roundedBox(
      0.34,
      0.18,
      0.32,
      0.03,
      makeMaterial(0x1f2937, 0.3, 0.7),
      'airFilterBox',
      4,
    );
    airBox.position.set(1.1, 0.82, -0.5);
    car.add(airBox);
    const airLid = roundedBox(0.36, 0.04, 0.34, 0.015, makeMaterial(0x374151, 0.3, 0.7), 'airFilterBox');
    airLid.position.set(1.1, 0.93, -0.5);
    car.add(airLid);
    car.add(
      tubeThrough(
        [
          [1.26, 0.86, -0.5],
          [1.4, 0.86, -0.38],
          [1.45, 0.83, -0.18],
          [1.4, 0.82, -0.06],
        ],
        0.045,
        rubberMaterial,
        'airFilterBox',
      ),
    );

    const radiator = roundedBox(
      0.1,
      0.52,
      1.22,
      0.025,
      makeMaterial(0x111827, 0.35, 0.7),
      'radiator',
      4,
    );
    radiator.position.set(1.83, 0.67, 0);
    car.add(radiator);
    for (let i = 0; i < 9; i += 1) {
      const fin = box(0.02, 0.44, 0.035, makeMaterial(0x475569, 0.45, 0.65), 'radiator');
      fin.position.set(1.77, 0.67, -0.5 + i * 0.125);
      car.add(fin);
    }
    const radiatorCap = cylinder(0.035, 0.035, 0.035, makeMaterial(0x9ca3af, 0.6, 0.4), 'radiatorCap', 12);
    radiatorCap.position.set(1.83, 0.95, 0.44);
    car.add(radiatorCap);

    const fan = new THREE.Group();
    fan.position.set(1.745, 0.67, 0);
    car.add(fan);
    const fanHub = cylinder(0.045, 0.045, 0.035, darkMetalMaterial, 'coolingFan');
    fanHub.rotation.z = Math.PI / 2;
    fan.add(fanHub);
    for (let i = 0; i < 7; i += 1) {
      const bladeGroup = new THREE.Group();
      bladeGroup.rotation.x = (i / 7) * Math.PI * 2;
      const blade = box(0.02, 0.23, 0.085, darkMetalMaterial, 'coolingFan');
      blade.position.y = 0.13;
      blade.rotation.y = 0.24;
      bladeGroup.add(blade);
      fan.add(bladeGroup);
    }

    car.add(
      tubeThrough(
        [
          [1.83, 0.88, 0.28],
          [1.68, 0.92, 0.2],
          [1.48, 0.89, 0.16],
          [1.38, 0.86, 0.08],
        ],
        0.036,
        makeMaterial(0x111827, 0.1, 0.8),
        'upperRadiatorHose',
      ),
    );
    car.add(
      tubeThrough(
        [
          [1.83, 0.5, 0.33],
          [1.62, 0.52, 0.28],
          [1.42, 0.56, 0.18],
          [1.33, 0.6, 0.08],
        ],
        0.034,
        makeMaterial(0x111827, 0.1, 0.8),
        'lowerRadiatorHose',
      ),
    );
    const coolantReservoir = roundedBox(
      0.18,
      0.17,
      0.18,
      0.03,
      new THREE.MeshStandardMaterial({
        color: 0xcfd8e3,
        metalness: 0.15,
        roughness: 0.3,
        transparent: true,
        opacity: 0.78,
      }),
      'coolantReservoir',
    );
    coolantReservoir.position.set(1.6, 0.88, 0.55);
    car.add(coolantReservoir);
    const coolantCap = cylinder(0.04, 0.04, 0.035, makeMaterial(0xfacc15, 0.4, 0.45), 'coolantReservoir', 12);
    coolantCap.position.set(1.6, 0.98, 0.55);
    car.add(coolantCap);

    const fuseBox = roundedBox(0.23, 0.1, 0.2, 0.02, makeMaterial(0x111827, 0.3, 0.6), 'fuseBox');
    fuseBox.position.set(0.84, 0.83, -0.58);
    car.add(fuseBox);
    const fuseLid = roundedBox(0.21, 0.025, 0.18, 0.01, makeMaterial(0x334155, 0.25, 0.6), 'fuseBox');
    fuseLid.position.set(0.84, 0.89, -0.58);
    car.add(fuseLid);
    const ecu = roundedBox(0.18, 0.055, 0.25, 0.015, makeMaterial(0x64748b, 0.7, 0.4));
    ecu.position.set(0.88, 0.86, 0.2);
    car.add(ecu);

    const brakeMaster = cylinder(
      0.06,
      0.06,
      0.26,
      makeMaterial(0x94a3b8, 0.65, 0.4),
      'brakeMasterCylinder',
      18,
    );
    brakeMaster.rotation.z = Math.PI / 2;
    brakeMaster.position.set(0.89, 0.92, -0.34);
    car.add(brakeMaster);
    const brakeReservoir = roundedBox(
      0.16,
      0.12,
      0.12,
      0.02,
      makeMaterial(0xdbe4ee, 0.15, 0.45),
      'brakeMasterCylinder',
      4,
    );
    brakeReservoir.position.set(0.89, 1.02, -0.34);
    car.add(brakeReservoir);

    car.add(
      tubeThrough(
        [
          [0.84, 0.86, -0.48],
          [0.98, 0.9, -0.32],
          [1.18, 0.94, -0.18],
          [1.35, 0.94, 0.06],
        ],
        0.016,
        rubberMaterial,
      ),
    );

    // ---------------------------------------------------------------- Wheels and brakes
    const wheels: THREE.Group[] = [];
    const brakeDiscs: THREE.Mesh[] = [];
    const caliperMeshes: THREE.Mesh[] = [];
    const wheelDefinitions: Array<[number, number, 1 | -1]> = [
      [1.33, 0.32, 1],
      [1.33, 0.32, -1],
      [-1.25, 0.32, 1],
      [-1.25, 0.32, -1],
    ];
    const caliperMaterial = makeMaterial(0xb91c1c, 0.4, 0.45);
    const strutMaterial = makeMaterial(0xca8a04, 0.55, 0.45);
    for (const [axleX, axleY, side] of wheelDefinitions) {
      const wheel = new THREE.Group();
      wheel.position.set(axleX, axleY, side * 0.8);
      car.add(wheel);
      wheels.push(wheel);

      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 32), rubberMaterial);
      tire.rotation.x = Math.PI / 2;
      tire.castShadow = true;
      tire.receiveShadow = true;
      wheel.add(tire);
      if (axleX > 0) addPart('frontWheel', tire);

      const rimBarrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.195, 0.195, 0.18, 24, 1, true),
        new THREE.MeshStandardMaterial({
          color: 0x94a3b8,
          metalness: 0.85,
          roughness: 0.3,
          side: THREE.DoubleSide,
        }),
      );
      rimBarrel.rotation.x = Math.PI / 2;
      wheel.add(rimBarrel);

      const rimLip = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.022, 8, 28), silverMaterial);
      rimLip.position.z = side * 0.085;
      wheel.add(rimLip);

      for (let i = 0; i < 5; i += 1) {
        const spokeGeometry = new THREE.BoxGeometry(0.045, 0.16, 0.035);
        spokeGeometry.translate(0, 0.09, 0);
        const spoke = new THREE.Mesh(spokeGeometry, silverMaterial);
        spoke.rotation.z = (i / 5) * Math.PI * 2;
        spoke.position.z = side * 0.075;
        wheel.add(spoke);
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.045, 16), darkMetalMaterial);
      hub.rotation.x = Math.PI / 2;
      hub.position.z = side * 0.085;
      wheel.add(hub);
      for (let i = 0; i < 5; i += 1) {
        const angle = (i / 5) * Math.PI * 2;
        const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.026, 6), silverMaterial);
        nut.rotation.x = Math.PI / 2;
        nut.position.set(Math.cos(angle) * 0.1, Math.sin(angle) * 0.1, side * 0.1);
        wheel.add(nut);
        if (axleX > 0) addPart('frontWheel', nut);
      }

      const brakeDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.195, 0.195, 0.025, 28),
        new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.9, roughness: 0.28 }),
      );
      brakeDisc.rotation.x = Math.PI / 2;
      brakeDisc.position.set(axleX, axleY, side * 0.7);
      car.add(brakeDisc);
      brakeDiscs.push(brakeDisc);

      const caliper = roundedBox(0.09, 0.17, 0.1, 0.025, caliperMaterial, 'brakeCaliper', 4);
      caliper.position.set(axleX + 0.12, axleY + 0.1, side * 0.7);
      car.add(caliper);
      caliperMeshes.push(caliper);

      const archTrim = new THREE.Mesh(
        new THREE.TorusGeometry(0.43, 0.022, 8, 32, Math.PI),
        trimMaterial,
      );
      archTrim.position.set(axleX, axleY, side * 0.825);
      car.add(archTrim);

      const strut = cylinder(0.045, 0.045, 0.4, strutMaterial, 'suspensionStrut', 14);
      strut.position.set(axleX, 0.62, side * 0.6);
      car.add(strut);
      const strutRod = cylinder(0.02, 0.02, 0.22, silverMaterial);
      strutRod.position.set(axleX, 0.82, side * 0.6);
      car.add(strutRod);
      const springPoints: Array<[number, number, number]> = [];
      for (let i = 0; i <= 48; i += 1) {
        const theta = (i / 48) * Math.PI * 8;
        springPoints.push([
          axleX + Math.cos(theta) * 0.072,
          0.45 + (i / 48) * 0.34,
          side * 0.6 + Math.sin(theta) * 0.072,
        ]);
      }
      car.add(tubeThrough(springPoints, 0.011, strutMaterial, 'suspensionStrut', 48));
    }

    // ---------------------------------------------------------------- Interior
    const dashMaterial = makeMaterial(0x1f2937, 0.2, 0.78);
    const dashboard = roundedBox(0.24, 0.17, 1.32, 0.04, dashMaterial, 'dashboard', 5);
    dashboard.position.set(0.66, 1.07, 0);
    car.add(dashboard);
    const dashTop = roundedBox(0.3, 0.055, 1.34, 0.025, dashMaterial, 'dashboard', 4);
    dashTop.position.set(0.62, 1.145, 0);
    car.add(dashTop);

    const instrumentHousing = roundedBox(
      0.04,
      0.17,
      0.4,
      0.015,
      makeMaterial(0x111827, 0.2, 0.65),
      'dashboard',
      4,
    );
    instrumentHousing.position.set(0.525, 1.09, 0.35);
    car.add(instrumentHousing);

    // Live procedurally drawn gauge cluster (RPM, speed, coolant, voltage, lamps).
    const gauge = new GaugeClusterTexture();
    if (gauge.texture) {
      const gaugeMaterial = new THREE.MeshBasicMaterial({
        map: gauge.texture,
        toneMapped: false,
      });
      const gaugeFace = new THREE.Mesh(new THREE.PlaneGeometry(0.37, 0.15), gaugeMaterial);
      gaugeFace.rotation.y = -Math.PI / 2;
      gaugeFace.position.set(0.503, 1.095, 0.35);
      addPartMesh(car, 'dashboard', gaugeFace);
    }

    const screenMaterial = new THREE.MeshStandardMaterial({
      color: 0x082f49,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.75,
      metalness: 0.1,
      roughness: 0.25,
    });
    const centerScreen = roundedBox(0.02, 0.09, 0.28, 0.008, screenMaterial);
    centerScreen.position.set(0.525, 1.07, -0.06);
    car.add(centerScreen);

    const warningMaterial = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      emissive: 0xef4444,
      emissiveIntensity: 0.05,
      metalness: 0.2,
      roughness: 0.4,
    });
    const warningLamp = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), warningMaterial);
    warningLamp.position.set(0.495, 1.135, 0.35);
    car.add(warningLamp);

    car.add(beamBetween([0.57, 1.06, 0.38], [0.36, 1.09, 0.38], 0.034, trimMaterial));
    const steeringGroup = new THREE.Group();
    steeringGroup.position.set(0.32, 1.1, 0.38);
    steeringGroup.rotation.z = 0.18;
    car.add(steeringGroup);
    const steeringMount = new THREE.Group();
    steeringMount.rotation.y = Math.PI / 2;
    steeringGroup.add(steeringMount);
    const wheelSub = new THREE.Group();
    steeringMount.add(wheelSub);
    const steeringRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.17, 0.024, 10, 28),
      makeMaterial(0x111827, 0.2, 0.7),
    );
    addPartMesh(wheelSub, 'steeringWheel', steeringRim);
    const steeringBar = roundedBox(
      0.31,
      0.035,
      0.028,
      0.012,
      makeMaterial(0x1f2937, 0.2, 0.65),
      'steeringWheel',
      4,
    );
    addPartMesh(wheelSub, 'steeringWheel', steeringBar);
    const steeringSpoke = roundedBox(
      0.035,
      0.16,
      0.028,
      0.012,
      makeMaterial(0x1f2937, 0.2, 0.65),
      'steeringWheel',
      4,
    );
    steeringSpoke.position.y = -0.08;
    addPartMesh(wheelSub, 'steeringWheel', steeringSpoke);
    const steeringHub = cylinder(
      0.048,
      0.048,
      0.035,
      makeMaterial(0x374151, 0.4, 0.45),
      'steeringWheel',
      16,
    );
    steeringHub.rotation.x = Math.PI / 2;
    addPartMesh(wheelSub, 'steeringWheel', steeringHub);

    const ignition = cylinder(
      0.034,
      0.034,
      0.055,
      makeMaterial(0x94a3b8, 0.7, 0.35),
      'ignitionSwitch',
      16,
    );
    ignition.rotation.z = Math.PI / 2;
    ignition.position.set(0.535, 0.96, 0.49);
    car.add(ignition);
    const ignitionKey = roundedBox(
      0.04,
      0.045,
      0.055,
      0.012,
      makeMaterial(0xfacc15, 0.3, 0.5),
      'ignitionSwitch',
    );
    ignitionKey.position.set(0.5, 0.96, 0.49);
    car.add(ignitionKey);

    const seatFabric = makeMaterial(0x1e293b, 0.1, 0.9);
    for (const side of [1, -1]) {
      const cushion = roundedBox(0.48, 0.14, 0.44, 0.04, seatFabric);
      cushion.position.set(-0.2, 0.63, side * 0.38);
      car.add(cushion);
      const back = roundedBox(0.16, 0.6, 0.44, 0.04, seatFabric);
      back.position.set(-0.5, 0.92, side * 0.38);
      back.rotation.z = 0.1;
      car.add(back);
      const headrest = roundedBox(0.11, 0.18, 0.26, 0.035, seatFabric);
      headrest.position.set(-0.56, 1.27, side * 0.38);
      car.add(headrest);
    }
    const rearCushion = roundedBox(0.44, 0.14, 1.2, 0.04, seatFabric);
    rearCushion.position.set(-0.98, 0.63, 0);
    car.add(rearCushion);
    const rearBack = roundedBox(0.14, 0.56, 1.2, 0.04, seatFabric);
    rearBack.position.set(-1.22, 0.92, 0);
    rearBack.rotation.z = 0.1;
    car.add(rearBack);

    const rearviewMirror = roundedBox(0.045, 0.075, 0.26, 0.02, trimMaterial);
    rearviewMirror.position.set(0.42, 1.38, 0);
    car.add(rearviewMirror);
    car.add(beamBetween([0.42, 1.38, 0], [0.4, 1.46, 0], 0.012, trimMaterial));

    // ---------------------------------------------------------------- Underbody
    car.add(
      tubeThrough(
        [
          [1.24, 0.4, -0.14],
          [0.6, 0.35, -0.18],
          [-0.4, 0.3, -0.2],
          [-1.35, 0.29, -0.1],
          [-1.62, 0.3, 0.04],
        ],
        0.032,
        makeMaterial(0x475569, 0.7, 0.4),
      ),
    );
    const muffler = roundedBox(0.35, 0.14, 0.22, 0.04, makeMaterial(0x64748b, 0.7, 0.35));
    muffler.position.set(-1.78, 0.3, 0.05);
    car.add(muffler);
    const subframeA = box(1.1, 0.07, 0.08, darkMetalMaterial);
    subframeA.position.set(1.2, 0.35, 0.42);
    car.add(subframeA);
    const subframeB = box(1.1, 0.07, 0.08, darkMetalMaterial);
    subframeB.position.set(1.2, 0.35, -0.42);
    car.add(subframeB);

    const jackPoint = roundedBox(
      0.22,
      0.055,
      0.08,
      0.015,
      makeMaterial(0xfacc15, 0.35, 0.45),
      'jackPoint',
      4,
    );
    jackPoint.position.set(0.62, 0.28, 0.86);
    car.add(jackPoint);
    const jackStripe = box(0.16, 0.012, 0.012, trimMaterial);
    jackStripe.position.set(0.62, 0.31, 0.9);
    car.add(jackStripe);

    const drainArea = roundedBox(
      0.86,
      0.015,
      0.62,
      0.025,
      makeMaterial(0x0b1220, 0.1, 0.9),
      'drainArea',
      4,
    );
    drainArea.position.set(1.22, 0.02, 0.04);
    car.add(drainArea);
    const drainBorder = new THREE.Mesh(
      new THREE.TorusGeometry(0.35, 0.012, 6, 4),
      makeMaterial(0x0ea5e9, 0.2, 0.6),
    );
    drainBorder.rotation.x = Math.PI / 2;
    drainBorder.rotation.z = Math.PI / 4;
    drainBorder.position.set(1.22, 0.03, 0.04);
    car.add(drainBorder);

    const markerRedMaterial = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.4,
      metalness: 0.1,
      roughness: 0.3,
    });
    const markerBlackMaterial = new THREE.MeshStandardMaterial({
      color: 0x111827,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.9,
      metalness: 0.2,
      roughness: 0.3,
    });
    const redMarker = new THREE.Mesh(new THREE.SphereGeometry(0.034, 16, 12), markerRedMaterial);
    redMarker.position.fromArray(PART_ANCHORS.batteryPositive ?? [0, 0, 0]);
    redMarker.visible = false;
    redMarker.raycast = () => undefined;
    redMarker.userData.ignoreLabelOcclusion = true;
    car.add(redMarker);
    const blackMarker = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), markerBlackMaterial);
    blackMarker.position.fromArray(PART_ANCHORS.batteryNegative ?? [0, 0, 0]);
    blackMarker.visible = false;
    blackMarker.raycast = () => undefined;
    blackMarker.userData.ignoreLabelOcclusion = true;
    car.add(blackMarker);

    // Detailed routed harness and animated engine internals.
    const registerExternal = (partId: WorkshopPartId, mesh: THREE.Mesh): void => {
      const existing = partMeshes.get(partId);
      if (existing) existing.push(mesh);
      else partMeshes.set(partId, [mesh]);
    };
    const harness = buildElectricalHarness({ car, register: registerExternal });
    const engineAssembly = buildEngineAssembly({ car, register: registerExternal });
    const labels = createComponentLabels({
      container,
      scene,
      car,
      partMeshes,
      onSelect: (partId) => selectRef.current(partId),
    });
    const audio = new WorkshopAudio();
    audio.setEnabled(audioEnabled);

    for (const meshes of partMeshes.values()) {
      for (const mesh of meshes) mesh.userData.basePosition = mesh.position.clone();
    }

    const initialRpm = keyState === 'running' ? 750 + throttlePct * 47.5 : 0;
    const electrical = computeElectricalSnapshot({
      keyState,
      fault: vitzFault,
      throttlePct,
      rpm: initialRpm,
    });
    const electricalKey = `${keyState}|${vitzFault}|${throttlePct}|${Math.round(initialRpm / 50)}`;

    const spherical = new THREE.Spherical().setFromVector3(camera.position.clone().sub(target));
    const clamp = (value: number, min: number, max: number): number =>
      Math.min(max, Math.max(min, value));
    const updateCamera = (): void => {
      spherical.radius = clamp(spherical.radius, CAMERA_MIN_RADIUS, CAMERA_MAX_RADIUS);
      spherical.phi = clamp(spherical.phi, CAMERA_MIN_POLAR, CAMERA_MAX_POLAR);
      camera.position.setFromSpherical(spherical).add(target);
      camera.lookAt(target);
    };

    const selectionBox = new THREE.Box3Helper(new THREE.Box3(), 0x22d3ee);
    const selectionMaterial = selectionBox.material as THREE.LineBasicMaterial;
    selectionMaterial.depthTest = false;
    selectionMaterial.transparent = true;
    selectionMaterial.opacity = 0.9;
    selectionBox.renderOrder = 3;
    selectionBox.visible = false;
    scene.add(selectionBox);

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
      glassMaterials,
      cutawayMaterials,
      warningMaterial,
      animationId: 0,
      xray: false,
      sceneMode: sceneMode ?? (xray ? 'ghost' : 'normal'),
      exploded: false,
      engineRunning: false,
      keyState,
      vitzFault,
      throttlePct,
      coolantC,
      fanSpeedPct,
      oilDraining,
      audioEnabled,
      electrical,
      electricalKey,
      gauge,
      gaugeTimer: 0,
      engineAssembly,
      harness,
      audio,
      steering: wheelSub,
      wheelMeshes: wheels,
      brakeDiscs,
      caliperMeshes,
      environment,
      softwareRenderer,
      pistons: pistonMeshes,
      valves: valveMeshes,
      crankshaft: crankGroup,
      fan,
      wheels,
      headlightMaterials,
      indicatorMaterials,
      headlightGlow,
      headlightsOn: false,
      hazardOn: false,
      selectionBox,
      labels,
      labelMode,
      labelSystem,
      selectedPartId: selectedPart,
    };
    sceneRef.current = handles;

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const hoverBox = new THREE.Box3Helper(new THREE.Box3(), 0x67e8f9);
    const hoverMaterial = hoverBox.material as THREE.LineBasicMaterial;
    hoverMaterial.depthTest = false;
    hoverMaterial.transparent = true;
    hoverMaterial.opacity = 0.85;
    hoverBox.renderOrder = 4;
    hoverBox.visible = false;
    scene.add(hoverBox);

    const partAtPointer = (event: PointerEvent): WorkshopPartId | null => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      pointerNdc.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(Array.from(partMeshes.values()).flat(), false);
      for (const hit of hits) {
        if (!isObjectVisibleInHierarchy(hit.object)) continue;
        const partId = hit.object.userData.partId as WorkshopPartId | undefined;
        if (partId) return partId;
      }
      return null;
    };

    const pickPart = (event: PointerEvent): void => {
      const partId = partAtPointer(event);
      if (partId) selectRef.current(partId);
    };

    let hoveredPartId: WorkshopPartId | null = null;
    const clearHover = (): void => {
      hoveredPartId = null;
      hoverBox.visible = false;
      canvas.style.cursor = 'grab';
    };
    const updateHover = (event: PointerEvent): void => {
      const partId = partAtPointer(event);
      if (partId === hoveredPartId) return;
      hoveredPartId = partId;
      if (!partId) {
        hoverBox.visible = false;
        canvas.style.cursor = 'grab';
        return;
      }
      const box = boundingBoxForObjects(partMeshes.get(partId) ?? []);
      if (box.isEmpty()) {
        hoverBox.visible = false;
        canvas.style.cursor = 'grab';
        return;
      }
      hoverBox.box.copy(box);
      hoverBox.visible = true;
      canvas.style.cursor = 'pointer';
    };

    const activePointers = new Map<number, { x: number; y: number }>();
    let dragMode: 'orbit' | 'pan' | null = null;
    let primaryButton = 0;
    let lastX = 0;
    let lastY = 0;
    let moved = 0;
    let pinchDistance = 0;

    const getPinchDistance = (): number => {
      const points = Array.from(activePointers.values());
      if (points.length < 2) return 0;
      return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    };

    const onPointerDown = (event: PointerEvent): void => {
      clearHover();
      activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is a progressive enhancement; dragging still works.
      }
      if (activePointers.size === 1) {
        dragMode = event.button === 2 || event.shiftKey ? 'pan' : 'orbit';
        primaryButton = event.button;
        lastX = event.clientX;
        lastY = event.clientY;
        moved = 0;
      } else if (activePointers.size === 2) {
        dragMode = null;
        moved = 999;
        pinchDistance = getPinchDistance();
      }
    };

    const onPointerMove = (event: PointerEvent): void => {
      const pointer = activePointers.get(event.pointerId);
      if (!pointer) {
        updateHover(event);
        return;
      }
      pointer.x = event.clientX;
      pointer.y = event.clientY;

      if (activePointers.size >= 2) {
        const distance = getPinchDistance();
        if (pinchDistance > 0 && distance > 0) {
          spherical.radius = clamp(
            spherical.radius * (pinchDistance / distance),
            CAMERA_MIN_RADIUS,
            CAMERA_MAX_RADIUS,
          );
          updateCamera();
        }
        pinchDistance = distance;
        return;
      }

      if (!dragMode) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (dragMode === 'orbit') {
        spherical.theta -= dx * 0.006;
        spherical.phi = clamp(spherical.phi - dy * 0.006, CAMERA_MIN_POLAR, CAMERA_MAX_POLAR);
      } else {
        const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
        const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
        const scale = spherical.radius * 0.0016;
        target.addScaledVector(right, -dx * scale);
        target.addScaledVector(up, dy * scale);
        target.x = clamp(target.x, -2.6, 2.6);
        target.y = clamp(target.y, 0.1, 2.3);
        target.z = clamp(target.z, -2.1, 2.1);
      }
      updateCamera();
    };

    const finishPointer = (event: PointerEvent, allowPick: boolean): void => {
      const wasSingle = activePointers.size === 1;
      activePointers.delete(event.pointerId);
      try {
        if (canvas.hasPointerCapture(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Some browsers release capture automatically.
      }
      if (allowPick && wasSingle && dragMode === 'orbit' && primaryButton === 0 && moved < 6) {
        pickPart(event);
      }
      if (activePointers.size === 0) {
        dragMode = null;
      } else if (activePointers.size === 1) {
        const remaining = Array.from(activePointers.values())[0];
        lastX = remaining.x;
        lastY = remaining.y;
        moved = 0;
        dragMode = 'orbit';
      }
    };

    const onPointerUp = (event: PointerEvent): void => finishPointer(event, true);
    const onPointerCancel = (event: PointerEvent): void => finishPointer(event, false);
    const onPointerLeave = (): void => clearHover();
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault();
      const factor = Math.exp(event.deltaY * 0.0012);
      spherical.radius = clamp(spherical.radius * factor, CAMERA_MIN_RADIUS, CAMERA_MAX_RADIUS);
      updateCamera();
    };
    const onContextMenu = (event: MouseEvent): void => event.preventDefault();

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.style.cursor = 'grab';

    let resizeObserver: ResizeObserver | null = null;
    const handleResize = (): void => {
      const nextWidth = container.clientWidth || 1;
      const nextHeight = container.clientHeight || 1;
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(nextWidth, nextHeight, false);
      labels.setSize(nextWidth, nextHeight);
    };
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);
    }
    window.addEventListener('resize', handleResize);
    updateCamera();

    let crankAngle = 0;
    const clock = new THREE.Clock();
    const zeroOffset = { x: 0, y: 0, z: 0 };
    let prevKeyState: KeyState = keyState;
    const animate = (): void => {
      handles.animationId = requestAnimationFrame(animate);
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      hood.rotation.z = THREE.MathUtils.damp(hood.rotation.z, handles.hoodTarget, 7, delta);
      leftDoor.rotation.y = THREE.MathUtils.damp(
        leftDoor.rotation.y,
        handles.leftDoorTarget,
        7,
        delta,
      );
      rightDoor.rotation.y = THREE.MathUtils.damp(
        rightDoor.rotation.y,
        handles.rightDoorTarget,
        7,
        delta,
      );
      trunk.rotation.z = THREE.MathUtils.damp(trunk.rotation.z, handles.trunkTarget, 7, delta);

      // Recompute the electrical solver only when its inputs change.
      const key = handles.keyState;
      const targetRpm =
        key === 'running'
          ? (750 + Math.min(100, Math.max(0, handles.throttlePct)) * 47.5) *
            (handles.vitzFault === 'faulty_coil_2' ? 0.97 : 1)
          : 0;
      const liveKey = `${key}|${handles.vitzFault}|${handles.throttlePct}|${Math.round(targetRpm / 50)}`;
      if (liveKey !== handles.electricalKey) {
        handles.electricalKey = liveKey;
        handles.electrical = computeElectricalSnapshot({
          keyState: key,
          fault: handles.vitzFault,
          throttlePct: handles.throttlePct,
          rpm: targetRpm,
        });
      }
      const snapshot = handles.electrical;
      const canRun = snapshot.canRun;
      const cranking = key === 'cranking';
      const crankingTurns = cranking && snapshot.starterCurrentA > 0;
      const running = key === 'running' && canRun && handles.engineRunning;

      if (running) {
        const degPerSec = 180 + (targetRpm / 5500) * 2880;
        crankAngle = (crankAngle + delta * degPerSec) % 720;
      } else if (crankingTurns) {
        crankAngle = (crankAngle + delta * 230) % 720;
      }
      crankGroup.rotation.x = (crankAngle * Math.PI) / 180;

      // Radiator fan ramps with the simulated fan command.
      const fanSpeed = handles.fanSpeedPct > 0 ? handles.fanSpeedPct / 100 : 0.06;
      fan.rotation.x += delta * fanSpeed * (running ? 24 : cranking ? 8 : 2);

      // Wheels and ventilated brake rotors spin when the simulated car is driving.
      if (running) {
        const spin = (2 + (targetRpm / 5500) * 16) * delta;
        for (const wheel of handles.wheelMeshes) wheel.rotation.z -= spin;
        for (const disc of handles.brakeDiscs) disc.rotation.z -= spin;
      }

      // Idle / high-RPM / misfire body shake.
      if (running) {
        const misfire = handles.vitzFault === 'faulty_coil_2';
        const amp = (misfire ? 0.0035 : 0.0011) + (targetRpm / 5500) * 0.0016;
        car.position.y = Math.sin(elapsed * (misfire ? 27 : 42)) * amp;
        car.rotation.z = Math.sin(elapsed * (misfire ? 19 : 31)) * amp * 0.35;
      } else {
        car.position.y = THREE.MathUtils.lerp(car.position.y, 0, 0.2);
        car.rotation.z = THREE.MathUtils.lerp(car.rotation.z, 0, 0.2);
      }

      if (handles.steering) {
        const steerTarget = running
          ? Math.sin(elapsed * 0.8) * 0.1 * (0.3 + handles.throttlePct / 100)
          : 0;
        handles.steering.rotation.z = THREE.MathUtils.damp(
          handles.steering.rotation.z,
          steerTarget,
          3,
          delta,
        );
      }

      const pistonOffset = handles.exploded ? explodeOffset('pistons') : zeroOffset;
      handles.pistons.forEach((piston, index) => {
        const base = piston.userData.basePosition as THREE.Vector3 | undefined;
        if (!base) return;
        const travel = running || crankingTurns ? pistonTravel(crankAngle, index) : 0.5;
        piston.position.set(
          base.x + pistonOffset.x,
          base.y - travel * 0.06 + pistonOffset.y,
          base.z + pistonOffset.z,
        );
      });
      const valveOffset = handles.exploded ? explodeOffset('valves') : zeroOffset;
      handles.valves.forEach((valve, index) => {
        const base = valve.userData.basePosition as THREE.Vector3 | undefined;
        if (!base) return;
        const cylinderIndex = Math.floor(index / 2);
        const kind = index % 2 === 0 ? 'intake' : 'exhaust';
        const lift = running || crankingTurns ? valveLift(crankAngle, cylinderIndex, kind) : 0;
        valve.position.set(
          base.x + valveOffset.x,
          base.y - lift * 0.032 + valveOffset.y,
          base.z + valveOffset.z,
        );
      });

      handles.engineAssembly.update({
        crankDeg: crankAngle,
        rpm: targetRpm,
        throttlePct: handles.throttlePct,
        elapsed,
        delta,
        engineRunning: running,
        cranking: crankingTurns,
        misfire: handles.vitzFault === 'faulty_coil_2',
        coil2Ok: snapshot.coil2Ok,
        canRun,
        cutaway: handles.sceneMode === 'cutaway',
        oilDraining: handles.oilDraining,
        coolantC: handles.coolantC,
        fanSpeedPct: handles.fanSpeedPct,
      });

      handles.harness.update(snapshot, elapsed, delta);

      handles.gaugeTimer -= delta;
      if (handles.gauge && handles.gaugeTimer <= 0) {
        handles.gaugeTimer = 0.1;
        handles.gauge.update({
          rpm: running ? targetRpm : 0,
          coolantC: handles.coolantC,
          batteryV: snapshot.batteryV,
          speedKph: running ? Math.round((targetRpm / 5500) * 92) : 0,
          fuelBar: running ? 3.6 : 3.8,
          checkEngine: handles.vitzFault !== 'healthy',
          batteryLamp:
            !snapshot.mainFuseOk ||
            !snapshot.groundOk ||
            handles.vitzFault === 'weak_battery' ||
            handles.vitzFault === 'alternator_overcharge',
          tempLamp: handles.coolantC >= 105,
        });
      }

      if (prevKeyState !== key) {
        prevKeyState = key;
        handles.audio.relayClick();
      }
      handles.audio.update({
        keyState: key,
        rpm: running ? targetRpm : 0,
        misfire: handles.vitzFault === 'faulty_coil_2',
        enabled: handles.audioEnabled,
      });

      const blink = handles.hazardOn
        ? Math.sin(elapsed * 10) > 0
          ? 2.3
          : 0.04
        : 0.04;
      for (const material of handles.indicatorMaterials) {
        material.emissiveIntensity = blink;
      }

      handles.labels.update(camera, {
        mode: handles.labelMode,
        system: handles.labelSystem,
        selectedPart: handles.selectedPartId,
        hoodOpen: handles.hoodTarget > 0.05,
      });
      renderer.render(scene, camera);
    };
    animate();

    const unlockAudio = (): void => audio.unlock();
    window.addEventListener('pointerdown', unlockAudio);

    return () => {
      disposed = true;
      cancelAnimationFrame(handles.animationId);
      sceneRef.current = null;
      window.removeEventListener('pointerdown', unlockAudio);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      labels.dispose();
      handles.audio.dispose();

      // Collect every GPU-backed resource reachable from the scene once.
      // Geometries, materials and textures are shared across meshes, helpers
      // and transient effects, so per-object or per-owner disposal would
      // double-dispose the same resources. Harness, engine-assembly and gauge
      // resources are all attached to the scene graph and covered here.
      const environmentMap = environment.envMap;
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      const textures = new Set<THREE.Texture>();
      if (flakeBump) textures.add(flakeBump);
      if (floorTexture) textures.add(floorTexture);
      if (contactTexture) textures.add(contactTexture);
      if (handles.gauge?.texture) textures.add(handles.gauge.texture);

      scene.traverse((object) => {
        const disposable = object as THREE.Object3D & {
          geometry?: THREE.BufferGeometry;
          material?: THREE.Material | THREE.Material[];
        };
        if (disposable.geometry instanceof THREE.BufferGeometry) geometries.add(disposable.geometry);
        if (Array.isArray(disposable.material)) {
          for (const material of disposable.material) {
            if (material instanceof THREE.Material) materials.add(material);
          }
        } else if (disposable.material instanceof THREE.Material) {
          materials.add(disposable.material);
        }
      });
      for (const material of materials) {
        for (const value of Object.values(material as unknown as Record<string, unknown>)) {
          if (value instanceof THREE.Texture && value !== environmentMap) textures.add(value);
        }
      }
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      for (const texture of textures) texture.dispose();

      // The studio environment map is referenced by scene.environment rather
      // than by a material, so clear and dispose it explicitly. Static LTC
      // lookup textures initialized by RectAreaLightUniformsLib are shared
      // globally by Three.js and intentionally left alive for remounts.
      scene.environment = null;
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (canvas.parentElement === container) container.removeChild(canvas);
    };
  }, []);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    const preset = CAMERA_VIEW_PRESETS[cameraView];
    handles.target.set(preset.target[0], preset.target[1], preset.target[2]);
    handles.camera.position.set(preset.position[0], preset.position[1], preset.position[2]);
    handles.spherical.setFromVector3(handles.camera.position.clone().sub(handles.target));
    handles.camera.lookAt(handles.target);
  }, [cameraView, resetCameraTrigger]);

  // Focus only when the trigger changes; selectedPart is intentionally read
  // from the render that requested the focus, not added as a dependency.
  useEffect(() => {
    if (focusCameraTrigger <= 0) return;
    const handles = sceneRef.current;
    if (!handles || !selectedPart) return;
    const goal = cameraFocusGoal(
      handles.partMeshes.get(selectedPart) ?? [],
      handles.camera.position,
      handles.target,
    );
    if (!goal) return;
    handles.target.set(goal.target[0], goal.target[1], goal.target[2]);
    handles.camera.position.set(goal.position[0], goal.position[1], goal.position[2]);
    handles.spherical.setFromVector3(handles.camera.position.clone().sub(handles.target));
    handles.camera.lookAt(handles.target);
  }, [focusCameraTrigger]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    handles.hoodTarget = openHood ? 0.9 : 0;
    handles.leftDoorTarget = openDoors ? 0.78 : 0;
    handles.rightDoorTarget = openDoors ? -0.78 : 0;
    handles.trunkTarget = openTrunk ? -0.82 : 0;
  }, [openHood, openDoors, openTrunk]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    handles.engineRunning = engineRunning;
  }, [engineRunning]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    const mode = sceneMode ?? (xray ? 'ghost' : 'normal');
    handles.sceneMode = mode;
    handles.xray = mode === 'ghost';
    const bodyOpacity = mode === 'ghost' ? 0.16 : mode === 'wire' ? 0.28 : 1;
    const bodyTransparent = bodyOpacity < 1;
    for (const material of handles.bodyMaterials) {
      material.transparent = bodyTransparent;
      material.opacity = bodyOpacity;
      material.depthWrite = !bodyTransparent;
      material.needsUpdate = true;
    }
    const glassOpacity = mode === 'ghost' ? 0.1 : mode === 'wire' ? 0.22 : 0.42;
    for (const material of handles.glassMaterials) {
      material.opacity = glassOpacity;
      material.depthWrite = false;
      material.needsUpdate = true;
    }
    const cutaway = mode === 'cutaway';
    for (const material of handles.cutawayMaterials) {
      material.transparent = cutaway;
      material.opacity = cutaway ? 0.22 : 1;
      material.depthWrite = !cutaway;
      material.needsUpdate = true;
    }
  }, [sceneMode, xray]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    handles.keyState = keyState;
    handles.audio.unlock();
  }, [keyState]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    handles.vitzFault = vitzFault;
  }, [vitzFault]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    handles.throttlePct = throttlePct;
  }, [throttlePct]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    handles.coolantC = coolantC;
    handles.fanSpeedPct = fanSpeedPct;
  }, [coolantC, fanSpeedPct]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    handles.oilDraining = oilDraining;
  }, [oilDraining]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    handles.audioEnabled = audioEnabled;
    handles.audio.setEnabled(audioEnabled);
  }, [audioEnabled]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    handles.exploded = exploded;
    for (const [partId, meshes] of handles.partMeshes) {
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
    for (const [partId, meshes] of handles.partMeshes) {
      const visible = isPartVisible(partId, removedParts, hiddenParts);
      for (const mesh of meshes) mesh.visible = visible;
    }
  }, [removedParts, hiddenParts]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    for (const meshes of handles.partMeshes.values()) {
      for (const mesh of meshes) setMeshEmissive(mesh, 0x000000, 0);
    }
    if (taskTargetPart) {
      const targets = handles.partMeshes.get(taskTargetPart) ?? [];
      for (const mesh of targets) setMeshEmissive(mesh, 0xf59e0b, 0.36);
    }
    if (selectedPart) {
      const selected = handles.partMeshes.get(selectedPart) ?? [];
      for (const mesh of selected) setMeshEmissive(mesh, 0x22d3ee, 0.62);
    }
    const selectionBoxTarget = selectedPart
      ? boundingBoxForObjects(handles.partMeshes.get(selectedPart) ?? [])
      : null;
    if (selectionBoxTarget && !selectionBoxTarget.isEmpty()) {
      handles.selectionBox.box.copy(selectionBoxTarget);
      handles.selectionBox.visible = true;
    } else {
      handles.selectionBox.visible = false;
    }
    handles.selectedPartId = selectedPart;
  }, [selectedPart, taskTargetPart]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (handles) handles.labelMode = labelMode;
  }, [labelMode]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (handles) handles.labelSystem = labelSystem;
  }, [labelSystem]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    if (handles.warningMaterial) {
      handles.warningMaterial.emissiveIntensity = warningOn ? 2.2 : 0.05;
    }
  }, [warningOn]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    handles.headlightsOn = headlightsOn;
    for (const material of handles.headlightMaterials) {
      material.emissiveIntensity = headlightsOn ? 2.5 : 0.02;
    }
    handles.headlightGlow.intensity = headlightsOn ? 6 : 0;
  }, [headlightsOn]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    handles.hazardOn = hazardOn;
    if (!hazardOn) {
      for (const material of handles.indicatorMaterials) material.emissiveIntensity = 0.04;
    }
  }, [hazardOn]);

  useEffect(() => {
    const handles = sceneRef.current;
    if (!handles) return;
    const setMarker = (marker: THREE.Mesh, partId: WorkshopPartId | null): void => {
      const anchor = partId ? PART_ANCHORS[partId] : undefined;
      marker.visible = Boolean(anchor);
      if (anchor) marker.position.fromArray(anchor);
    };
    setMarker(handles.markers.red, redProbe);
    setMarker(handles.markers.black, blackProbe);
  }, [redProbe, blackProbe]);

  return <div ref={containerRef} className="relative h-full w-full" data-testid="workshop-canvas" />;
}




