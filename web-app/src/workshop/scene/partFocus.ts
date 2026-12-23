import * as THREE from 'three';

/** True only when the object and every ancestor are visible. */
export function isObjectVisibleInHierarchy(object: THREE.Object3D): boolean {
  let current: THREE.Object3D | null = object;
  while (current) {
    if (!current.visible) return false;
    current = current.parent;
  }
  return true;
}

/** Bounding box of the supplied objects, optionally skipping hidden subtrees. */
export function boundingBoxForObjects(
  objects: readonly THREE.Object3D[],
  visibleOnly = true,
): THREE.Box3 {
  const box = new THREE.Box3();
  for (const object of objects) {
    if (visibleOnly && !isObjectVisibleInHierarchy(object)) continue;
    box.expandByObject(object);
  }
  return box;
}

export interface CameraFocusGoal {
  target: [number, number, number];
  position: [number, number, number];
}

/**
 * Camera position/target that frames the selected component while preserving
 * the current viewing direction. Returns null when nothing is visible.
 */
export function cameraFocusGoal(
  objects: readonly THREE.Object3D[],
  cameraPosition: THREE.Vector3,
  cameraTarget: THREE.Vector3,
  minDistance = 0.9,
): CameraFocusGoal | null {
  const box = boundingBoxForObjects(objects);
  if (box.isEmpty()) return null;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const direction = new THREE.Vector3().subVectors(cameraPosition, cameraTarget);
  if (direction.lengthSq() < 1e-6) direction.set(1, 0.6, 1);
  direction.normalize();
  const distance = Math.max(minDistance, size.length() * 2.2);
  const position = center.clone().addScaledVector(direction, distance);
  return {
    target: [center.x, center.y, center.z],
    position: [position.x, position.y, position.z],
  };
}
