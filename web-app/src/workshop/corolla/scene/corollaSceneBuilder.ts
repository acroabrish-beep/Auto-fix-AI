import * as THREE from 'three';
import type { CorollaVehicleConfig } from '../corollaData';

export interface CorollaSceneHandle {
  root: THREE.Group;
  selectableMeshes: THREE.Mesh[];
  updateConfig: (config: CorollaVehicleConfig) => void;
  highlightComponent: (componentId: string | null) => void;
  dispose: () => void;
}

function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        m.dispose();
      }
    }
  });
}

function makeBox(
  w: number,
  h: number,
  d: number,
  color: number,
  componentId: string,
  pos: [number, number, number],
  opacity = 1,
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.45,
    metalness: 0.25,
    transparent: opacity < 1,
    opacity,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.userData.componentId = componentId;
  mesh.userData.baseColor = color;
  return mesh;
}

function makeCylinder(
  rTop: number,
  rBot: number,
  h: number,
  color: number,
  componentId: string,
  pos: [number, number, number],
  rotZ = 0,
): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(rTop, rBot, h, 20);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.4 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.z = rotZ;
  mesh.userData.componentId = componentId;
  mesh.userData.baseColor = color;
  return mesh;
}

export function buildCorollaScene(initialConfig: CorollaVehicleConfig): CorollaSceneHandle {
  const root = new THREE.Group();
  root.name = 'corolla-2004-workshop-root';

  const baseGroup = new THREE.Group();
  const transaxleGroup = new THREE.Group();
  const equipmentGroup = new THREE.Group();
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'corolla-2004-educational-interior';
  root.add(baseGroup, transaxleGroup, equipmentGroup, interiorGroup);

  // Educational 4-door sedan body shell (translucent)
  baseGroup.add(makeBox(1.7, 0.95, 4.53, 0x334155, 'cor_edu_body_shell', [0, 0.72, 0], 0.16));

  // 1ZZ-FE Engine Assembly (front-transverse)
  baseGroup.add(makeBox(0.58, 0.46, 0.42, 0x94a3b8, 'cor_eng_1zzfe', [0.15, 0.58, 1.35]));
  baseGroup.add(makeBox(0.54, 0.14, 0.36, 0xcbd5e1, 'cor_eng_cyl_head', [0.15, 0.88, 1.35]));

  // Cooling & Electrical
  baseGroup.add(makeBox(0.75, 0.42, 0.08, 0x38bdf8, 'cor_cool_radiator', [0, 0.52, 1.92]));
  baseGroup.add(makeBox(0.24, 0.2, 0.18, 0x1e293b, 'cor_start_battery', [-0.55, 0.62, 1.55]));
  baseGroup.add(makeCylinder(0.08, 0.08, 0.22, 0x64748b, 'cor_start_starter', [0.1, 0.42, 1.12], Math.PI / 2));
  baseGroup.add(makeCylinder(0.09, 0.09, 0.16, 0xe2e8f0, 'cor_chg_alternator', [0.48, 0.62, 1.48], Math.PI / 2));
  baseGroup.add(makeBox(0.18, 0.22, 0.14, 0x475569, 'cor_elec_ecm', [-0.45, 0.78, 0.95]));
  baseGroup.add(makeBox(0.22, 0.14, 0.28, 0x0f172a, 'cor_elec_er_rb', [-0.58, 0.68, 1.78]));

  // Suspension, Brakes, Steering
  baseGroup.add(makeCylinder(0.05, 0.05, 0.48, 0xf59e0b, 'cor_susp_front_strut', [-0.68, 0.52, 1.3]));
  baseGroup.add(makeCylinder(0.05, 0.05, 0.48, 0xf59e0b, 'cor_susp_front_strut', [0.68, 0.52, 1.3]));
  baseGroup.add(makeBox(1.38, 0.08, 0.1, 0xf59e0b, 'cor_susp_rear_beam', [0, 0.3, -1.3]));
  baseGroup.add(makeCylinder(0.15, 0.15, 0.05, 0xef4444, 'cor_brk_front_disc', [-0.74, 0.32, 1.3], Math.PI / 2));
  baseGroup.add(makeCylinder(0.15, 0.15, 0.05, 0xef4444, 'cor_brk_front_disc', [0.74, 0.32, 1.3], Math.PI / 2));
  baseGroup.add(makeCylinder(0.14, 0.14, 0.07, 0xdc2626, 'cor_brk_rear_drum', [-0.73, 0.32, -1.3], Math.PI / 2));
  baseGroup.add(makeCylinder(0.14, 0.14, 0.07, 0xdc2626, 'cor_brk_rear_drum', [0.73, 0.32, -1.3], Math.PI / 2));
  baseGroup.add(makeBox(1.05, 0.06, 0.08, 0x22c55e, 'cor_steer_rack', [0, 0.34, 1.18]));

  // Non-selectable educational cabin geometry used by the interior camera preset.
  interiorGroup.add(makeBox(1.28, 0.1, 0.3, 0x1e293b, '', [0, 0.86, 0.64]));
  interiorGroup.add(makeBox(0.44, 0.16, 0.06, 0x38bdf8, '', [0, 0.93, 0.5]));
  const steeringWheel = makeCylinder(0.15, 0.15, 0.04, 0x475569, '', [-0.36, 0.8, 0.34]);
  steeringWheel.rotation.x = Math.PI / 2;
  interiorGroup.add(steeringWheel);
  interiorGroup.add(makeBox(0.46, 0.56, 0.48, 0x0b1220, '', [-0.36, 0.55, -0.42]));
  interiorGroup.add(makeBox(0.46, 0.56, 0.48, 0x0b1220, '', [0.36, 0.55, -0.42]));
  interiorGroup.add(makeBox(0.48, 0.2, 0.18, 0x475569, '', [0, 0.46, 0.34]));

  const selectableMeshes: THREE.Mesh[] = [];

  function rebuildSelectableList(): void {
    selectableMeshes.length = 0;
    root.traverse((child) => {
      if (child instanceof THREE.Mesh && child.userData.componentId) {
        selectableMeshes.push(child);
      }
    });
  }

  function updateConfig(config: CorollaVehicleConfig): void {
    // Clear & dispose previous transaxle meshes (C59 vs A245E mutual exclusion)
    disposeObject3D(transaxleGroup);
    transaxleGroup.clear();

    if (config.transmission === 'C59') {
      transaxleGroup.add(makeBox(0.38, 0.34, 0.38, 0x3b82f6, 'cor_mt_c59', [-0.28, 0.52, 1.35]));
      transaxleGroup.add(makeCylinder(0.14, 0.14, 0.06, 0x60a5fa, 'cor_mt_clutch_disc', [-0.08, 0.52, 1.35], Math.PI / 2));
    } else {
      transaxleGroup.add(makeBox(0.46, 0.38, 0.44, 0xa855f7, 'cor_at_a245e', [-0.3, 0.52, 1.35]));
      transaxleGroup.add(makeCylinder(0.16, 0.16, 0.12, 0xc084fc, 'cor_at_torque_conv', [-0.06, 0.52, 1.35], Math.PI / 2));
      transaxleGroup.add(makeBox(0.16, 0.1, 0.14, 0xe879f9, 'cor_at_ect_solenoid', [-0.32, 0.74, 1.35]));
    }

    // Clear & dispose previous equipment meshes
    disposeObject3D(equipmentGroup);
    equipmentGroup.clear();

    if (config.abs === 'equipped') {
      equipmentGroup.add(makeBox(0.16, 0.16, 0.14, 0xf97316, 'cor_abs_ecu', [0.58, 0.68, 1.72]));
    } else if (config.abs === 'not_equipped') {
      equipmentGroup.add(makeBox(0.1, 0.1, 0.08, 0xfbbf24, 'cor_noabs_prop_valve', [0.48, 0.64, 1.05]));
    }

    if (config.moonRoof === 'equipped') {
      equipmentGroup.add(makeBox(0.76, 0.04, 0.48, 0x06b6d4, 'cor_opt_moonroof', [0, 1.22, 0.1], 0.45));
    }

    rebuildSelectableList();
  }

  function highlightComponent(componentId: string | null): void {
    for (const mesh of selectableMeshes) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mesh.userData.componentId === componentId) {
        mat.emissive.setHex(0x2563eb);
        mat.emissiveIntensity = 0.65;
      } else {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    }
  }

  updateConfig(initialConfig);

  return {
    root,
    selectableMeshes,
    updateConfig,
    highlightComponent,
    dispose: () => {
      disposeObject3D(root);
      root.clear();
      selectableMeshes.length = 0;
    },
  };
}
