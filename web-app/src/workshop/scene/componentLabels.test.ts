// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  COMPONENT_LABEL_IDS,
  createComponentLabels,
  resolveLabelOverlap,
  shouldShowComponentLabel,
} from './componentLabels';
import { getWorkshopPart, type WorkshopPartId } from '../workshopData';

function buildScene(): {
  scene: THREE.Scene;
  car: THREE.Group;
  partMeshes: Map<WorkshopPartId, THREE.Mesh[]>;
  container: HTMLDivElement;
} {
  const scene = new THREE.Scene();
  const car = new THREE.Group();
  scene.add(car);
  const partMeshes = new Map<WorkshopPartId, THREE.Mesh[]>();
  COMPONENT_LABEL_IDS.forEach((partId, index) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshBasicMaterial());
    mesh.position.set(-1 + (index % 4) * 0.6, 0.6 + Math.floor(index / 4) * 0.25, (index % 2) * 0.4);
    car.add(mesh);
    partMeshes.set(partId, [mesh]);
  });
  const container = document.createElement('div');
  Object.defineProperty(container, 'clientWidth', { value: 800 });
  Object.defineProperty(container, 'clientHeight', { value: 600 });
  document.body.appendChild(container);
  return { scene, car, partMeshes, container };
}

function testCamera(): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(45, 800 / 600, 0.1, 100);
  camera.position.set(3, 2, 3.5);
  camera.lookAt(0, 0.8, 0);
  camera.updateMatrixWorld();
  return camera;
}

describe('component label visibility and overlap', () => {
  const base = {
    partId: 'battery' as WorkshopPartId,
    distance: 3,
    projectedZ: 0,
    behindVehicle: false,
    mode: 'all' as const,
    system: 'all' as const,
    selectedPart: null,
    hoodOpen: true,
  };

  it('maps every required label to a real workshop part', () => {
    for (const partId of COMPONENT_LABEL_IDS) {
      expect(getWorkshopPart(partId), partId).not.toBeNull();
    }
    expect(COMPONENT_LABEL_IDS).toEqual(
      expect.arrayContaining(['battery', 'alternator', 'starter', 'fuseBox', 'radiator', 'coolantReservoir', 'airFilterBox', 'throttleBody', 'oilFillerCap', 'oilFilter', 'dipstick']),
    );
  });

  it('honours hidden, selected-only, system, hood, distance and occlusion rules', () => {
    expect(shouldShowComponentLabel(base)).toBe(true);
    expect(shouldShowComponentLabel({ ...base, mode: 'hidden' })).toBe(false);
    expect(shouldShowComponentLabel({ ...base, hoodOpen: false })).toBe(false);
    expect(shouldShowComponentLabel({ ...base, behindVehicle: true })).toBe(false);
    expect(shouldShowComponentLabel({ ...base, distance: 0.5 })).toBe(false);
    expect(shouldShowComponentLabel({ ...base, distance: 9 })).toBe(false);
    expect(shouldShowComponentLabel({ ...base, projectedZ: 2 })).toBe(false);
    expect(shouldShowComponentLabel({ ...base, mode: 'selected' })).toBe(false);
    expect(shouldShowComponentLabel({ ...base, mode: 'selected', selectedPart: 'battery' })).toBe(true);
    expect(shouldShowComponentLabel({ ...base, system: 'cooling' })).toBe(false);
    expect(shouldShowComponentLabel({ ...base, system: 'electrical' })).toBe(true);
  });

  it('hides the farther label when two labels overlap', () => {
    const layout = resolveLabelOverlap([
      { partId: 'battery', x: 100, y: 100, distance: 3 },
      { partId: 'alternator', x: 105, y: 102, distance: 1 },
      { partId: 'starter', x: 300, y: 100, distance: 4 },
    ]);
    expect(layout.get('alternator')?.visible).toBe(true);
    expect(layout.get('battery')?.visible).toBe(false);
    expect(layout.get('starter')?.visible).toBe(true);
  });
});

describe('component label renderer', () => {
  it('creates DOM labels, selects on click, follows the camera, filters and disposes', () => {
    const { scene, car, partMeshes, container } = buildScene();
    const onSelect = vi.fn();
    const handles = createComponentLabels({ container, scene, car, partMeshes, onSelect });
    const camera = testCamera();

    expect(handles.labels.size).toBe(COMPONENT_LABEL_IDS.length);
    expect(container.contains(handles.element)).toBe(true);

    handles.update(camera, { mode: 'all', system: 'all', selectedPart: null, hoodOpen: true });
    expect([...handles.labels.values()].filter((label) => label.visible).length).toBeGreaterThan(0);

    handles.update(camera, { mode: 'selected', system: 'all', selectedPart: 'battery', hoodOpen: true });
    const battery = handles.labels.get('battery')!;
    expect(battery.visible).toBe(true);
    const batteryButton = battery.element as HTMLButtonElement;
    expect(batteryButton.dataset.labelPart).toBe('battery');
    expect(batteryButton.getAttribute('aria-label')).toMatch(/Select .* in the 3D workshop/);
    batteryButton.focus();
    expect(document.activeElement).toBe(batteryButton);
    batteryButton.click();
    expect(onSelect).toHaveBeenCalledWith('battery');

    handles.update(camera, { mode: 'hidden', system: 'all', selectedPart: null, hoodOpen: true });
    expect([...handles.labels.values()].every((label) => !label.visible)).toBe(true);

    handles.update(camera, { mode: 'all', system: 'cooling', selectedPart: null, hoodOpen: true });
    for (const [partId, label] of handles.labels) {
      if (label.visible) expect(getWorkshopPart(partId)?.system).toBe('cooling');
    }

    handles.update(camera, { mode: 'selected', system: 'all', selectedPart: 'battery', hoodOpen: true });
    expect(battery.visible).toBe(true);
    expect([...handles.labels.entries()].filter(([partId, label]) => partId !== 'battery' && label.visible)).toHaveLength(0);
    const transformBefore = batteryButton.style.transform;
    camera.position.set(4, 2.4, 4);
    camera.lookAt(0, 0.8, 0);
    camera.updateMatrixWorld();
    handles.update(camera, { mode: 'selected', system: 'all', selectedPart: 'battery', hoodOpen: true });
    expect(batteryButton.style.transform).not.toBe(transformBefore);

    handles.dispose();
    expect(container.contains(handles.element)).toBe(false);
    expect(handles.labels.size).toBe(0);
    expect(car.children.filter((child) => child.userData.componentLabelAnchor)).toHaveLength(0);
  });
});
