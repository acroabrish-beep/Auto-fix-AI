import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { boundingBoxForObjects, cameraFocusGoal, isObjectVisibleInHierarchy } from './partFocus';

describe('workshop part focus helpers', () => {
  it('ignores objects inside hidden parents', () => {
    const parent = new THREE.Group();
    const visible = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    const hidden = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    parent.add(visible, hidden);
    hidden.visible = false;
    expect(isObjectVisibleInHierarchy(visible)).toBe(true);
    expect(isObjectVisibleInHierarchy(hidden)).toBe(false);
    parent.visible = false;
    expect(isObjectVisibleInHierarchy(visible)).toBe(false);
  });

  it('builds a bounding box and frames the component from the current direction', () => {
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2));
    left.position.set(-0.2, 0.5, 0);
    const right = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2));
    right.position.set(0.2, 0.5, 0);
    const box = boundingBoxForObjects([left, right]);
    expect(box.getCenter(new THREE.Vector3()).x).toBeCloseTo(0);
    expect(box.getSize(new THREE.Vector3()).x).toBeCloseTo(0.6);

    const goal = cameraFocusGoal([left, right], new THREE.Vector3(3, 2, 3), new THREE.Vector3(0, 0.5, 0));
    expect(goal).not.toBeNull();
    expect(goal?.target[0]).toBeCloseTo(0);
    const position = new THREE.Vector3(...goal!.position);
    const target = new THREE.Vector3(...goal!.target);
    expect(position.distanceTo(target)).toBeGreaterThan(0.9);
    expect(boundingBoxForObjects([]).isEmpty()).toBe(true);
    expect(cameraFocusGoal([], new THREE.Vector3(), new THREE.Vector3())).toBeNull();
  });
});
