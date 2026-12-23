import * as THREE from 'three';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { getWorkshopPart, type WorkshopPartId, type WorkshopSystemId } from '../workshopData';
import { boundingBoxForObjects } from './partFocus';

/**
 * Floating HTML labels anchored to real 3D component positions.
 *
 * CSS2DRenderer projects each label from its scene-graph anchor every frame, so
 * labels stay attached during orbit, pan, zoom and camera changes. Visibility
 * adds distance, hood, system-filter, selected-only and overlap rules.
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
  behindVehicle: boolean;
}

export const LABEL_MIN_DISTANCE = 1.05;
export const LABEL_MAX_DISTANCE = 7.5;

export function shouldShowComponentLabel(input: LabelVisibilityInput): boolean {
  if (input.mode === 'hidden') return false;
  if (!input.hoodOpen) return false;
  if (input.distance < LABEL_MIN_DISTANCE || input.distance > LABEL_MAX_DISTANCE) return false;
  if (input.projectedZ < -1 || input.projectedZ > 1) return false;
  if (input.behindVehicle) return false;
  if (input.mode === 'selected' && input.selectedPart !== input.partId) return false;
  const part = getWorkshopPart(input.partId);
  if (!part) return false;
  if (input.system !== 'all' && part.system !== input.system) return false;
  return true;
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
  update: (camera: THREE.Camera, options: ComponentLabelOptions) => void;
  dispose: () => void;
}

export interface ComponentLabelDeps {
  container: HTMLElement;
  scene: THREE.Scene;
  car: THREE.Group;
  partMeshes: Map<WorkshopPartId, THREE.Mesh[]>;
  onSelect: (partId: WorkshopPartId) => void;
}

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
  const anchors: THREE.Object3D[] = [];
  car.updateMatrixWorld(true);

  for (const partId of COMPONENT_LABEL_IDS) {
    const meshes = partMeshes.get(partId) ?? [];
    if (meshes.length === 0) continue;
    const box = boundingBoxForObjects(meshes, false);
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
    anchor.add(object);
    labels.set(partId, object);
  }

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
  const vehicleCenter = new THREE.Vector3(0, 0.8, 0);
  const toLabel = new THREE.Vector3();
  const toCenter = new THREE.Vector3();
  let hadVisibleLabels = false;

  const update = (camera: THREE.Camera, options: ComponentLabelOptions): void => {
    car.updateWorldMatrix(true, true);
    camera.updateMatrixWorld();
    camera.getWorldDirection(cameraDirection);
    const centerDepth = toCenter.copy(vehicleCenter).sub(camera.position).dot(cameraDirection);
    const candidates: ScreenLabelCandidate[] = [];

    for (const [partId, object] of labels) {
      object.getWorldPosition(worldPosition);
      const distance = camera.position.distanceTo(worldPosition);
      projected.copy(worldPosition).project(camera);
      const labelDepth = toLabel.copy(worldPosition).sub(camera.position).dot(cameraDirection);
      // Practical far-side heuristic: only hide labels clearly beyond the
      // vehicle centre, not every label that is a few centimetres farther.
      const behindVehicle = labelDepth > centerDepth + 1.6;
      const visible = shouldShowComponentLabel({
        ...options,
        partId,
        distance,
        projectedZ: projected.z,
        behindVehicle,
      });
      if (!visible) {
        object.visible = false;
        continue;
      }
      candidates.push({
        partId,
        x: (projected.x * 0.5 + 0.5) * width,
        y: (-projected.y * 0.5 + 0.5) * height,
        distance,
      });
    }

    const layout = resolveLabelOverlap(candidates);
    let anyVisible = false;
    for (const [partId, object] of labels) {
      const entry = layout.get(partId);
      object.visible = entry?.visible ?? false;
      if (object.visible) anyVisible = true;
    }
    if (anyVisible || hadVisibleLabels) renderer.render(scene, camera);
    hadVisibleLabels = anyVisible;
  };

  const dispose = (): void => {
    element.removeEventListener('click', handleClick);
    element.remove();
    for (const anchor of anchors) anchor.removeFromParent();
    anchors.length = 0;
    labels.clear();
  };

  return { element, labels, setSize, update, dispose };
}
