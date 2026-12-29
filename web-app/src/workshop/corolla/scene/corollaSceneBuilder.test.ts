import { describe, expect, it } from 'vitest';
import {
  COROLLA_DEFAULT_CONFIG,
  filterCorollaComponents,
  type CorollaVehicleConfig,
} from '../corollaData';
import { buildCorollaScene, COROLLA_EDU_BODY_SHELL_ID } from './corollaSceneBuilder';
import * as THREE from 'three';

function stepPanelMotion(handle: ReturnType<typeof buildCorollaScene>, steps = 60): void {
  for (let index = 0; index < steps; index += 1) handle.update(0.1);
}

describe('corollaSceneBuilder', () => {
  it('swaps C59 and A245E meshes cleanly and disposes resources', () => {
    const handle = buildCorollaScene({ ...COROLLA_DEFAULT_CONFIG, transmission: 'C59' });
    expect(handle.root.getObjectByName('corolla-2004-educational-interior')).toBeTruthy();
    expect(handle.selectableMeshes.some((m) => m.userData.componentId === 'cor_mt_c59')).toBe(true);
    expect(handle.selectableMeshes.some((m) => m.userData.componentId === 'cor_at_a245e')).toBe(false);

    handle.updateConfig({ ...COROLLA_DEFAULT_CONFIG, transmission: 'A245E', abs: 'equipped' });
    expect(handle.selectableMeshes.some((m) => m.userData.componentId === 'cor_at_a245e')).toBe(true);
    expect(handle.selectableMeshes.some((m) => m.userData.componentId === 'cor_mt_c59')).toBe(false);
    expect(handle.selectableMeshes.some((m) => m.userData.componentId === 'cor_abs_ecu')).toBe(true);

    handle.dispose();
    expect(handle.selectableMeshes.length).toBe(0);
    expect(handle.root.children.length).toBe(0);
  });

  it('provides a visible selectable target and bounds for every active supported component', () => {
    const configs: CorollaVehicleConfig[] = [
      COROLLA_DEFAULT_CONFIG,
      { transmission: 'C59', grade: 'CE', abs: 'equipped', moonRoof: 'equipped' },
      { transmission: 'A245E', grade: 'LE', abs: 'not_equipped', moonRoof: 'not_equipped' },
    ];

    for (const config of configs) {
      const handle = buildCorollaScene(config);
      const activeComponents = filterCorollaComponents(config, false);
      const selectableIds = new Set(
        handle.selectableMeshes
          .map((mesh) => mesh.userData.componentId)
          .filter((id): id is string => typeof id === 'string'),
      );
      const missing = activeComponents
        .map((component) => component.id)
        .filter((componentId) => !selectableIds.has(componentId));

      expect(missing, `missing selectable targets for ${JSON.stringify(config)}`).toEqual([]);

      for (const component of activeComponents) {
        const bounds = handle.getComponentBounds(component.id);
        expect(bounds, `missing bounds for ${component.id}`).not.toBeNull();
        expect(bounds!.radius).toBeGreaterThan(0.05);
      }

      expect(handle.getLabelComponentIds()).toEqual(expect.arrayContaining(activeComponents.map((component) => component.id)));
      handle.dispose();
    }
  });

  it('supports normal, X-ray, cutaway and exploded view modes', () => {
    const handle = buildCorollaScene(COROLLA_DEFAULT_CONFIG);
    const root = handle.root;
    const bodyPanel = handle.selectableMeshes.find(
      (mesh) => mesh.userData.componentId === COROLLA_EDU_BODY_SHELL_ID && mesh.userData.bodyPanel,
    );
    expect(bodyPanel).toBeTruthy();
    const bodyMaterial = bodyPanel!.material as THREE.MeshStandardMaterial;
    const normalOpacity = bodyMaterial.opacity;

    handle.setViewMode('xray');
    expect(bodyMaterial.transparent).toBe(true);
    expect(bodyMaterial.opacity).toBeLessThanOrEqual(0.2);

    handle.setViewMode('cutaway');
    expect(handle.selectableMeshes.some((mesh) => mesh.userData.componentId === COROLLA_EDU_BODY_SHELL_ID)).toBe(false);

    const engineMesh = handle.selectableMeshes.find((mesh) => mesh.userData.componentId === 'cor_eng_1zzfe');
    expect(engineMesh).toBeTruthy();
    const before = engineMesh!.getWorldPosition(new THREE.Vector3()).toArray();
    handle.setViewMode('exploded');
    const after = engineMesh!.getWorldPosition(new THREE.Vector3()).toArray();
    expect(after).not.toEqual(before);
    expect(handle.selectableMeshes.some((mesh) => mesh.userData.componentId === COROLLA_EDU_BODY_SHELL_ID)).toBe(true);

    handle.setViewMode('normal');
    expect(bodyMaterial.transparent).toBe(false);
    expect(bodyMaterial.opacity).toBe(normalOpacity);
    handle.dispose();
  });

  it('animates hood, doors and trunk, and respects hidden component targets', () => {
    const handle = buildCorollaScene(COROLLA_DEFAULT_CONFIG);
    const hood = handle.root.getObjectByName('corolla-2004-hood-pivot');
    const trunk = handle.root.getObjectByName('corolla-2004-trunk-pivot');
    const door = handle.root.getObjectByName('corolla-2004-doorFR-pivot');
    expect(hood && trunk && door).toBeTruthy();

    handle.setBodyState({ hoodOpen: true, doorsOpen: true, trunkOpen: true });
    stepPanelMotion(handle);
    expect(Math.abs(hood!.rotation.x)).toBeGreaterThan(0.5);
    expect(Math.abs(trunk!.rotation.x)).toBeGreaterThan(0.5);
    expect(Math.abs(door!.rotation.y)).toBeGreaterThan(0.5);

    handle.setHiddenComponents(new Set(['cor_eng_1zzfe']));
    expect(handle.selectableMeshes.some((mesh) => mesh.userData.componentId === 'cor_eng_1zzfe')).toBe(false);
    expect(handle.getComponentBounds('cor_eng_1zzfe')).not.toBeNull();

    handle.setHiddenComponents(new Set());
    expect(handle.selectableMeshes.some((mesh) => mesh.userData.componentId === 'cor_eng_1zzfe')).toBe(true);
    handle.dispose();
  });

  it('highlights the selected component and restores base emissive appearance', () => {
    const handle = buildCorollaScene(COROLLA_DEFAULT_CONFIG);
    const engineMesh = handle.selectableMeshes.find((mesh) => mesh.userData.componentId === 'cor_eng_1zzfe');
    expect(engineMesh).toBeTruthy();
    const material = engineMesh!.material as THREE.MeshStandardMaterial;
    const baseEmissive = material.emissive.getHex();
    const baseIntensity = material.emissiveIntensity;

    handle.highlightComponent('cor_eng_1zzfe');
    expect(material.emissive.getHex()).toBe(0x38bdf8);
    expect(material.emissiveIntensity).toBeGreaterThan(0.5);

    handle.highlightComponent(null);
    expect(material.emissive.getHex()).toBe(baseEmissive);
    expect(material.emissiveIntensity).toBe(baseIntensity);
    handle.dispose();
  });

  it('shows educational internals in cutaway/internal/exploded views and animates moving parts', () => {
    const handle = buildCorollaScene(COROLLA_DEFAULT_CONFIG);
    const internals = handle.root.getObjectByName('corolla-engine-internals');
    const crank = handle.root.getObjectByName('corolla-crank-group');
    const piston = handle.root.getObjectByName('corolla-piston-1');
    const rod = handle.root.getObjectByName('corolla-connecting-rod-1');
    const intakeCam = handle.root.getObjectByName('corolla-intake-cam');
    const exhaustCam = handle.root.getObjectByName('corolla-exhaust-cam');
    const timingChain = handle.root.getObjectByName('corolla-timing-chain');
    const oil = handle.root.getObjectByName('corolla-oil-circulation');
    const droplet = handle.root.getObjectByName('corolla-oil-droplet-1');
    const pinion = handle.root.getObjectByName('corolla-starter-pinion');
    expect(internals && crank && piston && rod && oil).toBeTruthy();
    expect(intakeCam && exhaustCam && timingChain && droplet && pinion).toBeTruthy();
    expect(timingChain!.name).toBe('corolla-timing-chain');

    expect(internals!.visible).toBe(false);
    for (const mode of ['cutaway', 'engineInternal', 'exploded', 'xray'] as const) {
      handle.setViewMode(mode);
      expect(internals!.visible, `${mode} should reveal internals`).toBe(true);
    }

    // In pure Internal mechanism view the engine casing is hidden; when harness
    // overlay is activated, the routed harness and sensors become visible/selectable.
    handle.setViewMode('engineInternal');
    expect(handle.selectableMeshes.some((mesh) => mesh.userData.componentId === 'cor_eng_1zzfe')).toBe(
      false,
    );
    expect(handle.selectableMeshes.some((mesh) => mesh.userData.componentId === 'cor_harness_sensor')).toBe(
      false,
    );
    expect(handle.selectableMeshes.some((mesh) => mesh.userData.componentId === 'cor_sensor_ckp')).toBe(
      false,
    );

    handle.setHarnessMode('overlay');
    expect(handle.selectableMeshes.some((mesh) => mesh.userData.componentId === 'cor_harness_sensor')).toBe(
      true,
    );
    expect(handle.selectableMeshes.some((mesh) => mesh.userData.componentId === 'cor_sensor_ckp')).toBe(
      true,
    );

    // Selecting a sensor highlights it cyan and its matching harness branch amber.
    handle.highlightComponent('cor_sensor_ckp');
    const sensorMesh = handle.selectableMeshes.find(
      (mesh) => mesh.userData.componentId === 'cor_sensor_ckp',
    );
    const sensorBranchMesh = handle.selectableMeshes.find(
      (mesh) => mesh.userData.componentId === 'cor_harness_sensor',
    );
    expect(sensorMesh && sensorBranchMesh).toBeTruthy();
    expect((sensorMesh!.material as THREE.MeshStandardMaterial).emissive.getHex()).toBe(0x38bdf8);
    expect((sensorBranchMesh!.material as THREE.MeshStandardMaterial).emissive.getHex()).toBe(
      0xf59e0b,
    );

    // Running simulation advances crank, cams, pistons/rods, sprockets and oil droplets.
    handle.setViewMode('cutaway');
    handle.setHarnessMode('normal');
    handle.setSimulationState({
      keyState: 'running',
      rpm: 1800,
      throttlePct: 30,
      gear: '1',
      clutchPressed: false,
      drivingEnabled: true,
    });
    expect(oil!.visible).toBe(true);
    const crankBefore = crank!.rotation.x;
    const pistonBefore = piston!.position.y;
    const rodBefore = rod!.rotation.x;
    const camBefore = intakeCam!.rotation.x;
    const exhaustCamBefore = exhaustCam!.rotation.x;
    const oilBefore = droplet!.position.clone();
    for (let index = 0; index < 6; index += 1) handle.update(0.1);
    expect(crank!.rotation.x).not.toBeCloseTo(crankBefore, 4);
    expect(piston!.position.y).not.toBeCloseTo(pistonBefore, 4);
    expect(rod!.rotation.x).not.toBeCloseTo(rodBefore, 4);
    expect(intakeCam!.rotation.x).not.toBeCloseTo(camBefore, 4);
    expect(exhaustCam!.rotation.x).not.toBeCloseTo(exhaustCamBefore, 4);
    expect(droplet!.position.distanceTo(oilBefore)).toBeGreaterThan(0.0001);

    // Starter pinion visibly shifts during cranking and retracts when off.
    const pinionBase = pinion!.position.x;
    handle.setSimulationState({
      keyState: 'cranking',
      rpm: 260,
      throttlePct: 0,
      gear: 'N',
      clutchPressed: true,
      drivingEnabled: false,
    });
    handle.update(0.3);
    expect(pinion!.position.x).toBeGreaterThan(pinionBase);
    handle.setSimulationState({
      keyState: 'off',
      rpm: 0,
      throttlePct: 0,
      gear: 'N',
      clutchPressed: false,
      drivingEnabled: false,
    });
    for (let index = 0; index < 20; index += 1) handle.update(0.1);
    expect(pinion!.position.x).toBeCloseTo(pinionBase, 2);
    expect(oil!.visible).toBe(false);
    expect(handle.root.getObjectByName('corolla-2004-engine-bay')!.position.y).toBeCloseTo(-0.13, 5);
    handle.dispose();
  });

  it('animates the C59 shifter and clutch pedal, and switches gated A245E selector geometry', () => {
    const handle = buildCorollaScene({ ...COROLLA_DEFAULT_CONFIG, transmission: 'C59' });
    const lever = handle.root.getObjectByName('corolla-shifter-lever');
    const pedal = handle.root.getObjectByName('corolla-clutch-pedal');
    expect(lever && pedal).toBeTruthy();
    const neutral = lever!.position.clone();
    const pedalBase = pedal!.rotation.x;

    handle.setSimulationState({
      keyState: 'running',
      rpm: 900,
      throttlePct: 10,
      gear: '3',
      clutchPressed: true,
      drivingEnabled: false,
    });
    expect(lever!.position.z).not.toBeCloseTo(neutral.z, 4);
    handle.update(0.4);
    expect(pedal!.rotation.x).toBeGreaterThan(pedalBase + 0.1);

    handle.setSimulationState({
      keyState: 'running',
      rpm: 900,
      throttlePct: 10,
      gear: 'R',
      clutchPressed: false,
      drivingEnabled: false,
    });
    expect(lever!.position.x).toBeGreaterThan(neutral.x);
    for (let index = 0; index < 20; index += 1) handle.update(0.1);
    expect(pedal!.rotation.x).toBeCloseTo(pedalBase, 2);

    handle.updateConfig({ ...COROLLA_DEFAULT_CONFIG, transmission: 'A245E' });
    const autoLever = handle.root.getObjectByName('corolla-shifter-lever');
    expect(autoLever).toBeTruthy();
    expect(handle.root.getObjectByName('corolla-clutch-pedal')).toBeUndefined();
    const autoPark = autoLever!.position.clone();
    handle.setSimulationState({
      keyState: 'running',
      rpm: 900,
      throttlePct: 10,
      gear: 'D',
      clutchPressed: true,
      drivingEnabled: true,
    });
    expect(autoLever!.position.z).toBeLessThan(autoPark.z);
    handle.dispose();
  });

  it('projects labels from component bounds and hides labels for missing components', () => {
    const handle = buildCorollaScene(COROLLA_DEFAULT_CONFIG);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(3.2, 2, 3.6);
    camera.lookAt(0, 0.55, 0.2);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();

    const projected = handle.projectLabel('cor_eng_1zzfe', camera, 800, 600);
    expect(projected).not.toBeNull();
    expect(Number.isFinite(projected!.x)).toBe(true);
    expect(Number.isFinite(projected!.y)).toBe(true);
    expect(projected!.distance).toBeGreaterThan(0);
    expect(handle.projectLabel('missing_component', camera, 800, 600)).toBeNull();
    handle.dispose();
  });
});
