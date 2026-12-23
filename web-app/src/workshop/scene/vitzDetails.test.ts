import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildVitzExteriorDetails } from './vitzDetails';

function testMaterials() {
  return {
    body: new THREE.MeshPhysicalMaterial({ color: 0x184a74 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x0b1118 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xb8c2cc, metalness: 0.8 }),
    amber: new THREE.MeshStandardMaterial({ color: 0xf59e0b }),
    red: new THREE.MeshStandardMaterial({ color: 0xef4444 }),
  };
}

describe('XP130-inspired exterior details', () => {
  it('attaches a named, inspectable detail group without claiming an OEM asset', () => {
    const car = new THREE.Group();
    const handles = buildVitzExteriorDetails({ car, materials: testMaterials() });
    expect(handles.group.parent).toBe(car);
    expect(handles.group.name).toBe('xp130-inspired-exterior-details');
    for (const name of [
      'xp130-front-emblem',
      'xp130-rear-emblem',
      'xp130-fuel-filler-door',
      'xp130-high-mount-stop-lamp',
      'xp130-door-seam-left-1',
      'xp130-side-sill-right',
      'xp130-front-lip',
    ]) {
      expect(handles.namedParts.has(name), name).toBe(true);
    }
    expect(handles.namedParts.size).toBeGreaterThan(20);
    expect(handles.group.children.length).toBe(handles.namedParts.size);
  });
});
