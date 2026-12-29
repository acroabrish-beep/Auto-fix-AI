import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { CorollaVehicleConfig } from '../corollaData';
import { getCorollaSystemForComponent } from '../corollaWorkshopData';
import {
  createCorollaBatteryTexture,
  createCorollaClusterTexture,
  createCorollaGearDisplayTexture,
  createCorollaPlateTexture,
  createCorollaValveCoverTexture,
  type CorollaGearDisplayTexture,
} from './corollaTextures';
import type { CorollaKeyState } from '../corollaSimulation';
import {
  COROLLA_HARNESS_BRANCHES,
  COROLLA_HARNESS_CONNECTORS,
  getCorollaHarnessBranch,
  getHarnessBranchIdsForComponent,
  type CorollaHarnessMode,
} from '../corollaHarness';
import { ENGINE_CYCLE_DEG, pistonTravel, valveLift } from '../../engineKinematics';

export const COROLLA_EDU_BODY_SHELL_ID = 'cor_edu_body_shell';

export type CorollaSceneViewMode = 'normal' | 'xray' | 'cutaway' | 'engineInternal' | 'exploded';

export interface CorollaSceneSimulationState {
  keyState: CorollaKeyState;
  rpm: number;
  throttlePct: number;
  gear: string;
  clutchPressed: boolean;
  drivingEnabled: boolean;
}

export interface CorollaBodyPanelState {
  hoodOpen: boolean;
  doorsOpen: boolean;
  trunkOpen: boolean;
}

export interface CorollaComponentBounds {
  center: [number, number, number];
  radius: number;
}

export interface CorollaProjectedLabel {
  x: number;
  y: number;
  visible: boolean;
  distance: number;
}

export interface CorollaSceneHandle {
  root: THREE.Group;
  selectableMeshes: THREE.Mesh[];
  updateConfig: (config: CorollaVehicleConfig) => void;
  highlightComponent: (componentId: string | null) => void;
  dispose: () => void;
  setViewMode: (mode: CorollaSceneViewMode) => void;
  setBodyState: (state: Partial<CorollaBodyPanelState>) => void;
  setHiddenComponents: (hidden: ReadonlySet<string>) => void;
  setSimulationState: (state: CorollaSceneSimulationState) => void;
  setHarnessMode: (mode: CorollaHarnessMode) => void;
  update: (deltaSeconds: number) => void;
  getComponentBounds: (componentId: string) => CorollaComponentBounds | null;
  projectLabel: (
    componentId: string,
    camera: THREE.Camera,
    width: number,
    height: number,
  ) => CorollaProjectedLabel | null;
  getLabelComponentIds: () => string[];
}

type Vec3Tuple = readonly [number, number, number];

interface AddMeshOptions {
  rot?: Vec3Tuple;
  parent?: THREE.Object3D;
  selectable?: boolean;
  bodyPanel?: boolean;
  engineCasing?: boolean;
  harnessWire?: boolean;
  explode?: boolean;
  name?: string;
}

interface BodyPanelMaterialEntry {
  material: THREE.MeshStandardMaterial;
  transparent: boolean;
  opacity: number;
  depthWrite: boolean;
}

type EngineCasingMaterialEntry = BodyPanelMaterialEntry;

interface HarnessWireMaterialEntry {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
}

interface ExplodeEntry {
  object: THREE.Object3D;
  base: THREE.Vector3;
  offset: THREE.Vector3;
}

interface PanelMotion {
  object: THREE.Object3D;
  axis: 'x' | 'y';
  closed: number;
  open: number;
  current: number;
  target: number;
}

type PanelKey = 'hood' | 'trunk' | 'doorFL' | 'doorFR' | 'doorRL' | 'doorRR';

function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        material.dispose();
      }
    }
  });
}

function makeRoundedGeometry(width: number, height: number, depth: number, radius = 0.04): RoundedBoxGeometry {
  const safeRadius = Math.max(0.005, Math.min(radius, Math.min(width, height, depth) / 2 - 0.001));
  return new RoundedBoxGeometry(width, height, depth, 3, safeRadius);
}

export function buildCorollaScene(config: CorollaVehicleConfig): CorollaSceneHandle {
  const root = new THREE.Group();
  root.name = 'corolla-2004-workshop-root';

  let activeParent: THREE.Object3D = root;

  const componentMeshes = new Map<string, THREE.Mesh[]>();
  const selectableMeshes: THREE.Mesh[] = [];
  const bodyPanelMeshes: THREE.Mesh[] = [];
  const bodyPanelEntries: BodyPanelMaterialEntry[] = [];
  const engineCasingEntries: EngineCasingMaterialEntry[] = [];
  const harnessWireEntries: HarnessWireMaterialEntry[] = [];
  const explodeEntries: ExplodeEntry[] = [];
  const hiddenComponents = new Set<string>();
  const panelMotions: Partial<Record<PanelKey, PanelMotion>> = {};
  const ownedTextures: THREE.Texture[] = [];
  const labelCenterCache = new Map<string, THREE.Vector3 | null>();

  let viewMode: CorollaSceneViewMode = 'normal';
  let harnessMode: CorollaHarnessMode = 'normal';
  let highlightedComponent: string | null = null;
  let bodyState: CorollaBodyPanelState = {
    hoodOpen: false,
    doorsOpen: false,
    trunkOpen: false,
  };
  let configuredTransmission = config.transmission;
  let simulationState: CorollaSceneSimulationState = {
    keyState: 'off',
    rpm: 0,
    throttlePct: 0,
    gear: config.transmission === 'A245E' ? 'P' : 'N',
    clutchPressed: false,
    drivingEnabled: false,
  };

  // Animated rotating/moving references populated while building engine bay, internals and interior.
  let crankGroup: THREE.Group | null = null;
  let intakeCamGroup: THREE.Group | null = null;
  let exhaustCamGroup: THREE.Group | null = null;
  let timingCrankSprocket: THREE.Group | null = null;
  let timingIntakeSprocket: THREE.Group | null = null;
  let timingExhaustSprocket: THREE.Group | null = null;
  let crankPulleyGroup: THREE.Group | null = null;
  let starterPinionGroup: THREE.Group | null = null;
  let starterPinionBaseX = -0.055;
  let internalsGroup: THREE.Group | null = null;
  let oilGroup: THREE.Group | null = null;
  let oilCurve: THREE.CatmullRomCurve3 | null = null;
  const oilDroplets: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  const pistonRigs: Array<{
    x: number;
    piston: THREE.Mesh;
    rod: THREE.Mesh;
    crankOffsetX: number;
    throwPhase: number;
    intakeValves: THREE.Group[];
    exhaustValves: THREE.Group[];
    cycleOffset: number;
  }> = [];
  let shifterLeverGroup: THREE.Group | null = null;
  let shifterBasePosition = new THREE.Vector3(0, 0.62, 0.2);
  let clutchPedalMesh: THREE.Mesh | null = null;
  let clutchPedalBaseRotX = 0.2;
  let engineGroupBaseY = -0.13;
  let crankAngle = 0;
  let oilPhase = 0;
  let starterEngagement = 0;
  let clutchAmount = 0;
  let vibrationPhase = 0;

  const valveCoverTexture = createCorollaValveCoverTexture();
  const batteryTexture = createCorollaBatteryTexture();
  const clusterTexture = createCorollaClusterTexture();
  const plateTexture = createCorollaPlateTexture();
  const gearDisplayTexture = createCorollaGearDisplayTexture();
  for (const texture of [valveCoverTexture, batteryTexture, clusterTexture, plateTexture, gearDisplayTexture?.texture ?? null]) {
    if (texture) ownedTextures.push(texture);
  }

  const standard = (
    color: number,
    options: Partial<THREE.MeshStandardMaterialParameters> = {},
  ): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.5,
      metalness: 0.2,
      ...options,
    });

  const glassMaterial = (): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({
      color: 0x1f3b57,
      metalness: 0.15,
      roughness: 0.08,
      transparent: true,
      opacity: 0.54,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

  const chrome = (): THREE.MeshStandardMaterial =>
    standard(0xd7dee6, { metalness: 0.85, roughness: 0.18 });

  const rubber = (): THREE.MeshStandardMaterial =>
    standard(0x0b0f14, { metalness: 0.05, roughness: 0.92 });

  const bodyPaint = (): THREE.MeshStandardMaterial =>
    standard(0xb8c5cf, { metalness: 0.55, roughness: 0.3 });

  const paintBodyPanel = (
    geometry: THREE.BufferGeometry,
    componentId: string,
    pos: Vec3Tuple,
    options: AddMeshOptions & { material?: THREE.MeshStandardMaterial } = {},
  ): THREE.Mesh => {
    const material = options.material ?? bodyPaint();
    return addMesh(geometry, material, componentId, pos, {
      selectable: true,
      bodyPanel: true,
      explode: false,
      ...options,
    });
  };

  const addExplodeEntry = (object: THREE.Object3D, offset: Vec3Tuple): void => {
    explodeEntries.push({
      object,
      base: object.position.clone(),
      offset: new THREE.Vector3(offset[0], offset[1], offset[2]),
    });
  };

  const explodeOffsetFor = (componentId: string, pos: THREE.Vector3): Vec3Tuple => {
    const system = getCorollaSystemForComponent(componentId);
    const side = pos.x >= 0 ? 1 : -1;
    switch (system) {
      case 'engine':
        return [0, 0.34, 0.1];
      case 'air_intake':
        return [-0.3, 0.3, -0.18];
      case 'cooling':
        return [0, 0.08, 0.46];
      case 'lubrication':
        return [0.32, -0.04, 0.18];
      case 'electrical':
        return [0, 0.42, -0.06];
      case 'transmission':
        return [-0.34, 0.08, 0];
      case 'brakes':
        return [side * 0.32, -0.02, pos.z >= 0 ? 0.18 : -0.18];
      case 'suspension':
        return [side * 0.22, -0.02, pos.z >= 0 ? 0.1 : -0.1];
      case 'interior':
        return [0, 0.18, 0.05];
      case 'body':
        return [side * 0.34, 0, 0];
      default:
        return [0, 0, 0];
    }
  };

  const registerMesh = (
    mesh: THREE.Mesh,
    componentId: string,
    options: AddMeshOptions = {},
  ): THREE.Mesh => {
    const selectable = componentId.length > 0 && (options.selectable ?? true);
    mesh.userData.componentId = componentId;
    mesh.userData.selectable = selectable;
    if (options.name) mesh.name = options.name;

    if (componentId) {
      const list = componentMeshes.get(componentId) ?? [];
      list.push(mesh);
      componentMeshes.set(componentId, list);
    }

    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (material instanceof THREE.MeshStandardMaterial) {
      mesh.userData.baseEmissive = material.emissive.getHex();
      mesh.userData.baseEmissiveIntensity = material.emissiveIntensity;
    }

    if (options.bodyPanel) {
      mesh.userData.bodyPanel = true;
      bodyPanelMeshes.push(mesh);
      if (material instanceof THREE.MeshStandardMaterial) {
        const entry: BodyPanelMaterialEntry = {
          material,
          transparent: material.transparent,
          opacity: material.opacity,
          depthWrite: material.depthWrite,
        };
        bodyPanelEntries.push(entry);
        mesh.userData.bodyPanelEntry = entry;
      }
    }

    if (options.engineCasing) {
      mesh.userData.engineCasing = true;
      if (material instanceof THREE.MeshStandardMaterial) {
        const entry: EngineCasingMaterialEntry = {
          material,
          transparent: material.transparent,
          opacity: material.opacity,
          depthWrite: material.depthWrite,
        };
        engineCasingEntries.push(entry);
        mesh.userData.engineCasingEntry = entry;
      }
    }

    if (options.harnessWire) {
      mesh.userData.harnessWire = true;
      if (material instanceof THREE.MeshStandardMaterial) {
        harnessWireEntries.push({ mesh, material });
      }
    }

    const parent = options.parent ?? activeParent;
    if (
      componentId &&
      options.bodyPanel !== true &&
      componentId !== COROLLA_EDU_BODY_SHELL_ID &&
      options.explode !== false
    ) {
      addExplodeEntry(mesh, explodeOffsetFor(componentId, mesh.position));
    }

    parent.add(mesh);
    return mesh;
  };

  const addMesh = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    componentId: string,
    pos: Vec3Tuple,
    options: AddMeshOptions = {},
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(pos[0], pos[1], pos[2]);
    if (options.rot) mesh.rotation.set(options.rot[0], options.rot[1], options.rot[2]);
    return registerMesh(mesh, componentId, options);
  };

  const addRounded = (
    width: number,
    height: number,
    depth: number,
    radius: number,
    material: THREE.Material,
    componentId: string,
    pos: Vec3Tuple,
    options: AddMeshOptions = {},
  ): THREE.Mesh => addMesh(makeRoundedGeometry(width, height, depth, radius), material, componentId, pos, options);

  const addBox = (
    width: number,
    height: number,
    depth: number,
    material: THREE.Material,
    componentId: string,
    pos: Vec3Tuple,
    options: AddMeshOptions = {},
  ): THREE.Mesh => addMesh(new THREE.BoxGeometry(width, height, depth), material, componentId, pos, options);

  const addCylinder = (
    radiusTop: number,
    radiusBottom: number,
    height: number,
    material: THREE.Material,
    componentId: string,
    pos: Vec3Tuple,
    options: AddMeshOptions = {},
    radialSegments = 20,
  ): THREE.Mesh =>
    addMesh(
      new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments),
      material,
      componentId,
      pos,
      options,
    );

  const addSphere = (
    radius: number,
    material: THREE.Material,
    componentId: string,
    pos: Vec3Tuple,
    options: AddMeshOptions = {},
  ): THREE.Mesh => addMesh(new THREE.SphereGeometry(radius, 18, 12), material, componentId, pos, options);

  const addTorus = (
    radius: number,
    tube: number,
    material: THREE.Material,
    componentId: string,
    pos: Vec3Tuple,
    options: AddMeshOptions = {},
  ): THREE.Mesh => addMesh(new THREE.TorusGeometry(radius, tube, 10, 28), material, componentId, pos, options);

  const addTube = (
    points: readonly Vec3Tuple[],
    radius: number,
    material: THREE.Material,
    componentId: string,
    options: AddMeshOptions = {},
    tubularSegments = 24,
  ): THREE.Mesh => {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    return addMesh(
      new THREE.TubeGeometry(curve, tubularSegments, radius, 8, false),
      material,
      componentId,
      [0, 0, 0],
      options,
    );
  };

  const addQuad = (
    points: readonly [Vec3Tuple, Vec3Tuple, Vec3Tuple, Vec3Tuple],
    material: THREE.Material,
    componentId: string,
    options: AddMeshOptions = {},
  ): THREE.Mesh => {
    const flat = points.flatMap((p) => [p[0], p[1], p[2]]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.computeVertexNormals();
    return addMesh(geometry, material, componentId, [0, 0, 0], options);
  };

  const addPlane = (
    width: number,
    height: number,
    material: THREE.Material,
    componentId: string,
    pos: Vec3Tuple,
    options: AddMeshOptions = {},
  ): THREE.Mesh => addMesh(new THREE.PlaneGeometry(width, height), material, componentId, pos, options);

  const createCoilSpringGeometry = (radius: number, height: number, turns: number): THREE.TubeGeometry => {
    const points: THREE.Vector3[] = [];
    const steps = turns * 14;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const angle = t * Math.PI * 2 * turns;
      points.push(
        new THREE.Vector3(Math.cos(angle) * radius, -height / 2 + t * height, Math.sin(angle) * radius),
      );
    }
    const curve = new THREE.CatmullRomCurve3(points);
    return new THREE.TubeGeometry(curve, steps * 2, 0.011, 5, false);
  };

  const unregisterMesh = (mesh: THREE.Mesh): void => {
    const componentId = typeof mesh.userData.componentId === 'string' ? mesh.userData.componentId : '';
    if (componentId) {
      const list = componentMeshes.get(componentId);
      if (list) {
        const next = list.filter((item) => item !== mesh);
        if (next.length === 0) componentMeshes.delete(componentId);
        else componentMeshes.set(componentId, next);
      }
    }
    const bodyIndex = bodyPanelMeshes.indexOf(mesh);
    if (bodyIndex >= 0) bodyPanelMeshes.splice(bodyIndex, 1);
    const bodyEntry = mesh.userData.bodyPanelEntry as BodyPanelMaterialEntry | undefined;
    if (bodyEntry) {
      const entryIndex = bodyPanelEntries.indexOf(bodyEntry);
      if (entryIndex >= 0) bodyPanelEntries.splice(entryIndex, 1);
    }
    const casingEntry = mesh.userData.engineCasingEntry as EngineCasingMaterialEntry | undefined;
    if (casingEntry) {
      const entryIndex = engineCasingEntries.indexOf(casingEntry);
      if (entryIndex >= 0) engineCasingEntries.splice(entryIndex, 1);
    }
    for (let i = harnessWireEntries.length - 1; i >= 0; i -= 1) {
      if (harnessWireEntries[i].mesh === mesh) harnessWireEntries.splice(i, 1);
    }
    for (let i = explodeEntries.length - 1; i >= 0; i -= 1) {
      if (explodeEntries[i].object === mesh) explodeEntries.splice(i, 1);
    }
  };

  const clearGroup = (group: THREE.Group): void => {
    const meshes: THREE.Mesh[] = [];
    group.traverse((child) => {
      if (child instanceof THREE.Mesh) meshes.push(child);
    });
    for (const mesh of meshes) unregisterMesh(mesh);
    disposeObject3D(group);
    group.clear();
  };

  const isEffectivelyVisible = (object: THREE.Object3D): boolean => {
    let current: THREE.Object3D | null = object;
    while (current) {
      if (!current.visible) return false;
      current = current.parent;
    }
    return true;
  };

  const invalidateLabelCache = (): void => {
    labelCenterCache.clear();
  };

  const ENGINE_INTERNAL_OCCLUDERS = new Set([
    'cor_ign_coils',
    'cor_fuel_injectors',
    'cor_exhaust_manifold',
    'cor_intake_manifold',
    'cor_air_filter_box',
    'cor_sensor_ckp',
    'cor_sensor_cmp',
    'cor_sensor_ect',
    'cor_sensor_maf',
    'cor_sensor_tps',
    'cor_sensor_knock',
    'cor_sensor_o2_up',
    'cor_sensor_o2_down',
    'cor_harness_ignition',
    'cor_harness_injector',
    'cor_harness_sensor',
  ]);

  const isHarnessComponentId = (componentId: string): boolean =>
    componentId.startsWith('cor_harness_') || componentId.startsWith('cor_conn_');

  const applyVisibilityAndAppearance = (): void => {
    const cutawayLike = viewMode === 'cutaway' || viewMode === 'engineInternal';
    const xray = viewMode === 'xray';
    const engineInternal = viewMode === 'engineInternal';
    const exploded = viewMode === 'exploded';
    const overlayHarness = harnessMode !== 'normal';
    const hideBodyShell = hiddenComponents.has(COROLLA_EDU_BODY_SHELL_ID);

    for (const [componentId, meshes] of componentMeshes.entries()) {
      const hidden = hiddenComponents.has(componentId);
      const harnessComponent = isHarnessComponentId(componentId);
      // In pure Internal mechanism view, occluding ancillaries are hidden so the
      // internals are readable. When X-ray/Overlay harness mode is active, keep
      // those components visible so harness branches, connectors and sensors can
      // still be selected in 3D for synchronization.
      const occluderHidden =
        engineInternal && !overlayHarness && ENGINE_INTERNAL_OCCLUDERS.has(componentId);
      const harnessHiddenInInternal = engineInternal && harnessComponent && !overlayHarness;
      for (const mesh of meshes) {
        const isBody = Boolean(mesh.userData.bodyPanel);
        const isCasing = Boolean(mesh.userData.engineCasing);
        let visible = !hidden && !(isBody && (cutawayLike || hideBodyShell));
        if (isCasing && engineInternal) visible = false;
        if (occluderHidden || harnessHiddenInInternal) visible = false;
        mesh.visible = visible;

        const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        if (harnessComponent && material instanceof THREE.MeshStandardMaterial) {
          material.depthTest = !overlayHarness;
          material.needsUpdate = true;
          mesh.renderOrder = overlayHarness ? 40 : 0;
        }
      }
    }

    for (const mesh of bodyPanelMeshes) {
      if (cutawayLike || hideBodyShell) mesh.visible = false;
    }

    for (const entry of bodyPanelEntries) {
      entry.material.transparent = xray ? true : entry.transparent;
      entry.material.opacity = xray ? Math.min(entry.opacity, 0.2) : entry.opacity;
      entry.material.depthWrite = xray ? false : entry.depthWrite;
      entry.material.needsUpdate = true;
    }

    for (const entry of engineCasingEntries) {
      const forceTransparent = xray || viewMode === 'cutaway' || exploded;
      const targetOpacity = xray
        ? Math.min(entry.opacity, 0.18)
        : viewMode === 'cutaway'
          ? Math.min(entry.opacity, 0.22)
          : exploded
            ? Math.min(entry.opacity, 0.42)
            : entry.opacity;
      entry.material.transparent = forceTransparent ? true : entry.transparent;
      entry.material.opacity = targetOpacity;
      entry.material.depthWrite = forceTransparent ? false : entry.depthWrite;
      entry.material.needsUpdate = true;
    }

    for (const { mesh, material } of harnessWireEntries) {
      material.depthTest = !overlayHarness;
      material.needsUpdate = true;
      mesh.renderOrder = overlayHarness ? 41 : 0;
    }

    const showInternals = viewMode !== 'normal' && !hiddenComponents.has('cor_eng_1zzfe');
    if (internalsGroup) internalsGroup.visible = showInternals;
    if (oilGroup) {
      oilGroup.visible =
        showInternals &&
        (simulationState.keyState === 'running' || simulationState.keyState === 'cranking');
    }

    selectableMeshes.length = 0;
    root.traverse((child) => {
      if (
        child instanceof THREE.Mesh &&
        child.userData.selectable === true &&
        typeof child.userData.componentId === 'string' &&
        child.userData.componentId.length > 0 &&
        isEffectivelyVisible(child)
      ) {
        selectableMeshes.push(child);
      }
    });

    invalidateLabelCache();
  };

  const highlightComponent = (componentId: string | null): void => {
    highlightedComponent = componentId;
    const relatedHarnessBranchIds = new Set(
      componentId ? getHarnessBranchIdsForComponent(componentId) : [],
    );
    for (const [id, meshes] of componentMeshes.entries()) {
      const isHighlighted = componentId !== null && id === componentId;
      const isRelatedBranch =
        componentId !== null && !isHighlighted && id.startsWith('cor_harness_') && relatedHarnessBranchIds.has(id);
      const bodyShellHighlight = isHighlighted && id === COROLLA_EDU_BODY_SHELL_ID;
      for (const mesh of meshes) {
        const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        if (material instanceof THREE.MeshStandardMaterial) {
          const baseEmissive = typeof mesh.userData.baseEmissive === 'number' ? mesh.userData.baseEmissive : 0x000000;
          const baseIntensity =
            typeof mesh.userData.baseEmissiveIntensity === 'number' ? mesh.userData.baseEmissiveIntensity : 0;
          if (isHighlighted) {
            material.emissive.setHex(0x38bdf8);
            material.emissiveIntensity = bodyShellHighlight ? 0.08 : 0.85;
          } else if (isRelatedBranch) {
            material.emissive.setHex(0xf59e0b);
            material.emissiveIntensity = 0.8;
          } else {
            material.emissive.setHex(baseEmissive);
            material.emissiveIntensity = baseIntensity;
          }
        }
      }
    }
  };

  const setPanelMotion = (
    key: PanelKey,
    object: THREE.Object3D,
    axis: 'x' | 'y',
    closed: number,
    open: number,
  ): void => {
    object.rotation[axis] = closed;
    panelMotions[key] = { object, axis, closed, open, current: closed, target: closed };
  };

  const setBodyState = (state: Partial<CorollaBodyPanelState>): void => {
    bodyState = { ...bodyState, ...state };
    const desired: Record<PanelKey, boolean> = {
      hood: bodyState.hoodOpen,
      trunk: bodyState.trunkOpen,
      doorFL: bodyState.doorsOpen,
      doorFR: bodyState.doorsOpen,
      doorRL: bodyState.doorsOpen,
      doorRR: bodyState.doorsOpen,
    };
    for (const key of Object.keys(desired) as PanelKey[]) {
      const motion = panelMotions[key];
      if (motion) motion.target = desired[key] ? motion.open : motion.closed;
    }
    invalidateLabelCache();
  };

  const upAxis = new THREE.Vector3(0, 1, 0);
  const rodDirection = new THREE.Vector3();
  const manualGearOffsets: Readonly<Record<string, readonly [number, number]>> = {
    N: [0, 0],
    '1': [-0.045, 0.055],
    '2': [-0.045, -0.055],
    '3': [0, 0.055],
    '4': [0, -0.055],
    '5': [0.045, 0.055],
    R: [0.045, -0.055],
  };
  const autoGearOffsets: Readonly<Record<string, readonly [number, number]>> = {
    P: [0, 0.075],
    R: [0, 0.04],
    N: [0, 0],
    D: [0, -0.04],
    '2': [-0.02, -0.075],
    L: [-0.02, -0.105],
  };

  const shortStateLabel = (state: CorollaKeyState): string => {
    switch (state) {
      case 'off':
        return 'OFF';
      case 'ignition_on':
        return 'IGN ON';
      case 'cranking':
        return 'CRANK';
      case 'running':
        return 'RUN';
      case 'stalled':
        return 'STALL';
    }
  };

  const applyMechanismPose = (): void => {
    if (crankGroup) crankGroup.rotation.x = crankAngle;
    if (intakeCamGroup) intakeCamGroup.rotation.x = crankAngle * 0.5;
    if (exhaustCamGroup) exhaustCamGroup.rotation.x = crankAngle * 0.5 + 0.08;
    if (timingCrankSprocket) timingCrankSprocket.rotation.x = crankAngle;
    if (timingIntakeSprocket) timingIntakeSprocket.rotation.x = crankAngle * 0.5;
    if (timingExhaustSprocket) timingExhaustSprocket.rotation.x = crankAngle * 0.5 + 0.08;
    if (crankPulleyGroup) crankPulleyGroup.rotation.z = crankAngle * 1.15;

    const crankCenterY = 0.49;
    const crankCenterZ = 1.37;
    const crankRadius = 0.055;
    const rodLength = 0.14;
    for (const rig of pistonRigs) {
      const localY = crankRadius * Math.sin(rig.throwPhase);
      const localZ = crankRadius * Math.cos(rig.throwPhase);
      const cosA = Math.cos(crankAngle);
      const sinA = Math.sin(crankAngle);
      const pinY = crankCenterY + localY * cosA - localZ * sinA;
      const pinZ = crankCenterZ + localY * sinA + localZ * cosA;
      const dz = pinZ - crankCenterZ;
      const underRoot = Math.max(0, rodLength * rodLength - dz * dz);
      const wristY = pinY + Math.sqrt(underRoot);
      rig.piston.position.set(rig.x, wristY, crankCenterZ);
      rig.rod.position.set(rig.x, (pinY + wristY) / 2, (pinZ + crankCenterZ) / 2);
      rodDirection.set(0, wristY - pinY, crankCenterZ - pinZ);
      const distance = Math.max(0.02, rodDirection.length());
      rodDirection.normalize();
      rig.rod.scale.set(1, distance, 1);
      rig.rod.quaternion.setFromUnitVectors(upAxis, rodDirection);

      const cycle = ((crankAngle + rig.cycleOffset) % (Math.PI * 4) + Math.PI * 4) % (Math.PI * 4);
      const intakeLift = cycle <= Math.PI ? Math.sin(cycle) * 0.024 : 0;
      const exhaustLift = cycle >= Math.PI * 3 ? -Math.sin(cycle) * 0.024 : 0;
      for (const valve of rig.intakeValves) {
        const baseY = typeof valve.userData.baseY === 'number' ? valve.userData.baseY : 0.75;
        valve.position.y = baseY - Math.max(0, intakeLift);
      }
      for (const valve of rig.exhaustValves) {
        const baseY = typeof valve.userData.baseY === 'number' ? valve.userData.baseY : 0.75;
        valve.position.y = baseY - Math.max(0, exhaustLift);
      }
    }

    if (shifterLeverGroup) {
      const offsets =
        configuredTransmission === 'C59'
          ? manualGearOffsets[simulationState.gear] ?? manualGearOffsets.N
          : autoGearOffsets[simulationState.gear] ?? autoGearOffsets.N;
      shifterLeverGroup.position.set(
        shifterBasePosition.x + offsets[0],
        shifterBasePosition.y,
        shifterBasePosition.z + offsets[1],
      );
    }
  };

  const updateMechanism = (deltaSeconds: number): void => {
    const state = simulationState;
    const running = state.keyState === 'running';
    const cranking = state.keyState === 'cranking';
    const rpm = running || cranking ? Math.max(0, state.rpm) : 0;
    // Convert RPM to crank angle delta (degrees per frame).
    // One full cycle = 720 deg at 60 RPM = 12 deg/sec; scale linearly.
    const crankDegPerFrame = rpm > 0 ? (rpm / 60) * 12 * deltaSeconds : 0;
    crankAngle = (crankAngle + crankDegPerFrame) % ENGINE_CYCLE_DEG;

    // Oil phase also driven by crank angle.
    oilPhase = (oilPhase + deltaSeconds * (rpm / 750) * 0.42) % ENGINE_CYCLE_DEG;

    // Starter engagement: pinion extends during cranking, retracts otherwise.
    const starterTarget = cranking ? 1 : 0;
    starterEngagement += (starterTarget - starterEngagement) * Math.min(1, deltaSeconds * 12);
    if (starterPinionGroup) {
      starterPinionGroup.position.x = starterPinionBaseX + starterEngagement * 0.045;
      if (cranking) starterPinionGroup.rotation.x += deltaSeconds * 26;
    }

    // Clutch pedal position (C59 only).
    const clutchTarget = state.clutchPressed && configuredTransmission === 'C59' ? 1 : 0;
    clutchAmount += (clutchTarget - clutchAmount) * Math.min(1, deltaSeconds * 12);
    if (clutchPedalMesh) {
      clutchPedalMesh.rotation.x = clutchPedalBaseRotX + clutchAmount * 0.4;
    }

    // ---- Piston & rod animation using educational kinematics ----
    // For each cylinder, compute piston position and connecting-rod angle
    // from the crank angle. The existing pistonRigs array stores per-cylinder
    // state (piston mesh, rod mesh, valve groups, etc.).
    for (const rig of pistonRigs) {
      // Crank angle for this rod throw phase.
      const rigCrankAngle = crankAngle + rig.throwPhase;

      // Piston travel: 0 at TDC, 1 at BDC, using educational approximation.
      const travel = pistonTravel(rigCrankAngle, rig.x > 0 ? 1 : 1); // simplified cylinder index
      // Position piston along Y axis between bottom and top of cylinder.
      const pistonY = 0.61 + travel * 0.08; // 0.08 is approx stroke height
      rig.piston.position.set(rig.x, pistonY, 1.37);

      // Connecting rod: update scale/pose to reflect piston position.
      const pinZ = 0.055 * Math.cos((rigCrankAngle * Math.PI) / 180);
      const pinY = 0.055 * Math.sin((rigCrankAngle * Math.PI) / 180);
      const wristY = 0.49 + travel * 0.08;
      const rodMidY = (pinY + wristY) / 2;
      const rodMidZ = (pinZ + 1.37) / 2;
      const rodDz = 1.37 - wristY;
      const rodLength = Math.max(0.02, Math.sqrt(Math.pow(rodDz, 2) + Math.pow(pinY - wristY, 2)));
      rig.rod.position.set(rig.x, rodMidY, rodMidZ);
      rig.rod.scale.set(1, rodLength, 1);

      // Valve lift using educational sine-based lift profile.
      const intakeLift = valveLift(rigCrankAngle, 1, 'intake') * 0.024;
      const exhaustLift = valveLift(rigCrankAngle, 1, 'exhaust') * 0.024;
      for (const valve of rig.intakeValves) {
        const baseY = typeof valve.userData.baseY === 'number' ? valve.userData.baseY : 0.75;
        valve.position.y = baseY - Math.max(0, intakeLift);
      }
      for (const valve of rig.exhaustValves) {
        const baseY = typeof valve.userData.baseY === 'number' ? valve.userData.baseY : 0.75;
        valve.position.y = baseY - Math.max(0, exhaustLift);
      }
    }

    // ---- Starter pinion engagement already handled above ----

    // ---- Vibration and engine group position ----
    if (running || cranking) {
      vibrationPhase += deltaSeconds * Math.max(2, (rpm / 60) * Math.PI * 2 * 0.18);
      engineGroup.position.y = engineGroupBaseY + Math.sin(vibrationPhase) * (running ? 0.0022 : 0.0012);
    } else {
      engineGroup.position.y = engineGroupBaseY;
    }

    // ---- Oil droplets circulation ----
    if (oilGroup) {
      oilGroup.visible = Boolean(internalsGroup?.visible) && (running || cranking);
      if (oilCurve) {
        for (const droplet of oilDroplets) {
          const t = (oilPhase + droplet.phase) % 1;
          const point = oilCurve.getPointAt(t);
          droplet.mesh.position.set(point.x, point.y, point.z);
        }
      }
    }

    applyMechanismPose();
  };

  const setSimulationState = (state: CorollaSceneSimulationState): void => {
    simulationState = { ...state };
    gearDisplayTexture?.update(state.gear, shortStateLabel(state.keyState), state.clutchPressed);
    updateMechanism(0);
  };

  const setHarnessMode = (mode: CorollaHarnessMode): void => {
    harnessMode = mode;
    applyVisibilityAndAppearance();
  };

  const update = (deltaSeconds: number): void => {
    const dt = Math.max(0, Math.min(deltaSeconds, 0.1));
    let moved = false;
    for (const motion of Object.values(panelMotions)) {
      if (!motion) continue;
      const diff = motion.target - motion.current;
      if (Math.abs(diff) < 0.001) continue;
      const maxStep = 3.4 * dt;
      motion.current += Math.tanh(diff * 6) * maxStep;
      if (Math.abs(motion.target - motion.current) < 0.002) motion.current = motion.target;
      motion.object.rotation[motion.axis] = motion.current;
      moved = true;
    }
    updateMechanism(dt);
    if (moved) invalidateLabelCache();
  };

  const setViewMode = (mode: CorollaSceneViewMode): void => {
    viewMode = mode;
    const exploded = mode === 'exploded';
    for (const entry of explodeEntries) {
      entry.object.position.copy(entry.base);
      if (exploded) entry.object.position.add(entry.offset);
    }
    applyVisibilityAndAppearance();
  };

  const getComponentBounds = (componentId: string): CorollaComponentBounds | null => {
    const meshes = componentMeshes.get(componentId);
    if (!meshes || meshes.length === 0) return null;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    let hasVisible = false;
    for (const mesh of meshes) {
      if (!isEffectivelyVisible(mesh)) continue;
      box.expandByObject(mesh);
      hasVisible = true;
    }
    if (!hasVisible) {
      for (const mesh of meshes) box.expandByObject(mesh);
    }
    if (box.isEmpty()) return null;
    const center = box.getCenter(new THREE.Vector3());
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    return {
      center: [center.x, center.y, center.z],
      radius: Math.max(sphere.radius, 0.22),
    };
  };

  const getLabelCenter = (componentId: string): THREE.Vector3 | null => {
    if (labelCenterCache.has(componentId)) {
      return labelCenterCache.get(componentId) ?? null;
    }
    const bounds = getComponentBounds(componentId);
    if (!bounds) {
      labelCenterCache.set(componentId, null);
      return null;
    }
    const center = new THREE.Vector3(bounds.center[0], bounds.center[1], bounds.center[2]);
    labelCenterCache.set(componentId, center);
    return center;
  };

  const projectLabel = (
    componentId: string,
    camera: THREE.Camera,
    width: number,
    height: number,
  ): CorollaProjectedLabel | null => {
    const center = getLabelCenter(componentId);
    if (!center || width <= 0 || height <= 0) return null;
    const projected = center.clone().project(camera);
    const x = (projected.x * 0.5 + 0.5) * width;
    const y = (-projected.y * 0.5 + 0.5) * height;
    const distance = camera.position.distanceTo(center);
    const visible = projected.z > -1 && projected.z < 1 && x > -40 && x < width + 40 && y > -30 && y < height + 30;
    return { x, y, visible, distance };
  };

  // ---------------------------------------------------------------------------
  // Groups and floor
  // ---------------------------------------------------------------------------
  const bodyPanelsGroup = new THREE.Group();
  bodyPanelsGroup.name = 'corolla-2004-body-panels';
  const chassisGroup = new THREE.Group();
  chassisGroup.name = 'corolla-2004-chassis-underbody';
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'corolla-2004-educational-interior';
  const engineGroup = new THREE.Group();
  engineGroup.name = 'corolla-2004-engine-bay';
  const equipmentGroup = new THREE.Group();
  equipmentGroup.name = 'corolla-2004-equipment';
  const wheelGroup = new THREE.Group();
  wheelGroup.name = 'corolla-2004-wheels';
  const transaxleGroup = new THREE.Group();
  transaxleGroup.name = 'corolla-2004-transaxle';
  const configInteriorGroup = new THREE.Group();
  configInteriorGroup.name = 'corolla-2004-config-interior';
  interiorGroup.add(configInteriorGroup);

  // Keep the educational engine-bay assembly below the closed hood line.
  engineGroup.position.y = -0.13;

  root.add(
    bodyPanelsGroup,
    chassisGroup,
    interiorGroup,
    engineGroup,
    equipmentGroup,
    wheelGroup,
    transaxleGroup,
  );

  // Studio floor (FrontSide only so the undercarriage camera can look upward).
  activeParent = root;
  const floorMaterial = standard(0x0d1826, { roughness: 0.94, metalness: 0.05 });
  addMesh(
    new THREE.CircleGeometry(4.6, 48),
    floorMaterial,
    '',
    [0, 0, 0],
    { rot: [-Math.PI / 2, 0, 0], selectable: false },
  );

  // ---------------------------------------------------------------------------
  // Sedan exterior body — E120/ZZE130 proportions (+Z is vehicle front)
  // ---------------------------------------------------------------------------
  activeParent = bodyPanelsGroup;
  const bodyId = COROLLA_EDU_BODY_SHELL_ID;

  // Structural floor / rockers under the body panels.
  activeParent = chassisGroup;
  addRounded(1.5, 0.1, 4.1, 0.035, standard(0x1b2430, { roughness: 0.85 }), '', [0, 0.3, 0], {
    selectable: false,
    explode: false,
  });
  addBox(0.1, 0.16, 4.15, standard(0x111827, { roughness: 0.8 }), '', [0.78, 0.35, 0], {
    selectable: false,
    explode: false,
  });
  addBox(0.1, 0.16, 4.15, standard(0x111827, { roughness: 0.8 }), '', [-0.78, 0.35, 0], {
    selectable: false,
    explode: false,
  });

  activeParent = bodyPanelsGroup;

  // Front and rear bumper covers.
  paintBodyPanel(makeRoundedGeometry(1.68, 0.36, 0.28, 0.09), bodyId, [0, 0.53, 2.14]);
  // Painted front header closes the gap between the bumper cover and hood line.
  paintBodyPanel(makeRoundedGeometry(1.58, 0.2, 0.12, 0.035), bodyId, [0, 0.8, 2.09], {
    selectable: false,
    bodyPanel: true,
    explode: false,
  });
  addBox(
    1.35,
    0.14,
    0.06,
    rubber(),
    bodyId,
    [0, 0.4, 2.285],
    { selectable: false, bodyPanel: true, explode: false },
  );
  paintBodyPanel(makeRoundedGeometry(1.68, 0.36, 0.28, 0.09), bodyId, [0, 0.55, -2.14]);
  addBox(
    1.25,
    0.12,
    0.06,
    rubber(),
    bodyId,
    [0, 0.4, -2.285],
    { selectable: false, bodyPanel: true, explode: false },
  );

  // Front fenders and rear quarters (body-colored side panels).
  for (const side of [-1, 1]) {
    paintBodyPanel(makeRoundedGeometry(0.075, 0.55, 1.2, 0.035), bodyId, [side * 0.815, 0.64, 1.43]);
    paintBodyPanel(makeRoundedGeometry(0.075, 0.57, 1.02, 0.035), bodyId, [side * 0.815, 0.65, -1.52]);
    // Wheel arch trim rings.
    addTorus(
      0.36,
      0.036,
      rubber(),
      bodyId,
      [side * 0.855, 0.31, 1.3],
      { rot: [0, Math.PI / 2, 0], selectable: false, bodyPanel: true, explode: false },
    );
    addTorus(
      0.36,
      0.036,
      rubber(),
      bodyId,
      [side * 0.855, 0.31, -1.3],
      { rot: [0, Math.PI / 2, 0], selectable: false, bodyPanel: true, explode: false },
    );
    // Lower sill trim.
    addBox(
      0.06,
      0.11,
      1.55,
      rubber(),
      bodyId,
      [side * 0.825, 0.34, 0.12],
      { selectable: false, bodyPanel: true, explode: false },
    );
  }

  // Front fascia: upper grille, chrome bar, lower intake and swept headlamps.
  addRounded(
    0.82,
    0.17,
    0.06,
    0.025,
    standard(0x0a0f16, { roughness: 0.55 }),
    bodyId,
    [0, 0.7, 2.275],
    { selectable: false, bodyPanel: true, explode: false },
  );
  addBox(
    0.87,
    0.035,
    0.055,
    chrome(),
    bodyId,
    [0, 0.765, 2.292],
    { selectable: false, bodyPanel: true, explode: false },
  );
  addBox(
    1.02,
    0.085,
    0.04,
    standard(0x0a0f16, { roughness: 0.6 }),
    bodyId,
    [0, 0.51, 2.285],
    { selectable: false, bodyPanel: true, explode: false },
  );
  addTorus(
    0.065,
    0.014,
    chrome(),
    bodyId,
    [0, 0.765, 2.305],
    { rot: [0, 0, 0.0], selectable: false, bodyPanel: true, explode: false },
  );
  for (const side of [-1, 1]) {
    paintBodyPanel(
      makeRoundedGeometry(0.4, 0.14, 0.1, 0.025),
      bodyId,
      [side * 0.59, 0.78, 2.215],
      { material: standard(0xdbeafe, { transparent: true, opacity: 0.82, emissive: 0x6b8fb3, emissiveIntensity: 0.15 }) },
    );
    addRounded(
      0.25,
      0.07,
      0.05,
      0.018,
      standard(0xf59e0b, { transparent: true, opacity: 0.75, emissive: 0xb45309, emissiveIntensity: 0.25 }),
      bodyId,
      [side * 0.75, 0.68, 2.19],
      { rot: [0, side * 0.35, 0], selectable: false, bodyPanel: true, explode: false },
    );
    addRounded(
      0.16,
      0.05,
      0.03,
      0.01,
      standard(0x111827),
      bodyId,
      [side * 0.62, 0.48, 2.289],
      { selectable: false, bodyPanel: true, explode: false },
    );
  }

  // Rear fascia: wraparound tail lamps and plate recess.
  for (const side of [-1, 1]) {
    paintBodyPanel(
      makeRoundedGeometry(0.4, 0.15, 0.09, 0.03),
      bodyId,
      [side * 0.58, 0.82, -2.2],
      { material: standard(0xb91c1c, { transparent: true, opacity: 0.9, emissive: 0x7f1d1d, emissiveIntensity: 0.35 }) },
    );
    addRounded(
      0.13,
      0.07,
      0.09,
      0.015,
      standard(0xf8fafc, { transparent: true, opacity: 0.85 }),
      bodyId,
      [side * 0.41, 0.8, -2.235],
      { selectable: false, bodyPanel: true, explode: false },
    );
  }
  addRounded(0.88, 0.35, 0.06, 0.025, bodyPaint(), bodyId, [0, 0.68, -2.265], {
    selectable: false,
    bodyPanel: true,
    explode: false,
  });
  if (plateTexture) {
    addPlane(
      0.3,
      0.15,
      new THREE.MeshStandardMaterial({ map: plateTexture, roughness: 0.5, metalness: 0.1 }),
      bodyId,
      [0, 0.66, -2.302],
      { rot: [0, Math.PI, 0], selectable: false, bodyPanel: true, explode: false },
    );
  } else {
    addBox(
      0.3,
      0.15,
      0.02,
      standard(0xe2e8f0),
      bodyId,
      [0, 0.66, -2.3],
      { selectable: false, bodyPanel: true, explode: false },
    );
  }

  // Hood pivot and panel (closed at 0 rad; negative X rotation lifts the front).
  const hoodPivot = new THREE.Group();
  hoodPivot.name = 'corolla-2004-hood-pivot';
  hoodPivot.position.set(0, 0.93, 0.86);
  bodyPanelsGroup.add(hoodPivot);
  setPanelMotion('hood', hoodPivot, 'x', 0, -1.02);
  addExplodeEntry(hoodPivot, [0, 0.55, 0]);

  activeParent = hoodPivot;
  paintBodyPanel(
    makeRoundedGeometry(1.44, 0.055, 1.18, 0.022),
    bodyId,
    [0, 0.02, 0.59],
    { rot: [0.035, 0, 0], parent: hoodPivot },
  );
  addBox(
    1.24,
    0.025,
    0.98,
    standard(0x1f2937, { roughness: 0.92 }),
    bodyId,
    [0, -0.022, 0.59],
    { rot: [0.035, 0, 0], parent: hoodPivot, selectable: false, bodyPanel: true, explode: false },
  );
  for (const x of [-0.38, 0.38]) {
    addRounded(
      0.035,
      0.025,
      1.02,
      0.008,
      bodyPaint(),
      bodyId,
      [x, 0.05, 0.59],
      { rot: [0.035, 0, 0], parent: hoodPivot, selectable: false, bodyPanel: true, explode: false },
    );
  }
  addBox(
    0.035,
    0.035,
    0.06,
    chrome(),
    bodyId,
    [0, 0.015, 1.14],
    { parent: hoodPivot, selectable: false, bodyPanel: true, explode: false },
  );

  // Trunk pivot and lid.
  const trunkPivot = new THREE.Group();
  trunkPivot.name = 'corolla-2004-trunk-pivot';
  trunkPivot.position.set(0, 0.955, -1.46);
  bodyPanelsGroup.add(trunkPivot);
  setPanelMotion('trunk', trunkPivot, 'x', 0, 0.98);
  addExplodeEntry(trunkPivot, [0, 0.45, -0.34]);

  activeParent = trunkPivot;
  paintBodyPanel(
    makeRoundedGeometry(1.42, 0.05, 0.68, 0.022),
    bodyId,
    [0, 0.015, -0.34],
    { rot: [0.045, 0, 0], parent: trunkPivot },
  );
  addBox(
    1.18,
    0.025,
    0.54,
    standard(0x1f2937, { roughness: 0.92 }),
    bodyId,
    [0, -0.022, -0.34],
    { rot: [0.045, 0, 0], parent: trunkPivot, selectable: false, bodyPanel: true, explode: false },
  );
  addRounded(
    1.18,
    0.036,
    0.08,
    0.014,
    bodyPaint(),
    bodyId,
    [0, 0.06, -0.66],
    { parent: trunkPivot, selectable: false, bodyPanel: true, explode: false },
  );
  addBox(
    0.035,
    0.032,
    0.06,
    chrome(),
    bodyId,
    [0, 0.005, -0.64],
    { parent: trunkPivot, selectable: false, bodyPanel: true, explode: false },
  );

  // Roof, pillars, glasshouse and fixed trim.
  activeParent = bodyPanelsGroup;
  paintBodyPanel(makeRoundedGeometry(1.42, 0.06, 1.06, 0.028), bodyId, [0, 1.445, -0.27]);
  // Windshield.
  addQuad(
    [
      [-0.73, 0.94, 0.9],
      [0.73, 0.94, 0.9],
      [0.69, 1.415, 0.28],
      [-0.69, 1.415, 0.28],
    ],
    glassMaterial(),
    bodyId,
    { selectable: false, bodyPanel: true, explode: false },
  );
  addQuad(
    [
      [0.69, 1.415, -0.82],
      [-0.69, 1.415, -0.82],
      [-0.73, 0.96, -1.46],
      [0.73, 0.96, -1.46],
    ],
    glassMaterial(),
    bodyId,
    { selectable: false, bodyPanel: true, explode: false },
  );
  // Fixed rear quarter glass.
  for (const side of [-1, 1]) {
    addQuad(
      [
        [side * 0.83, 0.94, -0.69],
        [side * 0.83, 0.94, -1.34],
        [side * 0.715, 1.37, -0.82],
        [side * 0.715, 1.37, -0.68],
      ],
      glassMaterial(),
      bodyId,
      { selectable: false, bodyPanel: true, explode: false },
    );
  }
  // A, B and C pillars — span from the beltline to the roof edges.
  for (const side of [-1, 1]) {
    paintBodyPanel(makeRoundedGeometry(0.06, 0.8, 0.075, 0.02), bodyId, [side * 0.715, 1.18, 0.59], {
      rot: [-0.917, 0, 0],
    });
    addRounded(
      0.075,
      0.53,
      0.09,
      0.02,
      standard(0x111827, { roughness: 0.55 }),
      bodyId,
      [side * 0.82, 1.17, -0.035],
      { selectable: false, bodyPanel: true, explode: false },
    );
    paintBodyPanel(makeRoundedGeometry(0.075, 0.8, 0.11, 0.02), bodyId, [side * 0.75, 1.185, -1.14], {
      rot: [0.953, 0, 0],
    });
  }
  // Windshield wipers.
  for (const x of [-0.34, 0.22]) {
    addBox(
      0.38,
      0.012,
      0.018,
      rubber(),
      bodyId,
      [x, 0.965, 0.87],
      { rot: [0, 0, 0.08], selectable: false, bodyPanel: true, explode: false },
    );
  }

  // Four doors with hinges, glass, handles, mirrors and inner trim panels.
  const addDoor = (side: -1 | 1, hingeZ: number, length: number, isFront: boolean, key: PanelKey): void => {
    const pivot = new THREE.Group();
    pivot.name = `corolla-2004-${key}-pivot`;
    pivot.position.set(side * 0.83, 0.92, hingeZ);
    bodyPanelsGroup.add(pivot);
    setPanelMotion(key, pivot, 'y', 0, -side * 1.02);
    addExplodeEntry(pivot, [side * 0.36, 0, 0]);

    const doorOptions: AddMeshOptions = {
      parent: pivot,
      explode: false,
      bodyPanel: true,
      selectable: true,
    };

    // Outer lower door skin.
    paintBodyPanel(
      makeRoundedGeometry(0.06, 0.6, length - 0.025, 0.025),
      bodyId,
      [0, -0.3, -length / 2],
      { ...doorOptions, parent: pivot },
    );
    // Beltline trim strip.
    addBox(
      0.025,
      0.028,
      length - 0.04,
      rubber(),
      bodyId,
      [side * 0.018, -0.005, -length / 2],
      { parent: pivot, selectable: false, bodyPanel: true, explode: false },
    );
    // Glass quad leaning inward to meet the roof edges and pillars.
    const topFront = isFront ? -length * 0.58 : -length * 0.05;
    const topRear = isFront ? -length * 0.95 : -length * 0.68;
    addQuad(
      [
        [side * 0.004, 0, -0.012],
        [side * 0.004, 0, -length + 0.03],
        [-side * 0.105, 0.48, topRear],
        [-side * 0.105, 0.48, topFront],
      ],
      glassMaterial(),
      bodyId,
      { parent: pivot, selectable: false, bodyPanel: true, explode: false },
    );
    // Outer handle.
    addRounded(
      0.028,
      0.034,
      0.16,
      0.012,
      chrome(),
      bodyId,
      [side * 0.047, -0.1, -length * 0.68],
      { parent: pivot, selectable: false, bodyPanel: true, explode: false },
    );
    // Inner door trim panel (selectable educational interior component).
    addRounded(
      0.035,
      0.42,
      length - 0.16,
      0.025,
      standard(0x4a4f57, { roughness: 0.8 }),
      'cor_int_door_panels',
      [-side * 0.04, -0.22, -length / 2],
      { parent: pivot, explode: false, selectable: true },
    );
    addRounded(
      0.055,
      0.055,
      0.3,
      0.02,
      standard(0x1f2937, { roughness: 0.85 }),
      'cor_int_door_panels',
      [-side * 0.07, -0.12, -length * 0.5],
      { parent: pivot, explode: false, selectable: true },
    );
    if (isFront) {
      // Door mirror housing and glass.
      paintBodyPanel(
        makeRoundedGeometry(0.16, 0.085, 0.075, 0.03),
        bodyId,
        [side * 0.12, 0.075, 0.02],
        { parent: pivot, selectable: false, bodyPanel: true, explode: false },
      );
      addBox(
        0.12,
        0.055,
        0.015,
        standard(0x1e3a5f, { transparent: true, opacity: 0.75, roughness: 0.1, metalness: 0.4 }),
        bodyId,
        [side * 0.12, 0.075, -0.02],
        { parent: pivot, selectable: false, bodyPanel: true, explode: false },
      );
    }
  };
  addDoor(-1, 0.73, 0.77, true, 'doorFL');
  addDoor(1, 0.73, 0.77, true, 'doorFR');
  addDoor(-1, -0.04, 0.96, false, 'doorRL');
  addDoor(1, -0.04, 0.96, false, 'doorRR');

  // Engine-bay firewall and radiator support.
  activeParent = bodyPanelsGroup;
  addRounded(
    1.42,
    0.6,
    0.05,
    0.025,
    standard(0x202a36, { roughness: 0.88 }),
    bodyId,
    [0, 0.66, 0.96],
    { selectable: false, bodyPanel: true, explode: false },
  );
  addRounded(
    1.44,
    0.05,
    0.09,
    0.02,
    standard(0x2a3644, { roughness: 0.75 }),
    bodyId,
    [0, 0.9, 2.05],
    { selectable: false, bodyPanel: true, explode: false },
  );

  // ---------------------------------------------------------------------------
  // Wheels, brakes, suspension and undercarriage
  // ---------------------------------------------------------------------------
  activeParent = wheelGroup;
  for (const side of [-1, 1]) {
    for (const axleZ of [1.3, -1.3]) {
      const wx = side * 0.765;
      const wheelPosition: Vec3Tuple = [wx, 0.31, axleZ];
      addCylinder(
        0.31,
        0.31,
        0.21,
        rubber(),
        'cor_edu_wheels',
        wheelPosition,
        { rot: [0, 0, Math.PI / 2] },
        26,
      );
      addCylinder(
        0.205,
        0.205,
        0.218,
        standard(0x9aa7b4, { metalness: 0.8, roughness: 0.25 }),
        'cor_edu_wheels',
        wheelPosition,
        { rot: [0, 0, Math.PI / 2] },
        22,
      );
      addCylinder(
        0.085,
        0.085,
        0.225,
        standard(0x475569, { metalness: 0.7, roughness: 0.3 }),
        'cor_edu_wheels',
        wheelPosition,
        { rot: [0, 0, Math.PI / 2] },
        18,
      );
      addTorus(
        0.315,
        0.018,
        standard(0x1f2937, { roughness: 0.95 }),
        'cor_edu_wheels',
        [wx + side * 0.105, 0.31, axleZ],
        { rot: [0, Math.PI / 2, 0] },
      );
      addTorus(
        0.2,
        0.018,
        standard(0xcbd5e1, { metalness: 0.85, roughness: 0.2 }),
        'cor_edu_wheels',
        [wx + side * 0.111, 0.31, axleZ],
        { rot: [0, Math.PI / 2, 0] },
      );
      for (let spoke = 0; spoke < 5; spoke += 1) {
        const angle = (spoke / 5) * Math.PI * 2;
        addBox(
          0.02,
          0.045,
          0.19,
          standard(0xb6c2ce, { metalness: 0.8, roughness: 0.25 }),
          'cor_edu_wheels',
          [wx + side * 0.114, 0.31, axleZ],
          { rot: [angle, 0, 0] },
        );
      }
    }
  }

  activeParent = chassisGroup;
  // Front and rear brake assemblies.
  for (const side of [-1, 1]) {
    // Front vented disc + caliper.
    addCylinder(
      0.17,
      0.17,
      0.03,
      standard(0x94a3b8, { metalness: 0.85, roughness: 0.32 }),
      'cor_brk_front_disc',
      [side * 0.66, 0.31, 1.3],
      { rot: [0, 0, Math.PI / 2] },
    );
    addRounded(
      0.085,
      0.11,
      0.075,
      0.02,
      standard(0xc2410c, { metalness: 0.35, roughness: 0.45 }),
      'cor_brk_front_disc',
      [side * 0.69, 0.36, 1.21],
    );
    // Rear drum assembly.
    addCylinder(
      0.155,
      0.155,
      0.085,
      standard(0x64748b, { metalness: 0.55, roughness: 0.45 }),
      'cor_brk_rear_drum',
      [side * 0.66, 0.31, -1.3],
      { rot: [0, 0, Math.PI / 2] },
    );
    addRounded(
      0.07,
      0.085,
      0.055,
      0.015,
      standard(0x9a3412, { metalness: 0.3, roughness: 0.5 }),
      'cor_brk_rear_drum',
      [side * 0.69, 0.35, -1.22],
    );
  }

  // Front MacPherson struts with coil springs.
  for (const side of [-1, 1]) {
    addCylinder(
      0.036,
      0.036,
      0.6,
      standard(0x475569, { metalness: 0.7, roughness: 0.35 }),
      'cor_susp_front_strut',
      [side * 0.62, 0.68, 1.28],
    );
    addMesh(
      createCoilSpringGeometry(0.09, 0.4, 6),
      standard(0xf59e0b, { metalness: 0.35, roughness: 0.45 }),
      'cor_susp_front_strut',
      [side * 0.62, 0.68, 1.28],
      { selectable: true },
    );
    addRounded(
      0.16,
      0.05,
      0.16,
      0.02,
      standard(0x334155, { roughness: 0.65 }),
      'cor_susp_front_strut',
      [side * 0.62, 0.95, 1.28],
    );
    addCylinder(
      0.032,
      0.032,
      0.38,
      standard(0x64748b, { metalness: 0.65, roughness: 0.4 }),
      'cor_susp_front_strut',
      [side * 0.43, 0.47, 1.3],
      { rot: [0, 0, side * -0.95] },
    );
  }

  // Rear torsion beam and trailing arms.
  addRounded(
    1.38,
    0.085,
    0.11,
    0.03,
    standard(0x7c5a16, { metalness: 0.55, roughness: 0.45 }),
    'cor_susp_rear_beam',
    [0, 0.3, -1.3],
  );
  for (const side of [-1, 1]) {
    addRounded(
      0.08,
      0.07,
      0.55,
      0.025,
      standard(0x6b7280, { metalness: 0.55, roughness: 0.45 }),
      'cor_susp_rear_beam',
      [side * 0.6, 0.33, -1.15],
    );
    addCylinder(
      0.09,
      0.09,
      0.08,
      standard(0xf59e0b, { metalness: 0.3, roughness: 0.55 }),
      'cor_susp_rear_beam',
      [side * 0.64, 0.31, -1.3],
      { rot: [Math.PI / 2, 0, 0] },
    );
  }

  // Steering rack + tie rods + column.
  addRounded(
    0.96,
    0.06,
    0.085,
    0.025,
    standard(0x64748b, { metalness: 0.65, roughness: 0.4 }),
    'cor_steer_rack',
    [0, 0.37, 1.09],
  );
  for (const side of [-1, 1]) {
    addCylinder(
      0.022,
      0.022,
      0.42,
      standard(0x94a3b8, { metalness: 0.7, roughness: 0.35 }),
      'cor_steer_rack',
      [side * 0.5, 0.37, 1.18],
      { rot: [Math.PI / 2, 0, side * 0.2] },
    );
  }
  addCylinder(
    0.03,
    0.03,
    0.48,
    standard(0x475569, { metalness: 0.55, roughness: 0.5 }),
    'cor_steer_rack',
    [-0.37, 0.64, 0.86],
    { rot: [-0.85, 0, 0] },
  );

  // Underbody exhaust, muffler and fuel tank (decorative, non-selectable).
  addRounded(
    0.95,
    0.2,
    0.62,
    0.06,
    standard(0x27303b, { roughness: 0.82 }),
    '',
    [0, 0.27, -0.66],
    { selectable: false, explode: false },
  );
  addTube(
    [
      [0.14, 0.4, 1.58],
      [0.15, 0.25, 1.42],
      [0.16, 0.19, 0.7],
      [0.16, 0.18, -0.75],
      [0.16, 0.19, -1.35],
    ],
    0.03,
    standard(0x7c8794, { metalness: 0.65, roughness: 0.45 }),
    '',
    { selectable: false, explode: false },
    32,
  );
  addCylinder(
    0.11,
    0.11,
    0.46,
    standard(0x9aa7b4, { metalness: 0.7, roughness: 0.4 }),
    '',
    [0.16, 0.2, -1.58],
    { rot: [Math.PI / 2, 0, 0], selectable: false, explode: false },
  );
  addTube(
    [
      [0.16, 0.2, -1.82],
      [0.28, 0.23, -2.08],
      [0.4, 0.26, -2.28],
    ],
    0.035,
    chrome(),
    '',
    { selectable: false, explode: false },
    16,
  );
  addRounded(
    0.12,
    0.03,
    0.44,
    0.012,
    standard(0x3f4a57, { roughness: 0.8 }),
    '',
    [0.52, 0.24, 0.25],
    { selectable: false, explode: false },
  );

  // ---------------------------------------------------------------------------
  // Engine bay — transverse 1ZZ-FE educational approximation
  // ---------------------------------------------------------------------------
  activeParent = engineGroup;

  // Main block represents the 1ZZ-FE engine assembly target; ribs and pan belong to the block.
  addRounded(
    0.54,
    0.34,
    0.42,
    0.055,
    standard(0x4b5563, { metalness: 0.55, roughness: 0.48 }),
    'cor_eng_1zzfe',
    [0.1, 0.56, 1.37],
    { engineCasing: true },
  );
  addRounded(
    0.46,
    0.12,
    0.36,
    0.045,
    standard(0x1f2937, { metalness: 0.35, roughness: 0.65 }),
    'cor_eng_cyl_block',
    [0.1, 0.35, 1.37],
    { engineCasing: true },
  );
  for (const x of [-0.05, 0.1, 0.25]) {
    addBox(
      0.025,
      0.28,
      0.36,
      standard(0x374151, { metalness: 0.5, roughness: 0.5 }),
      'cor_eng_cyl_block',
      [x, 0.57, 1.37],
      { selectable: false, engineCasing: true },
    );
  }

  // Cylinder head, valve cover, oil filler cap.
  addRounded(
    0.56,
    0.13,
    0.42,
    0.035,
    standard(0xa8b3c1, { metalness: 0.72, roughness: 0.32 }),
    'cor_eng_cyl_head',
    [0.1, 0.795, 1.37],
    { engineCasing: true },
  );
  addRounded(
    0.5,
    0.085,
    0.37,
    0.035,
    standard(0x111827, { metalness: 0.35, roughness: 0.55 }),
    'cor_eng_cyl_head',
    [0.1, 0.895, 1.37],
    { engineCasing: true },
  );
  if (valveCoverTexture) {
    addPlane(
      0.33,
      0.12,
      new THREE.MeshStandardMaterial({ map: valveCoverTexture, roughness: 0.55, metalness: 0.25 }),
      'cor_eng_cyl_head',
      [0.1, 0.905, 1.557],
      { rot: [-0.42, 0, 0], selectable: false, engineCasing: true },
    );
  }
  addCylinder(
    0.045,
    0.045,
    0.04,
    standard(0xfacc15, { metalness: 0.2, roughness: 0.5 }),
    'cor_eng_cyl_head',
    [0.34, 0.945, 1.24],
    { engineCasing: true },
  );
  addCylinder(
    0.052,
    0.052,
    0.018,
    rubber(),
    'cor_eng_cyl_head',
    [0.34, 0.972, 1.24],
    { engineCasing: true },
  );

  // Four coil-on-plug ignition coils along the transverse cylinder row.
  for (const x of [-0.08, 0.04, 0.16, 0.28]) {
    addRounded(
      0.066,
      0.1,
      0.09,
      0.018,
      standard(0x202938, { metalness: 0.25, roughness: 0.55 }),
      'cor_ign_coils',
      [x, 0.94, 1.37],
    );
    addBox(
      0.036,
      0.028,
      0.052,
      standard(0xdc2626, { roughness: 0.45 }),
      'cor_ign_coils',
      [x, 0.992, 1.332],
      { selectable: false },
    );
  }

  // Intake manifold with four runners and throttle body.
  addCylinder(
    0.07,
    0.07,
    0.5,
    standard(0xb8c2ce, { metalness: 0.65, roughness: 0.35 }),
    'cor_intake_manifold',
    [0.1, 0.7, 1.115],
    { rot: [0, 0, Math.PI / 2] },
  );
  for (const x of [-0.08, 0.04, 0.16, 0.28]) {
    addTube(
      [
        [x, 0.7, 1.12],
        [x, 0.74, 1.2],
        [x, 0.81, 1.28],
      ],
      0.032,
      standard(0xa7b3bf, { metalness: 0.6, roughness: 0.4 }),
      'cor_intake_manifold',
    );
  }
  addCylinder(
    0.06,
    0.06,
    0.12,
    standard(0x8e9ba8, { metalness: 0.65, roughness: 0.38 }),
    'cor_intake_manifold',
    [-0.22, 0.7, 1.115],
    { rot: [0, 0, Math.PI / 2] },
  );
  addCylinder(
    0.065,
    0.065,
    0.028,
    chrome(),
    'cor_intake_manifold',
    [-0.29, 0.7, 1.115],
    { rot: [0, 0, Math.PI / 2] },
  );

  // Air filter box and intake hose.
  addRounded(
    0.34,
    0.2,
    0.28,
    0.05,
    standard(0x27303b, { roughness: 0.68 }),
    'cor_air_filter_box',
    [-0.53, 0.69, 1.27],
  );
  addRounded(
    0.3,
    0.03,
    0.24,
    0.02,
    standard(0x3f4a57, { roughness: 0.6 }),
    'cor_air_filter_box',
    [-0.53, 0.8, 1.27],
    { selectable: false },
  );
  addBox(
    0.23,
    0.022,
    0.018,
    standard(0xf59e0b, { roughness: 0.55 }),
    'cor_air_filter_box',
    [-0.53, 0.7, 1.405],
    { selectable: false },
  );
  addTube(
    [
      [-0.42, 0.7, 1.27],
      [-0.38, 0.72, 1.18],
      [-0.32, 0.7, 1.115],
    ],
    0.04,
    rubber(),
    'cor_air_filter_box',
    { selectable: false },
    18,
  );
  addTube(
    [
      [-0.53, 0.66, 1.4],
      [-0.5, 0.57, 1.65],
      [-0.38, 0.55, 1.95],
    ],
    0.035,
    rubber(),
    'cor_air_filter_box',
    { selectable: false },
    18,
  );

  // Exhaust manifold runners and collector.
  for (const x of [-0.08, 0.04, 0.16, 0.28]) {
    addTube(
      [
        [x, 0.8, 1.585],
        [x, 0.71, 1.66],
        [x * 0.6 + 0.04, 0.52, 1.67],
        [0.14, 0.44, 1.63],
      ],
      0.03,
      standard(0x874f36, { metalness: 0.35, roughness: 0.68 }),
      'cor_exhaust_manifold',
    );
  }
  addCylinder(
    0.045,
    0.045,
    0.14,
    standard(0x6b3e2b, { metalness: 0.4, roughness: 0.68 }),
    'cor_exhaust_manifold',
    [0.14, 0.42, 1.6],
  );

  // Battery with educational label.
  addRounded(
    0.27,
    0.2,
    0.2,
    0.028,
    standard(0x0f172a, { roughness: 0.65 }),
    'cor_start_battery',
    [-0.6, 0.58, 1.76],
  );
  addCylinder(
    0.022,
    0.022,
    0.04,
    standard(0xdc2626, { metalness: 0.3, roughness: 0.4 }),
    'cor_start_battery',
    [-0.53, 0.7, 1.71],
    {},
    12,
  );
  addCylinder(
    0.022,
    0.022,
    0.04,
    standard(0x111827, { metalness: 0.3, roughness: 0.4 }),
    'cor_start_battery',
    [-0.67, 0.7, 1.71],
    {},
    12,
  );
  if (batteryTexture) {
    addPlane(
      0.22,
      0.13,
      new THREE.MeshStandardMaterial({ map: batteryTexture, roughness: 0.55, metalness: 0.1 }),
      'cor_start_battery',
      [-0.6, 0.702, 1.76],
      { rot: [-Math.PI / 2, 0, 0], selectable: false },
    );
  }
  addBox(
    0.035,
    0.025,
    0.36,
    standard(0xb91c1c, { roughness: 0.5 }),
    'cor_start_battery',
    [-0.53, 0.69, 1.59],
    { selectable: false },
  );
  addBox(
    0.035,
    0.025,
    0.3,
    standard(0x111827, { roughness: 0.6 }),
    'cor_start_battery',
    [-0.67, 0.69, 1.62],
    { selectable: false },
  );

  // Radiator, fan, hoses, water pump, thermostat and coolant reservoir.
  addRounded(
    1.1,
    0.4,
    0.065,
    0.02,
    standard(0x303a48, { metalness: 0.55, roughness: 0.5 }),
    'cor_cool_radiator',
    [0, 0.58, 2.02],
  );
  for (let i = 0; i < 9; i += 1) {
    addBox(
      0.026,
      0.34,
      0.052,
      standard(0x64748b, { metalness: 0.7, roughness: 0.38 }),
      'cor_cool_radiator',
      [-0.44 + i * 0.11, 0.58, 2.062],
      { selectable: false },
    );
  }
  addRounded(
    1.06,
    0.055,
    0.09,
    0.025,
    standard(0x94a3b8, { metalness: 0.65, roughness: 0.35 }),
    'cor_cool_radiator',
    [0, 0.8, 2.02],
    { selectable: false },
  );
  addCylinder(
    0.032,
    0.032,
    0.03,
    standard(0x111827, { roughness: 0.55 }),
    'cor_cool_radiator',
    [0.2, 0.842, 2.02],
  );

  addTorus(
    0.225,
    0.026,
    rubber(),
    'cor_cool_fan',
    [0, 0.56, 1.94],
  );
  addCylinder(
    0.06,
    0.06,
    0.05,
    standard(0x475569, { metalness: 0.55, roughness: 0.45 }),
    'cor_cool_fan',
    [0, 0.56, 1.955],
    { rot: [Math.PI / 2, 0, 0] },
  );
  for (let blade = 0; blade < 5; blade += 1) {
    const angle = (blade / 5) * Math.PI * 2;
    addBox(
      0.05,
      0.15,
      0.015,
      standard(0x1f2937, { roughness: 0.55 }),
      'cor_cool_fan',
      [Math.cos(angle) * 0.12, 0.56 + Math.sin(angle) * 0.12, 1.98],
      { rot: [0, 0, angle - Math.PI / 2] },
    );
  }
  addTube(
    [
      [0.34, 0.81, 2.0],
      [0.42, 0.84, 1.83],
      [0.4, 0.8, 1.67],
      [0.32, 0.76, 1.6],
    ],
    0.028,
    rubber(),
    'cor_cool_radiator',
    { selectable: false },
    20,
  );
  addTube(
    [
      [-0.36, 0.44, 2.0],
      [-0.4, 0.42, 1.86],
      [-0.24, 0.45, 1.68],
      [-0.12, 0.5, 1.61],
    ],
    0.028,
    rubber(),
    'cor_cool_radiator',
    { selectable: false },
    20,
  );

  addCylinder(
    0.095,
    0.095,
    0.09,
    standard(0x9aa7b4, { metalness: 0.7, roughness: 0.32 }),
    'cor_cool_water_pump',
    [0.44, 0.58, 1.64],
    { rot: [Math.PI / 2, 0, 0] },
  );
  addCylinder(
    0.07,
    0.07,
    0.035,
    standard(0x1f2937, { metalness: 0.4, roughness: 0.5 }),
    'cor_cool_water_pump',
    [0.44, 0.58, 1.7],
    { rot: [Math.PI / 2, 0, 0] },
  );
  addCylinder(
    0.055,
    0.055,
    0.08,
    standard(0x94a3b8, { metalness: 0.7, roughness: 0.3 }),
    'cor_cool_thermostat',
    [0.3, 0.78, 1.6],
    { rot: [Math.PI / 2, 0, 0] },
  );
  addBox(
    0.07,
    0.05,
    0.06,
    standard(0x334155, { metalness: 0.45, roughness: 0.5 }),
    'cor_cool_thermostat',
    [0.3, 0.78, 1.64],
  );
  addRounded(
    0.2,
    0.18,
    0.17,
    0.04,
    standard(0xdbeafe, {
      transparent: true,
      opacity: 0.62,
      roughness: 0.18,
      metalness: 0.05,
      depthWrite: false,
    }),
    'cor_cool_reservoir',
    [0.59, 0.7, 1.78],
  );
  addCylinder(
    0.04,
    0.04,
    0.035,
    standard(0x111827, { roughness: 0.5 }),
    'cor_cool_reservoir',
    [0.59, 0.81, 1.78],
  );
  addTube(
    [
      [0.55, 0.65, 1.86],
      [0.5, 0.6, 1.95],
      [0.44, 0.58, 2.0],
    ],
    0.018,
    rubber(),
    'cor_cool_reservoir',
    { selectable: false },
    12,
  );

  // Alternator, starter and oil filter.
  addCylinder(
    0.09,
    0.09,
    0.19,
    standard(0xb6c2ce, { metalness: 0.72, roughness: 0.32 }),
    'cor_chg_alternator',
    [0.45, 0.59, 1.63],
    { rot: [Math.PI / 2, 0, 0] },
  );
  addTorus(
    0.072,
    0.018,
    standard(0x1f2937, { metalness: 0.35, roughness: 0.55 }),
    'cor_chg_alternator',
    [0.45, 0.59, 1.74],
  );
  addCylinder(
    0.036,
    0.036,
    0.045,
    standard(0xe2e8f0, { metalness: 0.75, roughness: 0.25 }),
    'cor_chg_alternator',
    [0.45, 0.59, 1.75],
    { rot: [Math.PI / 2, 0, 0] },
  );
  addCylinder(
    0.065,
    0.065,
    0.22,
    standard(0x64748b, { metalness: 0.55, roughness: 0.45 }),
    'cor_start_starter',
    [-0.18, 0.42, 1.27],
    { rot: [0, 0, Math.PI / 2] },
  );
  addCylinder(
    0.045,
    0.045,
    0.13,
    standard(0x475569, { metalness: 0.55, roughness: 0.45 }),
    'cor_start_starter',
    [-0.18, 0.5, 1.27],
    { rot: [0, 0, Math.PI / 2] },
  );
  addCylinder(
    0.065,
    0.065,
    0.14,
    standard(0x1d4ed8, { metalness: 0.25, roughness: 0.5 }),
    'cor_lube_oil_filter',
    [0.47, 0.4, 1.46],
    { rot: [0.35, 0, 0.2] },
  );
  addCylinder(
    0.067,
    0.067,
    0.025,
    standard(0xe2e8f0, { metalness: 0.6, roughness: 0.35 }),
    'cor_lube_oil_filter',
    [0.47, 0.47, 1.47],
    { rot: [0.35, 0, 0.2] },
  );

  // Engine control module and engine-room relay block.
  addRounded(
    0.19,
    0.14,
    0.24,
    0.03,
    standard(0x1e293b, { roughness: 0.55 }),
    'cor_elec_ecm',
    [0.56, 0.8, 1.1],
  );
  addBox(
    0.16,
    0.03,
    0.04,
    standard(0x94a3b8, { metalness: 0.65, roughness: 0.35 }),
    'cor_elec_ecm',
    [0.56, 0.79, 1.225],
    { selectable: false },
  );
  addRounded(
    0.26,
    0.17,
    0.23,
    0.03,
    standard(0x111827, { roughness: 0.6 }),
    'cor_elec_er_rb',
    [-0.62, 0.74, 1.1],
  );
  for (let i = 0; i < 4; i += 1) {
    addBox(
      0.036,
      0.015,
      0.06,
      standard(i % 2 === 0 ? 0xdc2626 : 0x2563eb, { roughness: 0.45 }),
      'cor_elec_er_rb',
      [-0.72 + i * 0.065, 0.83, 1.04],
      { selectable: false },
    );
  }
  // Brake booster / master cylinder at firewall (decorative).
  addCylinder(
    0.105,
    0.105,
    0.11,
    standard(0x374151, { metalness: 0.45, roughness: 0.45 }),
    '',
    [-0.35, 0.82, 1.02],
    { rot: [Math.PI / 2, 0, 0], selectable: false, explode: false },
  );
  addCylinder(
    0.055,
    0.055,
    0.16,
    standard(0x9aa7b4, { metalness: 0.65, roughness: 0.4 }),
    '',
    [-0.35, 0.82, 1.14],
    { rot: [Math.PI / 2, 0, 0], selectable: false, explode: false },
  );
  addRounded(
    0.12,
    0.08,
    0.1,
    0.02,
    standard(0xdbeafe, { transparent: true, opacity: 0.75, roughness: 0.2 }),
    '',
    [-0.62, 0.74, 1.55],
    { selectable: false, explode: false },
  );

  // ---------------------------------------------------------------------------
  // Animated 1ZZ-FE internal mechanism (educational approximation, not OEM CAD)
  // ---------------------------------------------------------------------------
  engineGroupBaseY = engineGroup.position.y;
  const internals = new THREE.Group();
  internals.name = 'corolla-engine-internals';
  internals.visible = false;
  engineGroup.add(internals);
  internalsGroup = internals;

  const internalSteel = (): THREE.MeshStandardMaterial =>
    standard(0xcbd5e1, { metalness: 0.8, roughness: 0.28 });
  const internalDarkSteel = (): THREE.MeshStandardMaterial =>
    standard(0x475569, { metalness: 0.65, roughness: 0.42 });
  const cylinderXs = [-0.08, 0.04, 0.16, 0.28];
  const cycleOffsets = [0, Math.PI, Math.PI * 2, Math.PI * 3];

  for (let index = 0; index < cylinderXs.length; index += 1) {
    const x = cylinderXs[index];
    addMesh(
      new THREE.CylinderGeometry(0.058, 0.058, 0.17, 18, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.18,
        roughness: 0.35,
        metalness: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      '',
      [x, 0.62, 1.37],
      { parent: internals, selectable: false, name: `corolla-cylinder-bore-${index + 1}` },
    );
  }

  crankGroup = new THREE.Group();
  crankGroup.name = 'corolla-crank-group';
  crankGroup.position.set(0.1, 0.49, 1.37);
  internals.add(crankGroup);
  addCylinder(0.024, 0.024, 0.54, internalSteel(), '', [0, 0, 0], {
    parent: crankGroup,
    rot: [0, 0, Math.PI / 2],
    selectable: false,
    name: 'corolla-crankshaft',
  });
  for (let index = 0; index < cylinderXs.length; index += 1) {
    const xOff = cylinderXs[index] - 0.1;
    const throwPhase = index === 0 || index === 3 ? 0 : Math.PI;
    const pinY = 0.055 * Math.sin(throwPhase);
    const pinZ = 0.055 * Math.cos(throwPhase);
    addCylinder(0.018, 0.018, 0.048, internalDarkSteel(), '', [xOff, pinY, pinZ], {
      parent: crankGroup,
      rot: [0, 0, Math.PI / 2],
      selectable: false,
      name: `corolla-crank-pin-${index + 1}`,
    });
    addBox(0.02, 0.032, 0.11, internalDarkSteel(), '', [xOff, pinY / 2, pinZ / 2], {
      parent: crankGroup,
      selectable: false,
    });
  }

  const buildCamshaft = (
    name: string,
    z: number,
    material: THREE.MeshStandardMaterial,
  ): THREE.Group => {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(0.1, 0.825, z);
    internals.add(group);
    addCylinder(0.015, 0.015, 0.5, material, '', [0, 0, 0], {
      parent: group,
      rot: [0, 0, Math.PI / 2],
      selectable: false,
      name: `${name}-shaft`,
    });
    for (const x of cylinderXs) {
      for (const lobeOffset of [-0.022, 0.022]) {
        addBox(0.017, 0.03, 0.028, material, '', [x - 0.1 + lobeOffset, 0.018, 0], {
          parent: group,
          selectable: false,
        });
      }
    }
    return group;
  };
  intakeCamGroup = buildCamshaft('corolla-intake-cam', 1.31, internalSteel());
  exhaustCamGroup = buildCamshaft('corolla-exhaust-cam', 1.43, internalDarkSteel());

  for (let index = 0; index < cylinderXs.length; index += 1) {
    const x = cylinderXs[index];
    const piston = addCylinder(
      0.05,
      0.05,
      0.06,
      internalSteel(),
      '',
      [x, 0.61, 1.37],
      { parent: internals, selectable: false, name: `corolla-piston-${index + 1}` },
    );
    const rod = addCylinder(
      0.009,
      0.011,
      1,
      internalDarkSteel(),
      '',
      [x, 0.6, 1.37],
      { parent: internals, selectable: false, name: `corolla-connecting-rod-${index + 1}` },
    );
    const intakeValves: THREE.Group[] = [];
    const exhaustValves: THREE.Group[] = [];
    for (const kind of ['intake', 'exhaust'] as const) {
      for (const side of [-1, 1]) {
        const valveGroup = new THREE.Group();
        valveGroup.name = `corolla-valve-${kind}-${index + 1}-${side < 0 ? 'a' : 'b'}`;
        valveGroup.position.set(x + side * 0.017, 0.75, kind === 'intake' ? 1.31 : 1.43);
        valveGroup.userData.baseY = 0.75;
        internals.add(valveGroup);
        addCylinder(0.0038, 0.0038, 0.085, internalSteel(), '', [0, 0.0425, 0], {
          parent: valveGroup,
          selectable: false,
        });
        addCylinder(0.014, 0.014, 0.007, internalDarkSteel(), '', [0, -0.003, 0], {
          parent: valveGroup,
          selectable: false,
        });
        if (kind === 'intake') intakeValves.push(valveGroup);
        else exhaustValves.push(valveGroup);
      }
    }
    pistonRigs.push({
      x,
      piston,
      rod,
      crankOffsetX: x - 0.1,
      throwPhase: index === 0 || index === 3 ? 0 : Math.PI,
      intakeValves,
      exhaustValves,
      cycleOffset: cycleOffsets[index],
    });
  }

  const sprocketPositions: Array<[string, number, number, number]> = [
    ['corolla-timing-crank-sprocket', 0.49, 1.37, 0.064],
    ['corolla-timing-intake-sprocket', 0.825, 1.31, 0.053],
    ['corolla-timing-exhaust-sprocket', 0.825, 1.43, 0.053],
  ];
  const sprocketGroups: THREE.Group[] = [];
  for (const [name, y, z, radius] of sprocketPositions) {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(0.4, y, z);
    internals.add(group);
    addCylinder(radius, radius, 0.022, internalSteel(), '', [0, 0, 0], {
      parent: group,
      rot: [0, 0, Math.PI / 2],
      selectable: false,
      name: `${name}-wheel`,
    });
    for (let tooth = 0; tooth < 8; tooth += 1) {
      const angle = (tooth / 8) * Math.PI * 2;
      addBox(0.016, 0.012, 0.016, internalDarkSteel(), '', [
        0,
        Math.cos(angle) * (radius + 0.006),
        Math.sin(angle) * (radius + 0.006),
      ], { parent: group, selectable: false });
    }
    sprocketGroups.push(group);
  }
  timingCrankSprocket = sprocketGroups[0];
  timingIntakeSprocket = sprocketGroups[1];
  timingExhaustSprocket = sprocketGroups[2];
  const timingLoopPoints: Vec3Tuple[] = [
    [0.402, 0.425, 1.33],
    [0.402, 0.425, 1.37],
    [0.402, 0.46, 1.43],
    [0.402, 0.74, 1.53],
    [0.402, 0.81, 1.49],
    [0.402, 0.88, 1.43],
    [0.402, 0.89, 1.38],
    [0.402, 0.88, 1.33],
    [0.402, 0.81, 1.25],
    [0.402, 0.7, 1.24],
    [0.402, 0.49, 1.31],
  ];
  addMesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(timingLoopPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2])), true, 'catmullrom', 0.25),
      72,
      0.007,
      6,
      true,
    ),
    internalDarkSteel(),
    '',
    [0, 0, 0],
    { parent: internals, selectable: false, name: 'corolla-timing-chain' },
  );

  oilCurve = new THREE.CatmullRomCurve3(
    [
      [0.34, 0.42, 1.25],
      [0.16, 0.45, 1.22],
      [-0.02, 0.5, 1.23],
      [-0.05, 0.61, 1.39],
      [0.1, 0.68, 1.44],
      [0.27, 0.63, 1.42],
      [0.29, 0.52, 1.29],
    ].map((p) => new THREE.Vector3(p[0], p[1], p[2])),
    true,
    'catmullrom',
    0.4,
  );
  oilGroup = new THREE.Group();
  oilGroup.name = 'corolla-oil-circulation';
  internals.add(oilGroup);
  const oilMaterial = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xb45309,
    emissiveIntensity: 0.6,
    roughness: 0.3,
    metalness: 0.2,
  });
  for (let index = 0; index < 10; index += 1) {
    const phase = index / 10;
    const startPoint = oilCurve.getPointAt(phase);
    const droplet = addSphere(0.012, oilMaterial, '', [startPoint.x, startPoint.y, startPoint.z], {
      parent: oilGroup,
      selectable: false,
      name: `corolla-oil-droplet-${index + 1}`,
    });
    oilDroplets.push({ mesh: droplet, phase });
  }

  // Crank pulley and serpentine belt at the front of the block.
  crankPulleyGroup = new THREE.Group();
  crankPulleyGroup.name = 'corolla-crank-pulley';
  crankPulleyGroup.position.set(0.1, 0.42, 1.73);
  engineGroup.add(crankPulleyGroup);
  addCylinder(0.075, 0.075, 0.032, chrome(), 'cor_eng_1zzfe', [0, 0, 0], {
    parent: crankPulleyGroup,
    rot: [Math.PI / 2, 0, 0],
    selectable: false,
    explode: false,
    name: 'corolla-crank-pulley-wheel',
  });
  for (let bolt = 0; bolt < 4; bolt += 1) {
    const angle = (bolt / 4) * Math.PI * 2;
    addCylinder(0.012, 0.012, 0.038, internalDarkSteel(), 'cor_eng_1zzfe', [
      Math.cos(angle) * 0.04,
      Math.sin(angle) * 0.04,
      0,
    ], {
      parent: crankPulleyGroup,
      rot: [Math.PI / 2, 0, 0],
      selectable: false,
      explode: false,
    });
  }
  const beltCurve = new THREE.CatmullRomCurve3(
    [
      [0.03, 0.42, 1.735],
      [0.1, 0.345, 1.735],
      [0.3, 0.43, 1.735],
      [0.43, 0.51, 1.735],
      [0.51, 0.59, 1.735],
      [0.42, 0.665, 1.735],
      [0.16, 0.55, 1.735],
      [0.075, 0.5, 1.735],
    ].map((p) => new THREE.Vector3(p[0], p[1], p[2])),
    true,
    'catmullrom',
    0.3,
  );
  addMesh(new THREE.TubeGeometry(beltCurve, 64, 0.009, 6, true), rubber(), 'cor_eng_1zzfe', [0, 0, 0], {
    selectable: false,
    explode: false,
    name: 'corolla-serpentine-belt',
  });

  // Starter pinion: visibly translates toward the flywheel and spins while cranking.
  starterPinionGroup = new THREE.Group();
  starterPinionGroup.name = 'corolla-starter-pinion';
  starterPinionGroup.position.set(starterPinionBaseX, 0.42, 1.27);
  engineGroup.add(starterPinionGroup);
  addCylinder(0.034, 0.034, 0.045, standard(0xe2e8f0, { metalness: 0.8, roughness: 0.22 }), 'cor_start_starter', [0, 0, 0], {
    parent: starterPinionGroup,
    rot: [0, 0, Math.PI / 2],
    selectable: false,
    explode: false,
    name: 'corolla-starter-pinion-gear',
  });
  for (let tooth = 0; tooth < 8; tooth += 1) {
    const angle = (tooth / 8) * Math.PI * 2;
    addBox(0.02, 0.008, 0.008, internalDarkSteel(), 'cor_start_starter', [0, Math.cos(angle) * 0.036, Math.sin(angle) * 0.036], {
      parent: starterPinionGroup,
      selectable: false,
      explode: false,
    });
  }

  // ---------------------------------------------------------------------------
  // Engine sensors, injectors and routed educational harness
  // ---------------------------------------------------------------------------
  activeParent = engineGroup;
  const sensorAccent = 0x38bdf8;

  addCylinder(0.026, 0.026, 0.06, standard(sensorAccent, { metalness: 0.45, roughness: 0.35 }), 'cor_sensor_ckp', [0.4, 0.42, 1.31], {
    rot: [0, 0, Math.PI / 2],
    name: 'corolla-sensor-ckp',
  });
  addBox(0.018, 0.072, 0.072, standard(0x334155, { metalness: 0.4, roughness: 0.5 }), 'cor_sensor_ckp', [0.372, 0.42, 1.31], {
    selectable: false,
  });
  addBox(0.035, 0.025, 0.03, standard(0x0f172a, { roughness: 0.5 }), 'cor_sensor_ckp', [0.43, 0.42, 1.275], {
    selectable: false,
  });

  addCylinder(0.025, 0.025, 0.055, standard(sensorAccent, { metalness: 0.45, roughness: 0.35 }), 'cor_sensor_cmp', [0.4, 0.83, 1.4], {
    rot: [0, 0, Math.PI / 2],
    name: 'corolla-sensor-cmp',
  });
  addBox(0.018, 0.068, 0.068, standard(0x334155, { metalness: 0.4, roughness: 0.5 }), 'cor_sensor_cmp', [0.372, 0.83, 1.4], {
    selectable: false,
  });
  addBox(0.035, 0.025, 0.03, standard(0x0f172a, { roughness: 0.5 }), 'cor_sensor_cmp', [0.43, 0.85, 1.4], {
    selectable: false,
  });

  addRounded(0.055, 0.025, 0.055, 0.01, standard(0x334155, { metalness: 0.5, roughness: 0.45 }), 'cor_sensor_ect', [0.34, 0.742, 1.56], {
    selectable: false,
  });
  addCylinder(0.023, 0.023, 0.06, standard(sensorAccent, { metalness: 0.45, roughness: 0.35 }), 'cor_sensor_ect', [0.34, 0.77, 1.56], {
    name: 'corolla-sensor-ect',
  });
  addBox(0.032, 0.026, 0.03, standard(0x0f172a, { roughness: 0.5 }), 'cor_sensor_ect', [0.34, 0.815, 1.56], {
    selectable: false,
  });

  addRounded(0.075, 0.072, 0.066, 0.015, standard(sensorAccent, { metalness: 0.35, roughness: 0.38 }), 'cor_sensor_maf', [-0.38, 0.79, 1.2], {
    name: 'corolla-sensor-maf',
  });
  addBox(0.042, 0.022, 0.03, standard(0x0f172a, { roughness: 0.5 }), 'cor_sensor_maf', [-0.38, 0.835, 1.2], {
    selectable: false,
  });

  addRounded(0.055, 0.065, 0.045, 0.012, standard(sensorAccent, { metalness: 0.4, roughness: 0.38 }), 'cor_sensor_tps', [-0.32, 0.77, 1.085], {
    name: 'corolla-sensor-tps',
  });
  addBox(0.034, 0.024, 0.03, standard(0x0f172a, { roughness: 0.5 }), 'cor_sensor_tps', [-0.32, 0.825, 1.085], {
    selectable: false,
  });

  addCylinder(0.028, 0.028, 0.05, standard(sensorAccent, { metalness: 0.4, roughness: 0.38 }), 'cor_sensor_knock', [0.16, 0.52, 1.13], {
    rot: [Math.PI / 2, 0, 0],
    name: 'corolla-sensor-knock',
  });
  addBox(0.035, 0.03, 0.026, standard(0x0f172a, { roughness: 0.5 }), 'cor_sensor_knock', [0.16, 0.56, 1.13], {
    selectable: false,
  });

  addRounded(0.05, 0.05, 0.028, 0.012, standard(0x334155, { metalness: 0.5, roughness: 0.42 }), 'cor_sensor_o2_up', [0.14, 0.49, 1.645], {
    selectable: false,
  });
  addCylinder(0.024, 0.024, 0.075, standard(0x14b8a6, { metalness: 0.45, roughness: 0.35 }), 'cor_sensor_o2_up', [0.14, 0.49, 1.66], {
    rot: [Math.PI / 2, 0, 0],
    name: 'corolla-sensor-o2-upstream',
  });
  addCylinder(0.012, 0.012, 0.04, standard(0x0f172a, { roughness: 0.45 }), 'cor_sensor_o2_up', [0.14, 0.535, 1.64], {
    selectable: false,
  });

  addRounded(0.05, 0.022, 0.05, 0.01, standard(0x334155, { metalness: 0.5, roughness: 0.42 }), 'cor_sensor_o2_down', [0.16, 0.34, -0.25], {
    selectable: false,
  });
  addCylinder(0.023, 0.023, 0.06, standard(0x14b8a6, { metalness: 0.45, roughness: 0.35 }), 'cor_sensor_o2_down', [0.16, 0.365, -0.25], {
    name: 'corolla-sensor-o2-downstream',
  });
  addBox(0.03, 0.026, 0.03, standard(0x0f172a, { roughness: 0.5 }), 'cor_sensor_o2_down', [0.16, 0.405, -0.25], {
    selectable: false,
  });

  for (let index = 0; index < cylinderXs.length; index += 1) {
    const x = cylinderXs[index];
    addCylinder(0.014, 0.014, 0.07, standard(0x22c55e, { metalness: 0.45, roughness: 0.36 }), 'cor_fuel_injectors', [x, 0.765, 1.145], {
      rot: [0.38, 0, 0],
      name: `corolla-injector-${index + 1}`,
    });
    addBox(0.04, 0.024, 0.03, standard(0x0f172a, { roughness: 0.5 }), 'cor_fuel_injectors', [x, 0.8, 1.115], {
      selectable: false,
    });
  }

  for (const connector of COROLLA_HARNESS_CONNECTORS) {
    const connectorBranch = getCorollaHarnessBranch(connector.branchId);
    const accentHex = connectorBranch?.wireHex ?? 0x94a3b8;
    addRounded(0.056, 0.042, 0.04, 0.012, standard(0x64748b, { metalness: 0.55, roughness: 0.38 }), connector.id, [connector.position[0], connector.position[1], connector.position[2]], {
      name: `corolla-connector-${connector.id}`,
    });
    addBox(0.024, 0.014, 0.024, standard(accentHex, { roughness: 0.4, metalness: 0.2 }), connector.id, [
      connector.position[0],
      connector.position[1] + 0.026,
      connector.position[2],
    ], { selectable: false });
  }

  for (const branch of COROLLA_HARNESS_BRANCHES) {
    const wireMaterial = (): THREE.MeshStandardMaterial =>
      new THREE.MeshStandardMaterial({
        color: branch.wireHex,
        roughness: 0.36,
        metalness: 0.28,
        emissive: branch.wireHex,
        emissiveIntensity: 0.12,
      });
    for (const rawPath of branch.paths) {
      const path = rawPath.length === 2
        ? [
            rawPath[0],
            [
              (rawPath[0][0] + rawPath[1][0]) / 2,
              (rawPath[0][1] + rawPath[1][1]) / 2,
              (rawPath[0][2] + rawPath[1][2]) / 2,
            ] as Vec3Tuple,
            rawPath[1],
          ]
        : rawPath;
      addTube(path, 0.0085, wireMaterial(), branch.id, {
        harnessWire: true,
        name: `corolla-wire-${branch.id}`,
      }, Math.max(16, path.length * 10));
    }
    const clipPoint = branch.paths[0][Math.floor(branch.paths[0].length / 2)];
    addBox(0.032, 0.026, 0.03, standard(0x0f172a, { roughness: 0.65 }), branch.id, [clipPoint[0], clipPoint[1] + 0.012, clipPoint[2]], {
      selectable: false,
      name: `corolla-harness-clip-${branch.id}`,
    });
  }

  // ---------------------------------------------------------------------------
  // Educational interior
  // ---------------------------------------------------------------------------
  activeParent = interiorGroup;

  // Cabin floor / carpet and rear parcel shelf.
  addRounded(1.3, 0.06, 1.95, 0.03, standard(0x232a35, { roughness: 0.92 }), '', [0, 0.4, -0.13], {
    selectable: false,
    explode: false,
  });
  addRounded(1.26, 0.05, 0.42, 0.025, standard(0x2c3440, { roughness: 0.9 }), '', [0, 0.93, -1.28], {
    selectable: false,
    explode: false,
  });

  // Front seats and rear bench.
  for (const x of [-0.36, 0.36]) {
    addRounded(
      0.42,
      0.14,
      0.48,
      0.055,
      standard(0x1f2937, { roughness: 0.85 }),
      'cor_int_seats',
      [x, 0.65, -0.02],
    );
    addRounded(
      0.42,
      0.58,
      0.14,
      0.05,
      standard(0x1f2937, { roughness: 0.85 }),
      'cor_int_seats',
      [x, 0.95, -0.27],
      { rot: [-0.14, 0, 0] },
    );
    addRounded(
      0.25,
      0.16,
      0.11,
      0.035,
      standard(0x27303b, { roughness: 0.85 }),
      'cor_int_seats',
      [x, 1.27, -0.34],
      { rot: [-0.12, 0, 0] },
    );
  }
  addRounded(
    1.22,
    0.14,
    0.43,
    0.055,
    standard(0x1f2937, { roughness: 0.85 }),
    'cor_int_seats',
    [0, 0.65, -0.83],
  );
  addRounded(
    1.22,
    0.45,
    0.13,
    0.05,
    standard(0x1f2937, { roughness: 0.85 }),
    'cor_int_seats',
    [0, 0.93, -1.07],
    { rot: [-0.1, 0, 0] },
  );
  for (const x of [-0.38, 0.38]) {
    addRounded(
      0.24,
      0.14,
      0.1,
      0.03,
      standard(0x27303b, { roughness: 0.85 }),
      'cor_int_seats',
      [x, 1.18, -1.13],
      { rot: [-0.1, 0, 0] },
    );
  }

  // Dashboard, center stack and instrument binnacle.
  addRounded(
    1.4,
    0.2,
    0.34,
    0.06,
    standard(0x25303d, { roughness: 0.78 }),
    'cor_int_dashboard',
    [0, 0.89, 0.66],
  );
  addRounded(
    1.32,
    0.09,
    0.18,
    0.035,
    standard(0x344150, { roughness: 0.8 }),
    'cor_int_dashboard',
    [0, 0.98, 0.58],
  );
  addRounded(
    0.28,
    0.3,
    0.1,
    0.04,
    standard(0x111827, { roughness: 0.6 }),
    'cor_int_dashboard',
    [0, 0.74, 0.58],
    { rot: [-0.12, 0, 0] },
  );
  for (let i = 0; i < 3; i += 1) {
    addCylinder(
      0.025,
      0.025,
      0.02,
      standard(0x64748b, { metalness: 0.55, roughness: 0.4 }),
      'cor_int_dashboard',
      [-0.07 + i * 0.07, 0.72, 0.525],
      { rot: [Math.PI / 2, 0, 0] },
    );
  }
  addRounded(
    0.36,
    0.16,
    0.18,
    0.05,
    standard(0x1f2937, { roughness: 0.65 }),
    'cor_int_cluster',
    [-0.37, 0.98, 0.55],
  );
  if (clusterTexture) {
    addPlane(
      0.29,
      0.11,
      new THREE.MeshStandardMaterial({
        map: clusterTexture,
        emissive: 0x0e7490,
        emissiveIntensity: 0.25,
        roughness: 0.4,
      }),
      'cor_int_cluster',
      [-0.37, 0.98, 0.452],
      { rot: [0, Math.PI, 0], selectable: true },
    );
  } else {
    addPlane(
      0.29,
      0.11,
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x0e7490,
        emissiveIntensity: 0.55,
        roughness: 0.4,
      }),
      'cor_int_cluster',
      [-0.37, 0.98, 0.452],
      { rot: [0, Math.PI, 0], selectable: true },
    );
  }
  if (gearDisplayTexture) {
    addPlane(
      0.27,
      0.05,
      new THREE.MeshStandardMaterial({
        map: gearDisplayTexture.texture,
        emissive: 0x0e7490,
        emissiveIntensity: 0.3,
        roughness: 0.35,
      }),
      'cor_int_cluster',
      [-0.37, 0.945, 0.449],
      { rot: [0, Math.PI, 0], selectable: false, name: 'corolla-cluster-gear-display' },
    );
  }

  // Steering wheel and column.
  addTorus(
    0.175,
    0.024,
    standard(0x111827, { roughness: 0.7 }),
    'cor_int_steering',
    [-0.37, 0.95, 0.4],
    { rot: [-0.34, 0, 0] },
  );
  addRounded(
    0.29,
    0.032,
    0.035,
    0.012,
    standard(0x27303b, { roughness: 0.65 }),
    'cor_int_steering',
    [-0.37, 0.946, 0.407],
    { rot: [-0.34, 0, 0] },
  );
  addRounded(
    0.04,
    0.16,
    0.035,
    0.012,
    standard(0x27303b, { roughness: 0.65 }),
    'cor_int_steering',
    [-0.37, 0.87, 0.375],
    { rot: [-0.34, 0, 0] },
  );
  addCylinder(
    0.06,
    0.06,
    0.05,
    standard(0x1f2937, { roughness: 0.6 }),
    'cor_int_steering',
    [-0.37, 0.955, 0.425],
    { rot: [1.23, 0, 0] },
  );
  addCylinder(
    0.034,
    0.034,
    0.42,
    standard(0x374151, { roughness: 0.6 }),
    'cor_int_steering',
    [-0.37, 0.84, 0.68],
    { rot: [1.27, 0, 0] },
  );

  // Center console and armrest.
  addRounded(
    0.25,
    0.34,
    0.78,
    0.045,
    standard(0x222b36, { roughness: 0.82 }),
    'cor_int_console',
    [0, 0.58, 0.02],
  );
  addRounded(
    0.26,
    0.08,
    0.34,
    0.03,
    standard(0x334155, { roughness: 0.78 }),
    'cor_int_console',
    [0, 0.77, -0.22],
  );
  addCylinder(
    0.06,
    0.06,
    0.025,
    standard(0x0b1118, { roughness: 0.6 }),
    'cor_int_console',
    [0, 0.755, 0.12],
  );

  // Brake and accelerator pedals.
  addRounded(
    0.08,
    0.14,
    0.025,
    0.015,
    rubber(),
    'cor_int_pedals',
    [-0.5, 0.69, 0.77],
    { rot: [0.2, 0, 0] },
  );
  addRounded(
    0.075,
    0.2,
    0.022,
    0.015,
    rubber(),
    'cor_int_pedals',
    [-0.26, 0.64, 0.78],
    { rot: [0.22, 0, 0] },
  );
  addCylinder(
    0.014,
    0.014,
    0.16,
    standard(0x64748b, { metalness: 0.6 }),
    'cor_int_pedals',
    [-0.5, 0.77, 0.8],
    { rot: [0.45, 0, 0], selectable: false },
  );

  // ---------------------------------------------------------------------------
  // Configuration-dependent transaxle, equipment and cabin controls
  // ---------------------------------------------------------------------------
  const buildLockedGearSelectorAndPedals = (nextConfig: CorollaVehicleConfig): void => {
    activeParent = configInteriorGroup;
    shifterLeverGroup = null;
    clutchPedalMesh = null;
    if (nextConfig.transmission === 'C59') {
      // Manual selector boot and animated lever group.
      addRounded(
        0.14,
        0.06,
        0.18,
        0.025,
        standard(0x111827, { roughness: 0.78 }),
        'cor_int_shifter',
        [0, 0.62, 0.2],
      );
      shifterLeverGroup = new THREE.Group();
      shifterLeverGroup.name = 'corolla-shifter-lever';
      shifterBasePosition.set(0, 0.62, 0.2);
      shifterLeverGroup.position.copy(shifterBasePosition);
      configInteriorGroup.add(shifterLeverGroup);
      addCylinder(
        0.014,
        0.018,
        0.3,
        standard(0x94a3b8, { metalness: 0.65, roughness: 0.35 }),
        'cor_int_shifter',
        [0, 0.15, -0.02],
        { parent: shifterLeverGroup, rot: [0.15, 0, 0], selectable: false, explode: false, name: 'corolla-shifter-stick' },
      );
      addSphere(
        0.04,
        standard(0x334155, { roughness: 0.5 }),
        'cor_int_shifter',
        [0, 0.3, -0.04],
        { parent: shifterLeverGroup, explode: false, name: 'corolla-shifter-knob' },
      );
      // Clutch pedal and clutch start switch.
      clutchPedalBaseRotX = 0.2;
      clutchPedalMesh = addRounded(
        0.075,
        0.16,
        0.022,
        0.015,
        rubber(),
        'cor_int_pedals',
        [-0.64, 0.68, 0.77],
        { rot: [0.2, 0, 0], name: 'corolla-clutch-pedal' },
      );
      addCylinder(
        0.014,
        0.014,
        0.16,
        standard(0x64748b, { metalness: 0.6 }),
        'cor_int_pedals',
        [-0.64, 0.77, 0.8],
        { rot: [0.45, 0, 0], selectable: false },
      );
      addRounded(
        0.045,
        0.035,
        0.06,
        0.012,
        standard(0x475569, { roughness: 0.5 }),
        'cor_mt_clutch_start_sw',
        [-0.64, 0.83, 0.71],
      );
      addCylinder(
        0.013,
        0.013,
        0.055,
        standard(0xdc2626, { roughness: 0.45 }),
        'cor_mt_clutch_start_sw',
        [-0.64, 0.8, 0.745],
        { rot: [Math.PI / 2, 0, 0] },
      );
    } else {
      // Automatic selector boot with animated gate lever.
      addRounded(
        0.16,
        0.055,
        0.26,
        0.025,
        standard(0x111827, { roughness: 0.75 }),
        'cor_int_shifter',
        [0, 0.62, 0.18],
      );
      shifterLeverGroup = new THREE.Group();
      shifterLeverGroup.name = 'corolla-shifter-lever';
      shifterBasePosition.set(0, 0.62, 0.2);
      shifterLeverGroup.position.copy(shifterBasePosition);
      configInteriorGroup.add(shifterLeverGroup);
      addCylinder(
        0.016,
        0.022,
        0.21,
        standard(0x94a3b8, { metalness: 0.65, roughness: 0.35 }),
        'cor_int_shifter',
        [0, 0.12, 0],
        { parent: shifterLeverGroup, rot: [-0.18, 0, 0], selectable: false, explode: false, name: 'corolla-shifter-stick' },
      );
      addRounded(
        0.085,
        0.035,
        0.11,
        0.018,
        standard(0x334155, { roughness: 0.5 }),
        'cor_int_shifter',
        [0, 0.24, 0.02],
        { parent: shifterLeverGroup, explode: false, name: 'corolla-shifter-knob' },
      );
    }
    applyMechanismPose();
  };

  const buildTransaxle = (nextConfig: CorollaVehicleConfig): void => {
    activeParent = transaxleGroup;
    if (nextConfig.transmission === 'C59') {
      addRounded(
        0.34,
        0.32,
        0.38,
        0.07,
        standard(0x475569, { metalness: 0.55, roughness: 0.45 }),
        'cor_mt_c59',
        [-0.27, 0.56, 1.37],
      );
      addCylinder(
        0.18,
        0.18,
        0.11,
        standard(0x64748b, { metalness: 0.6, roughness: 0.42 }),
        'cor_mt_c59',
        [-0.06, 0.56, 1.37],
        { rot: [0, 0, Math.PI / 2] },
      );
      for (const z of [1.2, 1.54]) {
        addBox(
          0.24,
          0.055,
          0.04,
          standard(0x334155, { metalness: 0.5, roughness: 0.45 }),
          'cor_mt_c59',
          [-0.27, 0.56, z],
          { selectable: false },
        );
      }
      addCylinder(
        0.13,
        0.13,
        0.022,
        standard(0xb6c2ce, { metalness: 0.75, roughness: 0.3 }),
        'cor_mt_clutch_disc',
        [-0.005, 0.56, 1.37],
        { rot: [0, 0, Math.PI / 2] },
      );
      addTorus(
        0.1,
        0.022,
        standard(0x7f1d1d, { roughness: 0.55 }),
        'cor_mt_clutch_disc',
        [-0.022, 0.56, 1.37],
        { rot: [0, Math.PI / 2, 0] },
      );
      addCylinder(
        0.018,
        0.018,
        0.34,
        standard(0x94a3b8, { metalness: 0.65, roughness: 0.35 }),
        'cor_mt_c59',
        [-0.27, 0.75, 1.27],
        { rot: [0, 0, Math.PI / 2] },
      );
    } else {
      addRounded(
        0.38,
        0.34,
        0.4,
        0.075,
        standard(0x3f3a68, { metalness: 0.5, roughness: 0.48 }),
        'cor_at_a245e',
        [-0.27, 0.56, 1.37],
      );
      addCylinder(
        0.16,
        0.16,
        0.1,
        standard(0x8b8fb4, { metalness: 0.65, roughness: 0.36 }),
        'cor_at_torque_conv',
        [-0.04, 0.56, 1.37],
        { rot: [0, 0, Math.PI / 2] },
      );
      for (const z of [1.19, 1.55]) {
        addBox(
          0.25,
          0.055,
          0.04,
          standard(0x4c1d95, { metalness: 0.45, roughness: 0.45 }),
          'cor_at_a245e',
          [-0.27, 0.56, z],
          { selectable: false },
        );
      }
      addRounded(
        0.11,
        0.08,
        0.13,
        0.02,
        standard(0x1f2937, { roughness: 0.55 }),
        'cor_at_ect_solenoid',
        [-0.28, 0.78, 1.42],
      );
      addBox(
        0.055,
        0.025,
        0.045,
        standard(0xf59e0b, { roughness: 0.45 }),
        'cor_at_ect_solenoid',
        [-0.28, 0.835, 1.39],
        { selectable: false },
      );
      addRounded(
        0.11,
        0.09,
        0.025,
        0.015,
        standard(0x111827, { roughness: 0.55 }),
        'cor_at_pnp_sw',
        [-0.47, 0.64, 1.32],
      );
      addCylinder(
        0.016,
        0.016,
        0.16,
        standard(0xf59e0b, { roughness: 0.5 }),
        'cor_at_pnp_sw',
        [-0.49, 0.57, 1.32],
        { rot: [0, 0, -0.35] },
      );
    }
  };

  const buildEquipment = (nextConfig: CorollaVehicleConfig): void => {
    activeParent = equipmentGroup;
    if (nextConfig.abs === 'equipped') {
      addRounded(
        0.2,
        0.14,
        0.22,
        0.03,
        standard(0x475569, { metalness: 0.55, roughness: 0.42 }),
        'cor_abs_ecu',
        [0.49, 0.76, 1.03],
      );
      addRounded(
        0.17,
        0.05,
        0.17,
        0.015,
        standard(0x111827, { roughness: 0.5 }),
        'cor_abs_ecu',
        [0.49, 0.845, 1.03],
      );
      for (const side of [-1, 1]) {
        for (const axleZ of [1.3, -1.3]) {
          addRounded(
            0.055,
            0.055,
            0.07,
            0.012,
            standard(0xf97316, { roughness: 0.45 }),
            'cor_abs_sensors',
            [side * 0.68, 0.37, axleZ],
          );
        }
      }
      // Four simplified hydraulic lines from the ABS unit.
      addTube(
        [
          [0.45, 0.72, 1.0],
          [0.3, 0.62, 1.2],
          [0.12, 0.55, 1.32],
        ],
        0.012,
        standard(0x94a3b8, { metalness: 0.5, roughness: 0.45 }),
        'cor_abs_ecu',
        { selectable: false },
        12,
      );
    } else if (nextConfig.abs === 'not_equipped') {
      addRounded(
        0.11,
        0.1,
        0.11,
        0.025,
        standard(0xb45309, { metalness: 0.55, roughness: 0.42 }),
        'cor_noabs_prop_valve',
        [-0.2, 0.74, 1.01],
      );
      addCylinder(
        0.035,
        0.035,
        0.08,
        standard(0xf59e0b, { metalness: 0.5, roughness: 0.4 }),
        'cor_noabs_prop_valve',
        [-0.2, 0.79, 1.07],
        { rot: [Math.PI / 2, 0, 0] },
      );
    }

    if (nextConfig.moonRoof === 'equipped') {
      addPlane(
        0.72,
        0.46,
        new THREE.MeshStandardMaterial({
          color: 0x0ea5e9,
          transparent: true,
          opacity: 0.52,
          metalness: 0.35,
          roughness: 0.08,
          side: THREE.DoubleSide,
        }),
        'cor_opt_moonroof',
        [0, 1.482, 0.02],
        { rot: [-Math.PI / 2, 0, 0], bodyPanel: true, explode: false },
      );
      addRounded(
        0.8,
        0.02,
        0.54,
        0.015,
        standard(0x111827, { roughness: 0.55 }),
        'cor_opt_moonroof',
        [0, 1.47, 0.02],
        { bodyPanel: true, explode: false, selectable: false },
      );
    }
  };

  const rebuildConfigParts = (nextConfig: CorollaVehicleConfig): void => {
    configuredTransmission = nextConfig.transmission;
    clearGroup(transaxleGroup);
    clearGroup(equipmentGroup);
    clearGroup(configInteriorGroup);
    buildTransaxle(nextConfig);
    buildEquipment(nextConfig);
    buildLockedGearSelectorAndPedals(nextConfig);
    activeParent = root;
    applyVisibilityAndAppearance();
    highlightComponent(highlightedComponent);
    invalidateLabelCache();
  };

  buildTransaxle(config);
  buildEquipment(config);
  buildLockedGearSelectorAndPedals(config);
  activeParent = root;
  applyVisibilityAndAppearance();

  const handle: CorollaSceneHandle = {
    root,
    selectableMeshes,
    updateConfig: (nextConfig) => {
      rebuildConfigParts(nextConfig);
    },
    highlightComponent,
    dispose: () => {
      disposeObject3D(root);
      for (const texture of ownedTextures) texture.dispose();
      ownedTextures.length = 0;
      root.clear();
      componentMeshes.clear();
      bodyPanelMeshes.length = 0;
      bodyPanelEntries.length = 0;
      engineCasingEntries.length = 0;
      harnessWireEntries.length = 0;
      explodeEntries.length = 0;
      selectableMeshes.length = 0;
      labelCenterCache.clear();
    },
    setViewMode,
    setBodyState,
    setHiddenComponents: (hidden) => {
      hiddenComponents.clear();
      for (const id of hidden) hiddenComponents.add(id);
      applyVisibilityAndAppearance();
    },
    setSimulationState,
    setHarnessMode,
    update,
    getComponentBounds,
    projectLabel,
    getLabelComponentIds: () => [...componentMeshes.keys()],
  };

  return handle;
}
