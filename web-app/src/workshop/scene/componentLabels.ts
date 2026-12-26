import * as THREE from 'three';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { getWorkshopPart, type WorkshopPartId, type WorkshopSystemId } from '../workshopData';
import { isObjectVisibleInHierarchy } from './partFocus';

/**
 * Floating HTML labels anchored to real 3D component positions.
 *
 * CSS2DRenderer projects each label from its scene-graph anchor every frame, so
 * labels stay attached during orbit, pan, zoom and component movement.
 * Visibility adds distance, hood, system-filter, selected-only and overlap
 * rules. Line-of-sight occlusion is a CPU raycast from the camera to each label
 * anchor against visible vehicle meshes: it avoids overdrawing labels through
 * the body/other components, but it is not a depth-buffer visibility test.
 */

export const COMPONENT_LABEL_IDS = [
  'battery',
  'alternator',
  'starter',
  'fuseBox',
  'radiator',
  'coolantReservoir',
  'airFilterBox',
  'throttleBody',
  'oilFillerCap',
  'oilFilter',
  'dipstick',
] as const satisfies readonly WorkshopPartId[];

export type LabelMode = 'all' | 'selected' | 'hidden';

export interface ComponentLabelOptions {
  mode: LabelMode;
  system: WorkshopSystemId | 'all';
  selectedPart: WorkshopPartId | null;
  hoodOpen: boolean;
}

export interface LabelVisibilityInput extends ComponentLabelOptions {
  partId: WorkshopPartId;
  distance: number;
  projectedZ: number;
  /** True when visible vehicle geometry blocks the camera-to-anchor ray. */
  occluded: boolean;
  /** False when every mesh belonging to this component is hidden/removed. */
  partVisible?: boolean;
}

export const LABEL_MIN_DISTANCE = 1.05;
export const LABEL_MAX_DISTANCE = 7.5;
/** Minimum time between occlusion raycast passes while camera/scene moves. */
export const LABEL_OCCLUSION_INTERVAL_MS = 120;
/** Time a new occlusion state must persist before it changes label visibility. */
export const LABEL_OCCLUSION_STABILITY_MS = 150;

export function shouldShowComponentLabel(input: LabelVisibilityInput): boolean {
  if (input.mode === 'hidden') return false;
  if (!input.hoodOpen) return false;
  if (input.partVisible === false) return false;
  if (input.distance < LABEL_MIN_DISTANCE || input.distance > LABEL_MAX_DISTANCE) return false;
  if (input.projectedZ < -1 || input.projectedZ > 1) return false;
  if (input.occluded) return false;
  if (input.mode === 'selected' && input.selectedPart !== input.partId) return false;
  const part = getWorkshopPart(input.partId);
  if (!part) return false;
  if (input.system !== 'all' && part.system !== input.system) return false;
  return true;
}

export interface AnchorOcclusionQuery {
  cameraPosition: THREE.Vector3;
  anchorWorld: THREE.Vector3;
  /** Meshes of the label's own component; excluded so it cannot block itself. */
  ownMeshes: ReadonlySet<THREE.Mesh>;
  /** Vehicle meshes (body, engine bay, etc.) that can block line of sight. */
  occluders: THREE.Mesh[];
  raycaster?: THREE.Raycaster;
}

function materialBlocksLineOfSight(
  mesh: THREE.Mesh,
  hit: THREE.Intersection<THREE.Object3D>,
): boolean {
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const material = materials[hit.face?.materialIndex ?? 0] ?? materials[0];
  if (!material) return false;
  if (material.blending === THREE.AdditiveBlending) return false;
  if (material.transparent && material.opacity < 0.6) return false;
  if (material.transparent && material.depthWrite === false) return false;
  return true;
}

/**
 * True when another visible vehicle mesh intersects the segment from the camera
 * to the component anchor before it reaches the anchor. Geometry is tested in
 * world space; hidden objects, helpers flagged with
 * `userData.ignoreLabelOcclusion`, own-part meshes and transparent effects are
 * ignored.
 */
export function isAnchorOccluded({
  cameraPosition,
  anchorWorld,
  ownMeshes,
  occluders,
  raycaster = new THREE.Raycaster(),
}: AnchorOcclusionQuery): boolean {
  const distance = cameraPosition.distanceTo(anchorWorld);
  if (distance <= 0.001) return false;

  const direction = new THREE.Vector3().subVectors(anchorWorld, cameraPosition).divideScalar(distance);
  raycaster.set(cameraPosition, direction);
  raycaster.near = 0.02;
  raycaster.far = Math.max(0.02, distance - 0.025);

  const hits = raycaster.intersectObjects(occluders, false);
  for (const hit of hits) {
    if (hit.distance > raycaster.far) continue;
    const mesh = hit.object;
    if (!(mesh instanceof THREE.Mesh)) continue;
    if (ownMeshes.has(mesh)) continue;
    if (mesh.userData.ignoreLabelOcclusion === true) continue;
    if (!isObjectVisibleInHierarchy(mesh)) continue;
    if (!materialBlocksLineOfSight(mesh, hit)) continue;
    return true;
  }
  return false;
}

export interface ScreenLabelCandidate {
  partId: WorkshopPartId;
  x: number;
  y: number;
  distance: number;
}

export interface LabelLayoutEntry {
  visible: boolean;
  x: number;
  y: number;
}

/**
 * Greedy nearest-first screen-space de-overlap. Labels are anchored above their
 * component, so the reserved rectangle sits above the projected point.
 */
export function resolveLabelOverlap(
  candidates: readonly ScreenLabelCandidate[],
  labelWidth = 96,
  labelHeight = 20,
): Map<WorkshopPartId, LabelLayoutEntry> {
  const placed: Array<{ left: number; right: number; top: number; bottom: number }> = [];
  const result = new Map<WorkshopPartId, LabelLayoutEntry>();
  for (const candidate of [...candidates].sort((a, b) => a.distance - b.distance)) {
    const rect = {
      left: candidate.x - labelWidth / 2,
      right: candidate.x + labelWidth / 2,
      top: candidate.y - labelHeight,
      bottom: candidate.y,
    };
    const overlaps = placed.some(
      (other) =>
        !(rect.right < other.left || rect.left > other.right || rect.bottom < other.top || rect.top > other.bottom),
    );
    result.set(candidate.partId, { visible: !overlaps, x: candidate.x, y: candidate.y });
    if (!overlaps) placed.push(rect);
  }
  return result;
}

const SYSTEM_LABEL_STYLES: Record<string, string> = {
  engine: 'border-amber-400/50 bg-amber-950/85 text-amber-100',
  electrical: 'border-cyan-400/50 bg-cyan-950/85 text-cyan-100',
  cooling: 'border-sky-400/50 bg-sky-950/85 text-sky-100',
  air: 'border-violet-400/50 bg-violet-950/85 text-violet-100',
  lubrication: 'border-emerald-400/50 bg-emerald-950/85 text-emerald-100',
};

export interface ComponentLabelHandles {
  element: HTMLElement;
  labels: Map<WorkshopPartId, CSS2DObject>;
  setSize: (width: number, height: number) => void;
  /** `now` is optional for deterministic tests; it defaults to `performance.now()`. */
  update: (camera: THREE.Camera, options: ComponentLabelOptions, now?: number) => void;
  dispose: () => void;
}

export interface ComponentLabelDeps {
  container: HTMLElement;
  scene: THREE.Scene;
  car: THREE.Group;
  partMeshes: Map<WorkshopPartId, THREE.Mesh[]>;
  onSelect: (partId: WorkshopPartId) => void;
}

interface LabelRuntime {
  partId: WorkshopPartId;
  object: CSS2DObject;
  anchor: THREE.Object3D;
  meshes: THREE.Mesh[];
  ownMeshes: Set<THREE.Mesh>;
  anchorWorld: THREE.Vector3;
  lastRaycastAnchor: THREE.Vector3;
  hasAnchorSnapshot: boolean;
  measuredOccluded: boolean;
  displayedOccluded: boolean;
  hasDisplayedMeasurement: boolean;
  pendingOccluded: boolean | null;
  pendingSince: number;
  wasPreEligible: boolean;
}

const SCENE_MATRIX_EPSILON = 0.002;
const ANCHOR_MOVE_EPSILON_SQ = 0.01 * 0.01;

export function createComponentLabels({
  container,
  scene,
  car,
  partMeshes,
  onSelect,
}: ComponentLabelDeps): ComponentLabelHandles {
  const renderer = new CSS2DRenderer();
  const element = renderer.domElement;
  Object.assign(element.style, {
    position: 'absolute',
    top: '0',
    left: '0',
    pointerEvents: 'none',
    overflow: 'hidden',
    zIndex: '2',
  });
  container.appendChild(element);

  const labels = new Map<WorkshopPartId, CSS2DObject>();
  const runtimes: LabelRuntime[] = [];
  const anchors: THREE.Object3D[] = [];
  car.updateMatrixWorld(true);

  for (const partId of COMPONENT_LABEL_IDS) {
    const meshes = partMeshes.get(partId) ?? [];
    if (meshes.length === 0) continue;
    const box = new THREE.Box3();
    for (const mesh of meshes) box.expandByObject(mesh);
    if (box.isEmpty()) continue;
    const center = box.getCenter(new THREE.Vector3());
    car.worldToLocal(center);
    const anchor = new THREE.Object3D();
    anchor.name = `component-label-anchor-${partId}`;
    anchor.userData.componentLabelAnchor = true;
    anchor.position.copy(center);
    car.add(anchor);
    anchors.push(anchor);

    const part = getWorkshopPart(partId);
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.labelPart = partId;
    button.textContent = part?.label ?? partId;
    button.setAttribute('aria-label', `Select ${part?.label ?? partId} in the 3D workshop`);
    const style = SYSTEM_LABEL_STYLES[part?.system ?? ''] ?? 'border-white/25 bg-slate-950/85 text-slate-100';
    button.className = `pointer-events-auto -translate-y-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[9px] font-bold shadow-lg backdrop-blur transition-colors hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 ${style}`;
    button.style.display = 'none';

    const object = new CSS2DObject(button);
    object.name = `component-label-${partId}`;
    object.center.set(0.5, 1);
    object.visible = false;
    anchor.add(object);
    labels.set(partId, object);

    runtimes.push({
      partId,
      object,
      anchor,
      meshes,
      ownMeshes: new Set(meshes),
      anchorWorld: new THREE.Vector3(),
      lastRaycastAnchor: new THREE.Vector3(),
      hasAnchorSnapshot: false,
      measuredOccluded: false,
      displayedOccluded: false,
      hasDisplayedMeasurement: false,
      pendingOccluded: null,
      pendingSince: 0,
      wasPreEligible: false,
    });
  }

  // Collect the vehicle's blocking meshes once; dynamic visibility and
  // transforms are checked during raycasts and dirty-change detection.
  const occluders: THREE.Mesh[] = [];
  car.traverse((object) => {
    if (object instanceof THREE.Mesh && object.userData.ignoreLabelOcclusion !== true) {
      occluders.push(object);
    }
  });
  const occluderMatrices = new Float32Array(occluders.length * 16);
  const occluderVisible = new Array<boolean>(occluders.length).fill(false);
  let sceneSnapshotValid = false;

  const sceneSnapshotChanged = (): boolean => {
    if (!sceneSnapshotValid) return true;
    for (let i = 0; i < occluders.length; i += 1) {
      const mesh = occluders[i];
      if (isObjectVisibleInHierarchy(mesh) !== occluderVisible[i]) return true;
      const matrix = mesh.matrixWorld.elements;
      const offset = i * 16;
      for (let j = 0; j < 16; j += 1) {
        if (Math.abs(matrix[j] - occluderMatrices[offset + j]) > SCENE_MATRIX_EPSILON) return true;
      }
    }
    return false;
  };

  const captureSceneSnapshot = (): void => {
    for (let i = 0; i < occluders.length; i += 1) {
      const mesh = occluders[i];
      occluderVisible[i] = isObjectVisibleInHierarchy(mesh);
      occluderMatrices.set(mesh.matrixWorld.elements, i * 16);
    }
    sceneSnapshotValid = true;
  };

  const handleClick = (event: MouseEvent): void => {
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-label-part]');
    const partId = target?.dataset.labelPart as WorkshopPartId | undefined;
    if (
      partId &&
      (COMPONENT_LABEL_IDS as readonly string[]).includes(partId) &&
      labels.has(partId)
    ) {
      onSelect(partId);
    }
  };
  element.addEventListener('click', handleClick);

  let width = Math.max(1, container.clientWidth || 1);
  let height = Math.max(1, container.clientHeight || 1);
  const setSize = (nextWidth: number, nextHeight: number): void => {
    width = Math.max(1, nextWidth);
    height = Math.max(1, nextHeight);
    renderer.setSize(width, height);
  };
  setSize(width, height);

  const cameraDirection = new THREE.Vector3();
  const worldPosition = new THREE.Vector3();
  const projected = new THREE.Vector3();
  const toLabel = new THREE.Vector3();
  const cameraPosition = new THREE.Vector3();
  const cameraQuaternion = new THREE.Quaternion();
  const lastCameraPosition = new THREE.Vector3();
  const lastCameraQuaternion = new THREE.Quaternion();
  const anchorBox = new THREE.Box3();
  const anchorCenter = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  let cameraSnapshotValid = false;
  let lastRaycastAt = -Infinity;
  let occlusionDirty = true;
  let lastOptionKey = '';
  let hadVisibleLabels = false;

  const refreshDisplayedOcclusion = (
    runtime: LabelRuntime,
    now: number,
    immediate: boolean,
  ): void => {
    if (!runtime.hasDisplayedMeasurement) {
      runtime.displayedOccluded = runtime.measuredOccluded;
      runtime.hasDisplayedMeasurement = true;
      runtime.pendingOccluded = null;
      return;
    }
    if (immediate) {
      runtime.displayedOccluded = runtime.measuredOccluded;
      runtime.pendingOccluded = null;
      return;
    }
    if (runtime.measuredOccluded === runtime.displayedOccluded) {
      runtime.pendingOccluded = null;
      return;
    }
    if (runtime.pendingOccluded !== runtime.measuredOccluded) {
      runtime.pendingOccluded = runtime.measuredOccluded;
      runtime.pendingSince = now;
      return;
    }
    if (now - runtime.pendingSince >= LABEL_OCCLUSION_STABILITY_MS) {
      runtime.displayedOccluded = runtime.measuredOccluded;
      runtime.pendingOccluded = null;
    }
  };

  const update = (
    camera: THREE.Camera,
    options: ComponentLabelOptions,
    now = typeof performance !== 'undefined' ? performance.now() : Date.now(),
  ): void => {
    const optionKey = `${options.mode}|${options.system}|${options.selectedPart ?? ''}|${options.hoodOpen ? '1' : '0'}`;
    const optionChanged = optionKey !== lastOptionKey;
    lastOptionKey = optionKey;
    if (optionChanged) occlusionDirty = true;

    // Closed hood / labels-off are the common cost-free cases: hide DOM labels
    // without updating anchors, hashing occluders or casting any rays.
    if (options.mode === 'hidden' || !options.hoodOpen) {
      for (const runtime of runtimes) {
        runtime.wasPreEligible = false;
        runtime.object.visible = false;
      }
      if (hadVisibleLabels) renderer.render(scene, camera);
      hadVisibleLabels = false;
      return;
    }

    car.updateWorldMatrix(true, true);
    camera.updateMatrixWorld();
    camera.getWorldDirection(cameraDirection);
    camera.getWorldPosition(cameraPosition);
    camera.getWorldQuaternion(cameraQuaternion);

    if (
      !cameraSnapshotValid ||
      lastCameraPosition.distanceToSquared(cameraPosition) > 1e-6 ||
      Math.abs(lastCameraQuaternion.dot(cameraQuaternion)) < 1 - 1e-7
    ) {
      occlusionDirty = true;
    }
    if (sceneSnapshotChanged()) occlusionDirty = true;

    const preCandidates: Array<{
      runtime: LabelRuntime;
      x: number;
      y: number;
      distance: number;
    }> = [];

    for (const runtime of runtimes) {
      anchorBox.makeEmpty();
      for (const mesh of runtime.meshes) anchorBox.expandByObject(mesh);
      let preEligible = false;
      if (!anchorBox.isEmpty()) {
        anchorBox.getCenter(anchorCenter);
        car.worldToLocal(anchorCenter);
        runtime.anchor.position.copy(anchorCenter);
        runtime.anchor.updateWorldMatrix(true, false);
        runtime.object.getWorldPosition(runtime.anchorWorld);

        const distance = cameraPosition.distanceTo(runtime.anchorWorld);
        projected.copy(runtime.anchorWorld).project(camera);
        const inFront = toLabel.copy(runtime.anchorWorld).sub(cameraPosition).dot(cameraDirection) > 0;
        const partVisible = runtime.meshes.some((mesh) => isObjectVisibleInHierarchy(mesh));

        preEligible =
          inFront &&
          shouldShowComponentLabel({
            ...options,
            partId: runtime.partId,
            distance,
            projectedZ: projected.z,
            occluded: false,
            partVisible,
          });

        if (preEligible) {
          if (!runtime.wasPreEligible || !runtime.hasAnchorSnapshot) occlusionDirty = true;
          if (
            runtime.hasAnchorSnapshot &&
            runtime.lastRaycastAnchor.distanceToSquared(runtime.anchorWorld) > ANCHOR_MOVE_EPSILON_SQ
          ) {
            occlusionDirty = true;
          }
          preCandidates.push({
            runtime,
            x: (projected.x * 0.5 + 0.5) * width,
            y: (-projected.y * 0.5 + 0.5) * height,
            distance,
          });
        }
      }
      if (!preEligible) {
        runtime.wasPreEligible = false;
        runtime.object.visible = false;
      }
    }

    if (preCandidates.length === 0) {
      if (hadVisibleLabels) renderer.render(scene, camera);
      hadVisibleLabels = false;
      return;
    }

    const forceMeasurement =
      optionChanged ||
      !cameraSnapshotValid ||
      !sceneSnapshotValid ||
      preCandidates.some(({ runtime }) => !runtime.wasPreEligible || !runtime.hasDisplayedMeasurement);
    const intervalElapsed = now - lastRaycastAt >= LABEL_OCCLUSION_INTERVAL_MS;
    const shouldMeasure =
      (occlusionDirty || forceMeasurement) && (forceMeasurement || intervalElapsed);

    if (shouldMeasure) {
      for (const { runtime } of preCandidates) {
        const occluded = isAnchorOccluded({
          cameraPosition,
          anchorWorld: runtime.anchorWorld,
          ownMeshes: runtime.ownMeshes,
          occluders,
          raycaster,
        });
        runtime.measuredOccluded = occluded;
        runtime.lastRaycastAnchor.copy(runtime.anchorWorld);
        runtime.hasAnchorSnapshot = true;
        refreshDisplayedOcclusion(runtime, now, forceMeasurement);
      }
      lastRaycastAt = now;
      lastCameraPosition.copy(cameraPosition);
      lastCameraQuaternion.copy(cameraQuaternion);
      cameraSnapshotValid = true;
      captureSceneSnapshot();
      occlusionDirty = false;
    } else {
      for (const { runtime } of preCandidates) {
        refreshDisplayedOcclusion(runtime, now, false);
      }
    }

    for (const { runtime } of preCandidates) runtime.wasPreEligible = true;

    const candidates: ScreenLabelCandidate[] = preCandidates
      .filter(({ runtime }) => !runtime.displayedOccluded)
      .map(({ runtime, x, y, distance }) => ({ partId: runtime.partId, x, y, distance }));

    const layout = resolveLabelOverlap(candidates);
    let anyVisible = false;
    for (const runtime of runtimes) {
      const entry = layout.get(runtime.partId);
      runtime.object.visible = entry?.visible ?? false;
      if (runtime.object.visible) anyVisible = true;
    }
    if (anyVisible || hadVisibleLabels) renderer.render(scene, camera);
    hadVisibleLabels = anyVisible;
  };

  const dispose = (): void => {
    element.removeEventListener('click', handleClick);
    element.replaceChildren();
    element.remove();
    for (const anchor of anchors) anchor.removeFromParent();
    anchors.length = 0;
    labels.clear();
    runtimes.length = 0;
    occluders.length = 0;
  };

  return { element, labels, setSize, update, dispose };
}
