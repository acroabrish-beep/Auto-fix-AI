import type * as THREE from 'three';

export interface CorollaPickHitLike {
  object: {
    visible?: boolean;
    userData?: {
      selectable?: unknown;
      componentId?: unknown;
    };
  };
}

/**
 * Choose the nearest selectable, active component hit. Educational shells and
 * non-component meshes are skipped even if a caller accidentally includes them
 * in the raycast target list.
 */
export function resolveCorollaPickFromHits(
  hits: readonly CorollaPickHitLike[],
  activeComponentIds: Iterable<string>,
): string | null {
  const activeIds = new Set(activeComponentIds);
  for (const hit of hits) {
    const data = hit.object.userData;
    if (!data || data.selectable === false || hit.object.visible === false) continue;
    if (typeof data.componentId === 'string' && activeIds.has(data.componentId)) {
      return data.componentId;
    }
  }
  return null;
}

/**
 * Raycast only active component geometry and return the resolved component ID.
 * The translucent body shell is not in `meshes`, so it cannot block the pick.
 */
export function raycastCorollaComponent(
  raycaster: THREE.Raycaster,
  meshes: readonly THREE.Object3D[],
  activeComponentIds: Iterable<string>,
): string | null {
  const hits = raycaster.intersectObjects(meshes as THREE.Object3D[], false);
  return resolveCorollaPickFromHits(hits, activeComponentIds);
}
