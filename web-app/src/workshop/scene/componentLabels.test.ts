// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  COMPONENT_LABEL_IDS,
  createComponentLabels,
  isAnchorOccluded,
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
    mesh.userData.partId = partId;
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

function buildOcclusionScene(): {
  camera: THREE.PerspectiveCamera;
  nearMesh: THREE.Mesh;
  farMesh: THREE.Mesh;
  body: THREE.Mesh;
  occluders: THREE.Mesh[];
  nearWorld: THREE.Vector3;
  farWorld: THREE.Vector3;
} {
  const scene = new THREE.Scene();
  const car = new THREE.Group();
  scene.add(car);
  const nearMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.3, 0.3),
    new THREE.MeshBasicMaterial(),
  );
  nearMesh.position.set(0, 0, 0.55);
  car.add(nearMesh);
  const farMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.3, 0.3),
    new THREE.MeshBasicMaterial(),
  );
  farMesh.position.set(0, 0, -0.55);
  car.add(farMesh);
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.7, 0.7),
    new THREE.MeshBasicMaterial(),
  );
  car.add(body);
  car.updateMatrixWorld(true);

  const camera = new THREE.PerspectiveCamera(45, 4 / 3, 0.1, 100);
  camera.position.set(0, 0.2, 3);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();

  const occluders: THREE.Mesh[] = [];
  car.traverse((object) => {
    if (object instanceof THREE.Mesh) occluders.push(object);
  });
  return {
    camera,
    nearMesh,
    farMesh,
    body,
    occluders,
    nearWorld: nearMesh.getWorldPosition(new THREE.Vector3()),
    farWorld: farMesh.getWorldPosition(new THREE.Vector3()),
  };
}

describe('component label visibility and overlap', () => {
  const base = {
    partId: 'battery' as WorkshopPartId,
    distance: 3,
    projectedZ: 0,
    occluded: false,
    partVisible: true,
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
    expect(shouldShowComponentLabel({ ...base, partVisible: false })).toBe(false);
    expect(shouldShowComponentLabel({ ...base, occluded: true })).toBe(false);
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

describe('component label line-of-sight occlusion', () => {
  it('keeps a near-side label visible and blocks a far-side label behind vehicle geometry', () => {
    const { camera, nearMesh, farMesh, occluders, nearWorld, farWorld } = buildOcclusionScene();
    const cameraPosition = camera.getWorldPosition(new THREE.Vector3());
    const raycaster = new THREE.Raycaster();

    expect(
      isAnchorOccluded({
        cameraPosition,
        anchorWorld: nearWorld,
        ownMeshes: new Set([nearMesh]),
        occluders,
        raycaster,
      }),
    ).toBe(false);
    expect(
      isAnchorOccluded({
        cameraPosition,
        anchorWorld: farWorld,
        ownMeshes: new Set([farMesh]),
        occluders,
        raycaster,
      }),
    ).toBe(true);
  });

  it('excludes the own component, helpers and transparent effects from occlusion', () => {
    const { camera, nearMesh, body, occluders, nearWorld } = buildOcclusionScene();
    const cameraPosition = camera.getWorldPosition(new THREE.Vector3());
    const raycaster = new THREE.Raycaster();

    // Without excluding its own mesh, the ray to the box center hits its front face.
    expect(
      isAnchorOccluded({
        cameraPosition,
        anchorWorld: nearWorld,
        ownMeshes: new Set(),
        occluders,
        raycaster,
      }),
    ).toBe(true);

    const blocker = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.8, 0.1),
      new THREE.MeshBasicMaterial(),
    );
    blocker.position.set(0, 0.1, 1.4);
    blocker.updateMatrixWorld(true);
    const all = [...occluders, blocker];
    expect(
      isAnchorOccluded({
        cameraPosition,
        anchorWorld: nearWorld,
        ownMeshes: new Set([nearMesh]),
        occluders: all,
        raycaster,
      }),
    ).toBe(true);
    blocker.userData.ignoreLabelOcclusion = true;
    expect(
      isAnchorOccluded({
        cameraPosition,
        anchorWorld: nearWorld,
        ownMeshes: new Set([nearMesh]),
        occluders: all,
        raycaster,
      }),
    ).toBe(false);
    blocker.userData.ignoreLabelOcclusion = false;
    const transparent = blocker.material as THREE.MeshBasicMaterial;
    transparent.transparent = true;
    transparent.opacity = 0.25;
    expect(
      isAnchorOccluded({
        cameraPosition,
        anchorWorld: nearWorld,
        ownMeshes: new Set([nearMesh]),
        occluders: all,
        raycaster,
      }),
    ).toBe(false);
    expect(body.material).toBeInstanceOf(THREE.MeshBasicMaterial);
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

    handles.update(
      camera,
      { mode: 'all', system: 'all', selectedPart: null, hoodOpen: true },
      1000,
    );
    expect([...handles.labels.values()].filter((label) => label.visible).length).toBeGreaterThan(0);

    handles.update(
      camera,
      { mode: 'selected', system: 'all', selectedPart: 'alternator', hoodOpen: true },
      1100,
    );
    const alternator = handles.labels.get('alternator')!;
    expect(alternator.visible).toBe(true);
    const alternatorButton = alternator.element as HTMLButtonElement;
    expect(alternatorButton.dataset.labelPart).toBe('alternator');
    expect(alternatorButton.getAttribute('aria-label')).toMatch(/Select .* in the 3D workshop/);
    alternatorButton.focus();
    expect(document.activeElement).toBe(alternatorButton);
    alternatorButton.click();
    expect(onSelect).toHaveBeenCalledWith('alternator');

    handles.update(
      camera,
      { mode: 'hidden', system: 'all', selectedPart: null, hoodOpen: true },
      1200,
    );
    expect([...handles.labels.values()].every((label) => !label.visible)).toBe(true);

    handles.update(
      camera,
      { mode: 'all', system: 'cooling', selectedPart: null, hoodOpen: true },
      1300,
    );
    for (const [partId, label] of handles.labels) {
      if (label.visible) expect(getWorkshopPart(partId)?.system).toBe('cooling');
    }

    handles.update(
      camera,
      { mode: 'selected', system: 'all', selectedPart: 'alternator', hoodOpen: true },
      1400,
    );
    expect(alternator.visible).toBe(true);
    expect([...handles.labels.entries()].filter(([partId, label]) => partId !== 'alternator' && label.visible)).toHaveLength(0);
    const transformBefore = alternatorButton.style.transform;
    camera.position.set(4, 2.4, 4);
    camera.lookAt(0, 0.8, 0);
    camera.updateMatrixWorld();
    handles.update(
      camera,
      { mode: 'selected', system: 'all', selectedPart: 'alternator', hoodOpen: true },
      1500,
    );
    expect(alternatorButton.style.transform).not.toBe(transformBefore);

    handles.dispose();
    expect(container.contains(handles.element)).toBe(false);
    expect(handles.element.childElementCount).toBe(0);
    expect(alternatorButton.isConnected).toBe(false);
    expect(handles.labels.size).toBe(0);
    expect(car.children.filter((child) => child.userData.componentLabelAnchor)).toHaveLength(0);
    onSelect.mockClear();
    alternatorButton.click();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('skips raycasts while labels are Off or the hood is closed', () => {
    const { scene, car, partMeshes, container } = buildScene();
    const raycast = vi.spyOn(partMeshes.get('battery')![0], 'raycast');
    const handles = createComponentLabels({
      container,
      scene,
      car,
      partMeshes,
      onSelect: vi.fn(),
    });
    const camera = testCamera();
    const options = { mode: 'all' as const, system: 'all' as const, selectedPart: null };

    handles.update(camera, { ...options, mode: 'hidden', hoodOpen: true }, 1000);
    expect(raycast).not.toHaveBeenCalled();
    expect([...handles.labels.values()].every((label) => !label.visible)).toBe(true);

    handles.update(camera, { ...options, hoodOpen: false }, 1100);
    expect(raycast).not.toHaveBeenCalled();
    expect([...handles.labels.values()].every((label) => !label.visible)).toBe(true);

    handles.update(camera, { ...options, hoodOpen: true }, 1200);
    expect(raycast).toHaveBeenCalled();
    expect([...handles.labels.values()].some((label) => label.visible)).toBe(true);

    handles.dispose();
  });

  it('hides all engine labels while the hood is closed and reveals them when it opens', () => {
    const { scene, car, partMeshes, container } = buildScene();
    const handles = createComponentLabels({
      container,
      scene,
      car,
      partMeshes,
      onSelect: vi.fn(),
    });
    const camera = testCamera();
    const options = { mode: 'all' as const, system: 'all' as const, selectedPart: null };

    handles.update(camera, { ...options, hoodOpen: true }, 1000);
    expect([...handles.labels.values()].filter((label) => label.visible).length).toBeGreaterThan(0);

    handles.update(camera, { ...options, hoodOpen: false }, 1100);
    expect([...handles.labels.values()].every((label) => !label.visible)).toBe(true);

    handles.update(camera, { ...options, hoodOpen: true }, 1200);
    expect([...handles.labels.values()].filter((label) => label.visible).length).toBeGreaterThan(0);

    handles.dispose();
  });

  it('keeps selected labels predictable, follows component movement and hides hidden parts', () => {
    const { scene, car, partMeshes, container } = buildScene();
    const handles = createComponentLabels({
      container,
      scene,
      car,
      partMeshes,
      onSelect: vi.fn(),
    });
    const camera = testCamera();
    const selectedOptions = {
      mode: 'selected' as const,
      system: 'all' as const,
      selectedPart: 'alternator' as WorkshopPartId,
      hoodOpen: true,
    };

    handles.update(camera, selectedOptions, 1000);
    const alternator = handles.labels.get('alternator')!;
    const alternatorButton = alternator.element as HTMLButtonElement;
    expect(alternator.visible).toBe(true);
    expect(
      [...handles.labels.entries()].filter(([partId, label]) => partId !== 'alternator' && label.visible),
    ).toHaveLength(0);

    const transformBefore = alternatorButton.style.transform;
    partMeshes.get('alternator')![0].position.z += 0.8;
    handles.update(camera, selectedOptions, 1100);
    expect(alternator.visible).toBe(true);
    expect(alternatorButton.style.transform).not.toBe(transformBefore);

    partMeshes.get('alternator')![0].visible = false;
    handles.update(camera, selectedOptions, 1200);
    expect(alternator.visible).toBe(false);

    partMeshes.get('alternator')![0].visible = true;
    handles.update(camera, selectedOptions, 1400);
    expect(alternator.visible).toBe(true);

    handles.dispose();
  });

  it('occludes a blocked label and applies a short stability delay before toggling visibility', () => {
    const { scene, car, partMeshes, container } = buildScene();
    const blocker = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.7, 0.7),
      new THREE.MeshBasicMaterial(),
    );
    blocker.position.set(1.3, 1.3, 1.95);
    blocker.visible = false;
    car.add(blocker);
    const handles = createComponentLabels({
      container,
      scene,
      car,
      partMeshes,
      onSelect: vi.fn(),
    });
    const camera = testCamera();
    const options = {
      mode: 'selected' as const,
      system: 'all' as const,
      selectedPart: 'alternator' as WorkshopPartId,
      hoodOpen: true,
    };
    const alternator = handles.labels.get('alternator')!;

    handles.update(camera, options, 1000);
    expect(alternator.visible).toBe(true);

    blocker.visible = true;
    handles.update(camera, options, 1200);
    expect(alternator.visible).toBe(true); // new occlusion state is pending
    handles.update(camera, options, 1400);
    expect(alternator.visible).toBe(false);

    blocker.visible = false;
    handles.update(camera, options, 1600);
    expect(alternator.visible).toBe(false); // new clear state is pending
    handles.update(camera, options, 1800);
    expect(alternator.visible).toBe(true);

    handles.dispose();
  });
});
