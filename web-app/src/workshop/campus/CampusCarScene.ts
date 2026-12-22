import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  createBatteryLabelTexture,
  createFloorTexture,
  createStudioEnvironment,
  isSoftwareWebGL,
  type EnvironmentBundle,
} from '../scene/textures';

export interface CampusCarState {
  hoodOpen: boolean;
  doorsOpen: boolean;
  trunkOpen: boolean;
  jacked: boolean;
  engineOn: boolean;
  highlightPart: string | null;
}

export interface CampusCarSceneOptions {
  mount: HTMLElement;
  onSelectPart?: (partId: string | null) => void;
  onError?: (message: string) => void;
  initialState?: Partial<CampusCarState>;
}

const DEFAULT_CAMERA = new THREE.Vector3(4.9, 2.75, 5.4);
const DEFAULT_TARGET = new THREE.Vector3(0, 0.72, 0);

function isObjectVisible(object: THREE.Object3D): boolean {
  let current: THREE.Object3D | null = object;
  while (current) {
    if (!current.visible) return false;
    current = current.parent;
  }
  return true;
}

interface CampusMaterials {
  paint: THREE.MeshPhysicalMaterial;
  glass: THREE.MeshPhysicalMaterial;
  darkGlass: THREE.MeshPhysicalMaterial;
  trim: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  engineMetal: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial;
  red: THREE.MeshStandardMaterial;
  yellow: THREE.MeshStandardMaterial;
  orange: THREE.MeshStandardMaterial;
  blue: THREE.MeshStandardMaterial;
  blackPlastic: THREE.MeshStandardMaterial;
  fabric: THREE.MeshStandardMaterial;
  ceramic: THREE.MeshStandardMaterial;
  headlight: THREE.MeshStandardMaterial;
  taillight: THREE.MeshStandardMaterial;
  screen: THREE.MeshStandardMaterial;
  coolant: THREE.MeshPhysicalMaterial;
  overlay: THREE.MeshStandardMaterial;
}

export class CampusCarScene {
  private readonly mount: HTMLElement;
  private readonly onSelectPart?: (partId: string | null) => void;

  private ready = false;
  private disposed = false;
  private raf = 0;
  private env: EnvironmentBundle | null = null;
  private state: CampusCarState;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private clock = new THREE.Clock();
  private elapsed = 0;

  private car!: THREE.Group;
  private hoodPivot!: THREE.Group;
  private doorLeftPivot!: THREE.Group;
  private doorRightPivot!: THREE.Group;
  private trunkPivot!: THREE.Group;
  private jackStands!: THREE.Group;
  private engineGroup!: THREE.Group;
  private fan!: THREE.Group;
  private pulleys: THREE.Group[] = [];
  private wheels: THREE.Group[] = [];
  private pistons: THREE.Mesh[] = [];
  private screenMaterial: THREE.MeshStandardMaterial | null = null;
  private engineGlow!: THREE.PointLight;
  private highlightBox!: THREE.Box3Helper;
  private highlightTargetBox = new THREE.Box3();

  private readonly pickables: THREE.Mesh[] = [];
  private readonly partMeshes = new Map<string, THREE.Mesh[]>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly resizeObserver: ResizeObserver | null;

  private cameraAnimating = false;
  private camGoal = DEFAULT_CAMERA.clone();
  private targetGoal = DEFAULT_TARGET.clone();
  private pointerStartX = 0;
  private pointerStartY = 0;
  private pointerStartTime = 0;

  constructor(options: CampusCarSceneOptions) {
    this.mount = options.mount;
    this.onSelectPart = options.onSelectPart;
    this.state = {
      hoodOpen: false,
      doorsOpen: false,
      trunkOpen: false,
      jacked: false,
      engineOn: true,
      highlightPart: null,
      ...options.initialState,
    };
    this.resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => this.resize()) : null;

    try {
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
      this.renderer = renderer;
      const software = isSoftwareWebGL(renderer.getContext());
      renderer.setPixelRatio(software ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.shadowMap.enabled = !software;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.touchAction = 'none';
      renderer.domElement.setAttribute('aria-label', 'Interactive 3D Toyota Vitz training car — drag to orbit, click parts to inspect');
      this.mount.appendChild(renderer.domElement);

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x070c14);
      this.scene.fog = new THREE.Fog(0x070c14, 11, 30);

      this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
      this.camera.position.copy(DEFAULT_CAMERA);

      this.controls = new OrbitControls(this.camera, renderer.domElement);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.08;
      this.controls.minDistance = 1.35;
      this.controls.maxDistance = 13;
      this.controls.maxPolarAngle = Math.PI * 0.495;
      this.controls.target.copy(DEFAULT_TARGET);
      this.controls.addEventListener('start', this.cancelCameraAnimation);

      this.env = createStudioEnvironment(renderer);
      if (this.env.envMap) {
        this.scene.environment = this.env.envMap;
        this.scene.environmentIntensity = 0.85;
      }

      this.buildLights(software);
      this.buildFloor();
      this.buildCar();
      this.buildJackStands();
      this.highlightBox = new THREE.Box3Helper(new THREE.Box3(), 0xfacc15);
      const highlightMaterial = this.highlightBox.material as THREE.LineBasicMaterial;
      highlightMaterial.depthTest = false;
      highlightMaterial.transparent = true;
      highlightMaterial.opacity = 0.95;
      this.highlightBox.renderOrder = 5;
      this.highlightBox.visible = false;
      this.scene.add(this.highlightBox);

      renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
      renderer.domElement.addEventListener('pointerup', this.handlePointerUp);

      this.resize();
      this.resizeObserver?.observe(this.mount);
      this.ready = true;
      this.clock.start();
      this.raf = requestAnimationFrame(this.animate);
    } catch (error) {
      options.onError?.(error instanceof Error ? error.message : 'WebGL is not available for the 3D workshop.');
    }
  }

  setState(partial: Partial<CampusCarState>): void {
    if (!this.ready) return;
    const previousHighlight = this.state.highlightPart;
    this.state = { ...this.state, ...partial };
    if (partial.highlightPart !== undefined && partial.highlightPart !== previousHighlight) {
      if (partial.highlightPart) {
        this.focusPart(partial.highlightPart);
      } else {
        this.cameraAnimating = false;
      }
    }
  }

  focusPart(partId: string): void {
    if (!this.ready) return;
    const meshes = this.partMeshes.get(partId);
    if (!meshes || meshes.length === 0) return;
    this.car.updateMatrixWorld(true);
    const box = new THREE.Box3();
    for (const mesh of meshes) box.expandByObject(mesh);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(size.x, size.y, size.z, 0.2);
    const underbody = partId === 'exhaust' || partId === 'transmission' || partId === 'fuel_pump';
    const direction = underbody
      ? new THREE.Vector3(0.55, -0.42, 1.1).normalize()
      : new THREE.Vector3(0.82, 0.52, 1.1).normalize();
    const distance = Math.max(1.7, radius * 3.3 + 0.95);
    this.targetGoal.copy(center);
    this.camGoal.copy(center).addScaledVector(direction, distance);
    this.cameraAnimating = true;
  }

  resetView(): void {
    if (!this.ready) return;
    this.camGoal.copy(DEFAULT_CAMERA);
    this.targetGoal.copy(DEFAULT_TARGET);
    this.cameraAnimating = true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.ready = false;
    cancelAnimationFrame(this.raf);
    this.resizeObserver?.disconnect();
    if (this.renderer) {
      this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
      this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    }
    this.controls?.removeEventListener('start', this.cancelCameraAnimation);
    this.controls?.dispose();
    this.env?.dispose();
    if (this.scene) {
      this.scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        for (const material of materials) {
          for (const value of Object.values(material)) {
            if (value instanceof THREE.Texture) value.dispose();
          }
          material.dispose();
        }
      });
    }
    this.renderer?.dispose();
    if (this.renderer?.domElement.parentElement === this.mount) {
      this.mount.removeChild(this.renderer.domElement);
    }
  }

  // ---------------------------------------------------------------- scene set-up

  private buildLights(software: boolean): void {
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1b2534, 0.72);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffe8c8, 2.5);
    key.position.set(4.8, 7.2, 4.2);
    key.target.position.set(0, 0.7, 0);
    key.castShadow = !software;
    if (!software) {
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 1;
      key.shadow.camera.far = 22;
      key.shadow.camera.left = -5.5;
      key.shadow.camera.right = 5.5;
      key.shadow.camera.top = 5.5;
      key.shadow.camera.bottom = -5.5;
      key.shadow.bias = -0.0006;
      key.shadow.normalBias = 0.02;
    }
    this.scene.add(key, key.target);

    const rim = new THREE.DirectionalLight(0x7dd3fc, 1.15);
    rim.position.set(-5.2, 3.4, -4.4);
    rim.target.position.set(0, 0.8, 0);
    this.scene.add(rim, rim.target);

    const fill = new THREE.DirectionalLight(0xffd7a8, 0.5);
    fill.position.set(-2.5, 1.8, 5.5);
    this.scene.add(fill);

    this.engineGlow = new THREE.PointLight(0xffb347, 0.9, 3.2, 2);
    this.engineGlow.position.set(1.1, 1.22, 0.05);
    this.scene.add(this.engineGlow);
  }

  private buildFloor(): void {
    const floorTexture = createFloorTexture();
    const floorMaterial = new THREE.MeshStandardMaterial({
      map: floorTexture,
      color: 0x9fb0c4,
      roughness: 0.52,
      metalness: 0.22,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(46, 46, 0x284b66, 0x182c40);
    const gridMaterial = grid.material as THREE.Material;
    gridMaterial.transparent = true;
    gridMaterial.opacity = 0.26;
    gridMaterial.depthWrite = false;
    grid.position.y = 0.006;
    this.scene.add(grid);

    const shadowTexture = this.createContactShadowTexture();
    if (shadowTexture) {
      const contact = new THREE.Mesh(
        new THREE.PlaneGeometry(5.9, 3.3),
        new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, opacity: 0.72, depthWrite: false }),
      );
      contact.rotation.x = -Math.PI / 2;
      contact.position.y = 0.012;
      contact.renderOrder = 1;
      this.scene.add(contact);
    }
  }

  private createContactShadowTexture(): THREE.CanvasTexture | null {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const gradient = ctx.createRadialGradient(128, 128, 18, 128, 128, 126);
    gradient.addColorStop(0, 'rgba(0,0,0,0.82)');
    gradient.addColorStop(0.55, 'rgba(0,0,0,0.42)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(canvas);
  }

  private makeMaterials(): CampusMaterials {
    return {
      paint: new THREE.MeshPhysicalMaterial({
        color: 0xf1f5fa,
        metalness: 0.32,
        roughness: 0.26,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.25,
      }),
      glass: new THREE.MeshPhysicalMaterial({
        color: 0x0d2130,
        metalness: 0.45,
        roughness: 0.06,
        transparent: true,
        opacity: 0.62,
        envMapIntensity: 1.6,
      }),
      darkGlass: new THREE.MeshPhysicalMaterial({
        color: 0x091620,
        metalness: 0.4,
        roughness: 0.08,
        transparent: true,
        opacity: 0.78,
      }),
      trim: new THREE.MeshStandardMaterial({ color: 0x161b23, roughness: 0.62, metalness: 0.25 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0x090b0e, roughness: 0.94, metalness: 0.02 }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xe3e9f0, roughness: 0.12, metalness: 1, envMapIntensity: 1.4 }),
      steel: new THREE.MeshStandardMaterial({ color: 0x919cab, roughness: 0.34, metalness: 0.88 }),
      engineMetal: new THREE.MeshStandardMaterial({ color: 0xb8c1ce, roughness: 0.32, metalness: 0.82 }),
      copper: new THREE.MeshStandardMaterial({ color: 0xb87333, roughness: 0.3, metalness: 0.92 }),
      red: new THREE.MeshStandardMaterial({ color: 0xd62828, roughness: 0.42, metalness: 0.2 }),
      yellow: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45, metalness: 0.15 }),
      orange: new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45, metalness: 0.1 }),
      blue: new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4, metalness: 0.35 }),
      blackPlastic: new THREE.MeshStandardMaterial({ color: 0x1a1f27, roughness: 0.74, metalness: 0.08 }),
      fabric: new THREE.MeshStandardMaterial({ color: 0x2c3240, roughness: 0.92, metalness: 0.02 }),
      ceramic: new THREE.MeshStandardMaterial({ color: 0xf3f4f6, roughness: 0.5, metalness: 0.05 }),
      headlight: new THREE.MeshStandardMaterial({
        color: 0xfffbe8,
        emissive: 0xffe6a3,
        emissiveIntensity: 1.4,
        roughness: 0.15,
        metalness: 0.2,
      }),
      taillight: new THREE.MeshStandardMaterial({
        color: 0xef2b2d,
        emissive: 0xb91c1c,
        emissiveIntensity: 1.3,
        roughness: 0.25,
        metalness: 0.15,
      }),
      screen: new THREE.MeshStandardMaterial({
        color: 0x0e7490,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.2,
      }),
      coolant: new THREE.MeshPhysicalMaterial({
        color: 0xf9a8d4,
        transparent: true,
        opacity: 0.62,
        roughness: 0.18,
        metalness: 0.05,
      }),
      overlay: new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.9,
        roughness: 0.35,
        metalness: 0.3,
      }),
    };
  }

  // ---------------------------------------------------------------- mesh helpers

  private addPickable(mesh: THREE.Mesh, partId: string): THREE.Mesh {
    mesh.userData.partId = partId;
    this.pickables.push(mesh);
    const list = this.partMeshes.get(partId) ?? [];
    list.push(mesh);
    this.partMeshes.set(partId, list);
    return mesh;
  }

  private tagGroup(group: THREE.Object3D, partId: string): void {
    group.traverse((object) => {
      if ((object as THREE.Mesh).isMesh) this.addPickable(object as THREE.Mesh, partId);
    });
  }

  private place<T extends THREE.Mesh>(mesh: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    return mesh;
  }

  private attach(parent: THREE.Object3D, mesh: THREE.Mesh, cast = true): THREE.Mesh {
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private box(
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): THREE.Mesh {
    return this.attach(parent, this.place(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material), x, y, z, rx, ry, rz));
  }

  private rounded(
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    r: number,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): THREE.Mesh {
    const radius = Math.min(r, Math.min(w, h, d) * 0.45);
    return this.attach(
      parent,
      this.place(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, radius), material), x, y, z, rx, ry, rz),
    );
  }

  private cylinder(
    parent: THREE.Object3D,
    radiusTop: number,
    radiusBottom: number,
    height: number,
    segments: number,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): THREE.Mesh {
    return this.attach(
      parent,
      this.place(new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material), x, y, z, rx, ry, rz),
    );
  }

  private rod(
    parent: THREE.Object3D,
    from: THREE.Vector3,
    to: THREE.Vector3,
    radius: number,
    material: THREE.Material,
    radialSegments = 8,
  ): THREE.Mesh {
    const direction = new THREE.Vector3().subVectors(to, from);
    const length = direction.length();
    const mesh = this.attach(parent, new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, radialSegments), material));
    mesh.position.copy(from).addScaledVector(direction, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    return mesh;
  }

  private hose(parent: THREE.Object3D, points: THREE.Vector3[], radius: number, material: THREE.Material): THREE.Mesh {
    const curve = new THREE.CatmullRomCurve3(points);
    const mesh = this.attach(parent, new THREE.Mesh(new THREE.TubeGeometry(curve, 18, radius, 7, false), material));
    return mesh;
  }

  // ---------------------------------------------------------------- vehicle build

  private buildCar(): void {
    const m = this.makeMaterials();
    this.screenMaterial = m.screen;
    const car = new THREE.Group();
    car.name = 'vitz-campus-car';
    this.car = car;
    this.scene.add(car);

    // Body shell — pearl white clearcoat hatchback
    this.rounded(car, 4.0, 0.62, 1.72, 0.22, m.paint, 0, 0.66, 0);
    this.rounded(car, 0.24, 0.36, 1.78, 0.1, m.paint, 1.92, 0.56, 0);
    this.rounded(car, 0.24, 0.36, 1.78, 0.1, m.paint, -1.92, 0.56, 0);
    // Rocker skirts
    this.rounded(car, 3.0, 0.14, 0.08, 0.03, m.trim, 0, 0.4, 0.85);
    this.rounded(car, 3.0, 0.14, 0.08, 0.03, m.trim, 0, 0.4, -0.85);
    // Engine bay floor recess and fender shoulders
    this.box(car, 1.25, 0.05, 1.56, m.trim, 1.2, 0.955, 0);
    this.rounded(car, 1.22, 0.075, 0.16, 0.025, m.paint, 1.2, 0.985, 0.78);
    this.rounded(car, 1.22, 0.075, 0.16, 0.025, m.paint, 1.2, 0.985, -0.78);
    this.box(car, 0.07, 0.14, 1.5, m.trim, 1.87, 0.96, 0);

    // Front fascia: grille, chrome bar, headlights, DRLs, badge
    this.rounded(car, 0.05, 0.2, 0.95, 0.02, m.trim, 2.045, 0.66, 0);
    this.box(car, 0.06, 0.11, 0.82, m.blackPlastic, 2.05, 0.52, 0);
    this.box(car, 0.065, 0.035, 0.9, m.chrome, 2.06, 0.77, 0);
    for (let i = -3; i <= 3; i += 1) {
      this.box(car, 0.03, 0.035, 0.05, m.chrome, 2.075, 0.53, i * 0.115);
    }
    this.cylinder(car, 0.055, 0.055, 0.022, 16, m.chrome, 2.075, 0.7, 0, 0, 0, Math.PI / 2);
    for (const side of [-1, 1]) {
      this.rounded(car, 0.09, 0.14, 0.44, 0.04, m.headlight, 1.99, 0.78, side * 0.57);
      this.box(car, 0.05, 0.025, 0.3, m.screen, 2.04, 0.66, side * 0.6);
      this.rounded(car, 0.05, 0.07, 0.2, 0.02, m.orange, 2.03, 0.52, side * 0.68);
    }
    // Rear fascia
    this.rounded(car, 0.05, 0.16, 0.85, 0.02, m.trim, -2.045, 0.62, 0);
    this.box(car, 0.045, 0.06, 0.95, m.chrome, -2.055, 0.5, 0);
    for (const side of [-1, 1]) {
      this.rounded(car, 0.07, 0.2, 0.24, 0.03, m.taillight, -1.995, 0.8, side * 0.67);
      this.rounded(car, 0.04, 0.06, 0.14, 0.015, m.overlay, -2.04, 0.42, side * 0.52);
    }

    this.buildGlasshouse(car, m);
    this.buildInterior(car, m);
    this.buildDynamicPanels(car, m);
    this.buildWheels(car, m);
    this.buildEngineAndElectrics(car, m);
    this.buildUnderside(car, m);
  }

  private buildGlasshouse(car: THREE.Group, m: CampusMaterials): void {
    // Beltline and roof
    this.rounded(car, 2.12, 0.14, 1.58, 0.05, m.paint, -0.28, 1.03, 0);
    this.rounded(car, 1.72, 0.08, 1.46, 0.035, m.paint, -0.36, 1.52, 0);
    // Glass: windshield, rear glass, side glass
    const windshield = this.attach(car, new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.04, 1.43), m.glass));
    windshield.position.set(0.64, 1.3, 0);
    windshield.rotation.z = 2.045;
    const rearGlass = this.attach(car, new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 1.38), m.glass));
    rearGlass.position.set(-1.25, 1.3, 0);
    rearGlass.rotation.z = 1.72;
    for (const side of [-1, 1]) {
      this.box(car, 1.46, 0.38, 0.035, m.darkGlass, -0.38, 1.29, side * 0.742);
      // Pillars
      this.box(car, 0.075, 0.5, 0.075, m.trim, 0.5, 1.3, side * 0.74, 0, 0, -0.48);
      this.box(car, 0.065, 0.47, 0.06, m.trim, -1.16, 1.29, side * 0.74, 0, 0, 0.12);
      this.box(car, 0.075, 0.46, 0.06, m.trim, -0.36, 1.3, side * 0.755);
      this.box(car, 1.66, 0.055, 0.09, m.trim, -0.36, 1.5, side * 0.7);
      // Door mirrors and handles
      this.rounded(car, 0.16, 0.09, 0.14, 0.04, m.paint, 0.63, 1.05, side * 0.94);
      this.box(car, 0.14, 0.035, 0.03, m.chrome, 0.16, 0.9, side * 0.875);
      this.box(car, 0.14, 0.035, 0.03, m.chrome, -0.74, 0.9, side * 0.875);
    }
    // Roof antenna and rear spoiler
    this.box(car, 0.03, 0.18, 0.03, m.trim, -1.05, 1.66, 0);
    this.rounded(car, 0.14, 0.045, 1.36, 0.02, m.paint, -1.3, 1.5, 0);
    // Wipers
    this.box(car, 0.42, 0.02, 0.025, m.trim, 0.84, 1.09, 0.26, 0, 0.35, 0.08);
    this.box(car, 0.38, 0.02, 0.025, m.trim, 0.84, 1.09, -0.24, 0, -0.3, 0.08);
  }

  private buildInterior(car: THREE.Group, m: CampusMaterials): void {
    this.box(car, 2.2, 0.04, 1.4, m.fabric, -0.3, 0.42, 0);
    // Dashboard
    this.rounded(car, 0.36, 0.22, 1.4, 0.07, m.trim, 0.62, 1.08, 0);
    this.box(car, 0.03, 0.11, 0.32, m.screen, 0.445, 1.12, 0.34);
    this.box(car, 0.03, 0.09, 0.24, m.trim, 0.445, 1.12, -0.26);
    this.box(car, 0.24, 0.03, 0.34, m.steel, 0.6, 1.19, 0.02);
    // Steering column + wheel (driver side)
    this.cylinder(car, 0.026, 0.026, 0.2, 12, m.trim, 0.38, 1.17, 0.36, 0, 0, Math.PI / 2);
    const wheel = this.attach(car, new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.024, 10, 28), m.blackPlastic));
    wheel.position.set(0.285, 1.17, 0.36);
    wheel.rotation.y = Math.PI / 2;
    this.box(car, 0.03, 0.035, 0.21, m.steel, 0.285, 1.17, 0.36);
    // Pedals
    this.box(car, 0.025, 0.09, 0.05, m.steel, 0.5, 0.78, 0.34, 0, 0, 0.3);
    this.box(car, 0.025, 0.08, 0.05, m.steel, 0.48, 0.78, 0.24, 0, 0, 0.3);
    // Seats
    for (const side of [-1, 1]) {
      this.rounded(car, 0.52, 0.12, 0.45, 0.05, m.fabric, 0.04, 0.93, side * 0.36);
      this.rounded(car, 0.13, 0.6, 0.44, 0.05, m.fabric, -0.22, 1.21, side * 0.36, 0, 0, -0.12);
      this.rounded(car, 0.12, 0.14, 0.24, 0.04, m.fabric, -0.23, 1.5, side * 0.36);
    }
    this.rounded(car, 0.52, 0.12, 1.25, 0.05, m.fabric, -0.78, 0.92, 0);
    this.rounded(car, 0.13, 0.56, 1.25, 0.05, m.fabric, -1.03, 1.18, 0, 0, 0, -0.1);
    // DLC port under dash, driver side
    const dlc = this.box(car, 0.06, 0.035, 0.13, m.blackPlastic, 0.53, 1.0, 0.16);
    this.addPickable(dlc, 'dlc_port');
    this.box(car, 0.065, 0.012, 0.1, m.yellow, 0.53, 1.02, 0.16);
  }

  private buildDynamicPanels(car: THREE.Group, m: CampusMaterials): void {
    // Hood (hinged at the windshield end)
    const hood = new THREE.Group();
    hood.position.set(0.74, 1.045, 0);
    car.add(hood);
    const hoodPanel = this.rounded(hood, 1.14, 0.07, 1.6, 0.03, m.paint, 0.56, 0, 0);
    this.addPickable(hoodPanel, 'hood');
    const hoodPad = this.box(hood, 0.9, 0.025, 1.25, m.trim, 0.56, -0.05, 0);
    this.addPickable(hoodPad, 'hood');
    const hoodLatch = this.box(hood, 0.06, 0.05, 0.18, m.steel, 1.08, -0.04, 0);
    this.addPickable(hoodLatch, 'hood');
    this.hoodPivot = hood;

    // Front doors (hinged at the front edge)
    const doorLeft = new THREE.Group();
    doorLeft.position.set(0.86, 0.72, 0.878);
    car.add(doorLeft);
    this.rounded(doorLeft, 1.18, 0.5, 0.055, 0.025, m.paint, -0.58, 0.04, 0);
    this.box(doorLeft, 1.18, 0.075, 0.07, m.trim, -0.58, -0.16, 0.006);
    this.box(doorLeft, 0.14, 0.032, 0.03, m.chrome, -0.98, 0.16, 0.045);
    this.box(doorLeft, 0.05, 0.44, 0.045, m.trim, -1.15, 0.04, 0);
    this.tagGroup(doorLeft, 'door_fl');
    this.doorLeftPivot = doorLeft;

    const doorRight = new THREE.Group();
    doorRight.position.set(0.86, 0.72, -0.878);
    car.add(doorRight);
    this.rounded(doorRight, 1.18, 0.5, 0.055, 0.025, m.paint, -0.58, 0.04, 0);
    this.box(doorRight, 1.18, 0.075, 0.07, m.trim, -0.58, -0.16, -0.006);
    this.box(doorRight, 0.14, 0.032, 0.03, m.chrome, -0.98, 0.16, -0.045);
    this.box(doorRight, 0.05, 0.44, 0.045, m.trim, -1.15, 0.04, 0);
    this.tagGroup(doorRight, 'door_fr');
    this.doorRightPivot = doorRight;

    // Trunk / hatch lid
    const trunk = new THREE.Group();
    trunk.position.set(-1.58, 1.0, 0);
    car.add(trunk);
    const trunkLid = this.rounded(trunk, 0.86, 0.07, 1.52, 0.03, m.paint, -0.22, 0, 0);
    this.addPickable(trunkLid, 'trunk');
    this.box(trunk, 0.05, 0.09, 0.5, m.trim, -0.62, -0.02, 0);
    this.tagGroup(trunk, 'trunk');
    this.trunkPivot = trunk;
  }

  private buildWheels(car: THREE.Group, m: CampusMaterials): void {
    const wheelPositions: Array<[number, number, number]> = [
      [1.28, 0.33, 0.83],
      [1.28, 0.33, -0.83],
      [-1.28, 0.33, 0.83],
      [-1.28, 0.33, -0.83],
    ];
    wheelPositions.forEach(([x, y, z], index) => {
      const assembly = new THREE.Group();
      assembly.position.set(x, y, z);
      car.add(assembly);

      const spin = new THREE.Group();
      assembly.add(spin);
      const tire = this.cylinder(spin, 0.33, 0.33, 0.22, 24, m.rubber, 0, 0, 0, Math.PI / 2, 0, 0);
      tire.castShadow = true;
      // Tread grooves
      for (let i = 0; i < 3; i += 1) {
        const groove = this.attach(spin, new THREE.Mesh(new THREE.TorusGeometry(0.328, 0.009, 6, 28), m.blackPlastic));
        groove.rotation.y = Math.PI / 2;
        groove.position.z = -0.07 + i * 0.07;
      }
      this.cylinder(spin, 0.205, 0.205, 0.228, 20, m.steel, 0, 0, 0, Math.PI / 2, 0, 0);
      this.cylinder(spin, 0.185, 0.185, 0.232, 20, m.trim, 0, 0, 0, Math.PI / 2, 0, 0);
      for (let i = 0; i < 5; i += 1) {
        const angle = (i / 5) * Math.PI * 2;
        const spoke = this.box(spin, 0.045, 0.235, 0.236, m.steel, 0, 0, 0, 0, 0, angle);
        spoke.position.x = -Math.sin(angle) * 0.0;
        spoke.position.y = 0;
      }
      this.cylinder(spin, 0.055, 0.055, 0.244, 14, m.chrome, 0, 0, 0, Math.PI / 2, 0, 0);
      this.wheels.push(spin);

      // Brake rotor + caliper + pads (static relative to wheel)
      this.cylinder(assembly, 0.215, 0.215, 0.028, 22, m.steel, 0, 0, -0.04, Math.PI / 2, 0, 0);
      this.cylinder(assembly, 0.085, 0.085, 0.05, 14, m.trim, 0, 0, -0.03, Math.PI / 2, 0, 0);
      if (index === 0) {
        const caliper = this.rounded(assembly, 0.17, 0.09, 0.09, 0.025, m.red, 0.115, 0.095, -0.035);
        this.addPickable(caliper, 'brake_caliper');
        const padA = this.box(assembly, 0.12, 0.045, 0.035, m.orange, 0.08, 0.165, -0.025);
        this.addPickable(padA, 'brake_pads');
        const padB = this.box(assembly, 0.12, 0.045, 0.035, m.orange, 0.08, 0.145, -0.075);
        this.addPickable(padB, 'brake_pads');
        // Wheel tag must be on spin meshes only
        spin.traverse((object) => {
          if ((object as THREE.Mesh).isMesh) this.addPickable(object as THREE.Mesh, 'wheel_fl');
        });
      }
    });
  }

  private buildEngineAndElectrics(car: THREE.Group, m: CampusMaterials): void {
    const engine = new THREE.Group();
    engine.name = 'engine-assembly';
    car.add(engine);
    this.engineGroup = engine;

    // Engine block and oil pan
    const block = this.rounded(engine, 0.62, 0.34, 0.52, 0.05, m.engineMetal, 1.12, 0.79, 0);
    this.addPickable(block, 'engine_block');
    this.rounded(engine, 0.5, 0.1, 0.4, 0.03, m.trim, 1.12, 0.58, 0);
    const drainPlug = this.cylinder(engine, 0.03, 0.03, 0.035, 6, m.copper, 1.28, 0.53, 0.32, Math.PI / 2, 0, 0);
    this.addPickable(drainPlug, 'oil_drain_plug');
    const oilFilter = this.cylinder(engine, 0.062, 0.062, 0.14, 16, m.blue, 1.24, 0.66, 0.34);
    this.addPickable(oilFilter, 'oil_filter');

    // Valve cover (tinted so animated pistons can be seen), pistons, coils, plugs
    const valveCoverMaterial = new THREE.MeshStandardMaterial({
      color: 0x2b3442,
      metalness: 0.75,
      roughness: 0.28,
      transparent: true,
      opacity: 0.72,
    });
    const valveCover = this.rounded(engine, 0.66, 0.095, 0.55, 0.04, valveCoverMaterial, 1.12, 1.005, 0);
    this.addPickable(valveCover, 'valve_cover');
    this.box(engine, 0.42, 0.012, 0.16, m.overlay, 1.12, 1.057, 0.08);
    const coilGroup = new THREE.Group();
    engine.add(coilGroup);
    const plugGroup = new THREE.Group();
    engine.add(plugGroup);
    for (let i = 0; i < 4; i += 1) {
      const z = -0.195 + i * 0.13;
      const pistonBaseY = 0.9;
      const piston = this.cylinder(engine, 0.052, 0.052, 0.11, 14, m.steel, 1.12, pistonBaseY, z);
      this.pistons.push(piston);
      this.addPickable(piston, 'pistons');
      const coil = this.cylinder(coilGroup, 0.036, 0.04, 0.12, 12, m.blackPlastic, 1.12, 1.085, z);
      coil.rotation.z = 0.06;
      this.cylinder(coilGroup, 0.018, 0.018, 0.03, 8, m.red, 1.12, 1.15, z);
      this.cylinder(plugGroup, 0.019, 0.023, 0.075, 10, m.ceramic, 1.3, 0.955, z, 0, 0, Math.PI / 2);
    }
    this.tagGroup(coilGroup, 'ignition_coils');
    this.tagGroup(plugGroup, 'spark_plugs');

    // Oil filler cap and dipstick
    const fillerCap = this.cylinder(engine, 0.045, 0.045, 0.035, 14, m.yellow, 0.9, 1.075, -0.19);
    this.addPickable(fillerCap, 'oil_filler_cap');
    this.cylinder(engine, 0.012, 0.012, 0.2, 8, m.yellow, 1.46, 0.95, 0.34, 0.25, 0, -0.25);
    const dipstickRing = this.attach(engine, new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 8, 16), m.yellow));
    dipstickRing.position.set(1.51, 1.07, 0.29);
    dipstickRing.rotation.x = Math.PI / 2;
    this.addPickable(dipstickRing, 'oil_dipstick');

    // Belt drive: crank, alternator and water-pump pulleys + belt
    const pulleyDefs: Array<[number, number, number, number]> = [
      [1.68, 0.62, 0, 0.09],
      [1.68, 0.8, -0.33, 0.058],
      [1.68, 0.82, 0.19, 0.062],
    ];
    pulleyDefs.forEach(([x, y, z, radius]) => {
      const pulley = new THREE.Group();
      pulley.position.set(x, y, z);
      engine.add(pulley);
      this.cylinder(pulley, radius, radius, 0.055, 16, m.steel, 0, 0, 0, 0, 0, Math.PI / 2);
      this.cylinder(pulley, radius * 0.45, radius * 0.45, 0.065, 12, m.trim, 0, 0, 0, 0, 0, Math.PI / 2);
      for (let i = 0; i < 4; i += 1) {
        this.box(pulley, 0.062, radius * 1.7, 0.012, m.blackPlastic, 0, 0, 0, (i / 4) * Math.PI, 0, 0);
      }
      this.pulleys.push(pulley);
    });
    const belt = this.attach(engine, new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.018, 7, 36), m.rubber));
    belt.position.set(1.68, 0.72, -0.075);
    belt.rotation.y = Math.PI / 2;
    belt.scale.set(1.05, 0.68, 1);

    // Alternator with copper windings
    const alternator = new THREE.Group();
    engine.add(alternator);
    this.cylinder(alternator, 0.105, 0.105, 0.2, 18, m.engineMetal, 1.43, 0.79, -0.33, 0, 0, Math.PI / 2);
    const windings = this.attach(alternator, new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.025, 8, 20), m.copper));
    windings.position.set(1.43, 0.79, -0.33);
    windings.rotation.y = Math.PI / 2;
    this.cylinder(alternator, 0.07, 0.07, 0.03, 14, m.trim, 1.34, 0.79, -0.33, 0, 0, Math.PI / 2);
    this.tagGroup(alternator, 'alternator');
    // Voltage regulator module on alternator
    const regulator = this.box(engine, 0.09, 0.08, 0.05, m.overlay, 1.4, 0.89, -0.33);
    this.addPickable(regulator, 'voltage_regulator');

    // Starter motor and relay
    const starter = new THREE.Group();
    engine.add(starter);
    this.cylinder(starter, 0.072, 0.072, 0.23, 16, m.steel, 0.74, 0.6, -0.28, 0, 0, Math.PI / 2);
    this.cylinder(starter, 0.042, 0.042, 0.12, 12, m.trim, 0.74, 0.66, -0.18, 0, 0, Math.PI / 2);
    this.tagGroup(starter, 'starter_motor');
    const relay = this.box(engine, 0.08, 0.07, 0.1, m.blackPlastic, 1.47, 0.94, 0.72);
    this.addPickable(relay, 'starter_relay');

    // Intake: air box, filter, MAF, throttle body, intake hose
    const airBox = this.rounded(engine, 0.38, 0.22, 0.42, 0.05, m.blackPlastic, 1.38, 0.83, -0.6);
    this.addPickable(airBox, 'air_filter_box');
    this.box(engine, 0.3, 0.03, 0.34, m.overlay, 1.38, 0.95, -0.6);
    const maf = this.cylinder(engine, 0.045, 0.045, 0.12, 12, m.blackPlastic, 1.4, 0.86, -0.36, 0, 0, Math.PI / 2);
    this.addPickable(maf, 'maf_sensor');
    this.box(engine, 0.09, 0.04, 0.06, m.yellow, 1.4, 0.92, -0.36);
    this.hose(
      engine,
      [
        new THREE.Vector3(1.36, 0.85, -0.46),
        new THREE.Vector3(1.34, 0.88, -0.34),
        new THREE.Vector3(1.28, 0.88, -0.24),
      ],
      0.043,
      m.rubber,
    );
    const throttle = this.cylinder(engine, 0.058, 0.058, 0.11, 14, m.engineMetal, 1.12, 0.86, -0.33, 0, 0, Math.PI / 2);
    this.addPickable(throttle, 'tps_throttle');
    const fuelRail = this.cylinder(engine, 0.022, 0.022, 0.48, 10, m.steel, 1.02, 0.9, 0.03, Math.PI / 2, 0, 0);
    this.addPickable(fuelRail, 'fuel_injectors');
    for (let i = 0; i < 4; i += 1) {
      const injector = this.cylinder(engine, 0.018, 0.018, 0.09, 8, m.red, 1.07, 0.88, -0.195 + i * 0.13, 0, 0, 0.6);
      this.addPickable(injector, 'fuel_injectors');
    }

    // Sensors
    const ckp = this.cylinder(engine, 0.026, 0.026, 0.075, 10, m.blackPlastic, 1.62, 0.6, -0.25, 0, 0, Math.PI / 2);
    this.addPickable(ckp, 'ckp_sensor');
    const cmp = this.cylinder(engine, 0.024, 0.024, 0.07, 10, m.blackPlastic, 0.86, 1.03, -0.22, 0, 0, 0.5);
    this.addPickable(cmp, 'cmp_sensor');

    // ECM on inner fender
    const ecm = this.rounded(engine, 0.25, 0.075, 0.3, 0.02, m.steel, 1.62, 0.99, -0.04);
    this.addPickable(ecm, 'ecm_ecu');
    this.box(engine, 0.17, 0.02, 0.2, m.trim, 1.62, 1.04, -0.04);

    // Battery, terminals, cable, ground strap, fuse box and fusible link
    const batteryGroup = new THREE.Group();
    car.add(batteryGroup);
    const battery = this.rounded(batteryGroup, 0.32, 0.22, 0.42, 0.03, m.blackPlastic, 1.28, 0.87, 0.62);
    this.addPickable(battery, 'battery');
    const labelTexture = createBatteryLabelTexture();
    if (labelTexture) {
      const label = this.attach(
        batteryGroup,
        this.place(new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.38), new THREE.MeshStandardMaterial({ map: labelTexture, roughness: 0.5, metalness: 0.1 })), 1.28, 0.982, 0.62, -Math.PI / 2, 0, 0),
        false,
      );
      this.addPickable(label, 'battery');
    }
    const negPost = this.cylinder(batteryGroup, 0.022, 0.022, 0.05, 10, m.steel, 1.17, 0.995, 0.62);
    this.addPickable(negPost, 'battery_neg');
    const negClamp = this.box(batteryGroup, 0.06, 0.025, 0.06, m.overlay, 1.17, 1.022, 0.62);
    this.addPickable(negClamp, 'battery_neg');
    const posPost = this.cylinder(batteryGroup, 0.022, 0.022, 0.05, 10, m.steel, 1.39, 0.995, 0.62);
    this.addPickable(posPost, 'battery_pos');
    const redBoot = this.rounded(batteryGroup, 0.075, 0.055, 0.075, 0.02, m.red, 1.39, 1.03, 0.62);
    this.addPickable(redBoot, 'battery_pos');
    this.rod(batteryGroup, new THREE.Vector3(1.17, 1.02, 0.62), new THREE.Vector3(1.06, 1.0, 0.82), 0.016, m.copper, 7);
    const strap = this.box(batteryGroup, 0.04, 0.012, 0.27, m.copper, 1.115, 1.005, 0.72, 0.15, -0.6, 0);
    this.addPickable(strap, 'ground_strap');
    this.rod(batteryGroup, new THREE.Vector3(1.39, 1.03, 0.62), new THREE.Vector3(1.64, 0.99, 0.64), 0.016, m.red, 7);
    // Fuse / relay box with colour-coded fuses; main 40A lifted slightly
    const fuseBox = this.rounded(car, 0.24, 0.16, 0.3, 0.03, m.blackPlastic, 1.69, 0.97, 0.58);
    fuseBox.castShadow = true;
    this.box(car, 0.18, 0.015, 0.24, m.overlay, 1.69, 1.057, 0.58);
    const mainFuse = this.box(car, 0.07, 0.05, 0.08, m.red, 1.69, 1.085, 0.52);
    this.addPickable(mainFuse, 'main_fuse');
    const fuseColors = [m.blue, m.yellow, m.blue, m.orange];
    fuseColors.forEach((material, i) => {
      this.box(car, 0.04, 0.045, 0.035, material, 1.62 + i * 0.045, 1.073, 0.64);
    });
    const fusible = this.rounded(car, 0.11, 0.045, 0.055, 0.015, m.orange, 1.5, 0.99, 0.74);
    this.addPickable(fusible, 'fusible_link');

    // Radiator, fan shroud and coolant reservoir
    const radiator = this.rounded(car, 0.14, 0.44, 1.08, 0.025, m.steel, 1.83, 0.8, 0);
    this.addPickable(radiator, 'radiator');
    this.box(car, 0.05, 0.36, 0.98, m.trim, 1.89, 0.8, 0);
    for (let i = 0; i < 6; i += 1) {
      this.box(car, 0.02, 0.38, 0.025, m.overlay, 1.755, 0.8, -0.42 + i * 0.168);
    }
    const fanGroup = new THREE.Group();
    fanGroup.position.set(1.7, 0.8, 0);
    car.add(fanGroup);
    this.cylinder(fanGroup, 0.055, 0.055, 0.08, 12, m.trim, 0, 0, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < 6; i += 1) {
      const blade = this.box(fanGroup, 0.03, 0.17, 0.07, m.blackPlastic, 0, 0, 0, 0, 0, 0);
      blade.scale.set(1, 1, 1);
      // Place blades radially in the YZ plane by rotating around X
      const angle = (i / 6) * Math.PI * 2;
      blade.position.set(0, Math.cos(angle) * 0.14, Math.sin(angle) * 0.14);
      blade.rotation.x = angle + 0.35;
    }
    this.fan = fanGroup;

    const reservoir = this.rounded(car, 0.24, 0.17, 0.3, 0.05, m.coolant, 1.56, 0.99, -0.68);
    this.addPickable(reservoir, 'coolant_reservoir');
    this.cylinder(car, 0.04, 0.04, 0.035, 12, m.blackPlastic, 1.56, 1.09, -0.68);
    this.hose(
      car,
      [new THREE.Vector3(1.54, 0.95, -0.58), new THREE.Vector3(1.62, 1.0, -0.4), new THREE.Vector3(1.7, 0.96, -0.24)],
      0.025,
      m.rubber,
    );
    // Thermostat housing + ECT sensor + upper/lower radiator hoses
    const thermostat = this.rounded(car, 0.16, 0.11, 0.16, 0.03, m.engineMetal, 1.56, 0.91, -0.12);
    this.addPickable(thermostat, 'thermostat_housing');
    const ect = this.cylinder(car, 0.022, 0.022, 0.07, 10, m.copper, 1.56, 0.98, -0.1);
    this.addPickable(ect, 'ect_sensor');
    this.hose(
      car,
      [new THREE.Vector3(1.6, 0.93, -0.05), new THREE.Vector3(1.72, 1.0, -0.2), new THREE.Vector3(1.8, 0.95, -0.3)],
      0.032,
      m.rubber,
    );
    this.hose(
      car,
      [new THREE.Vector3(1.62, 0.64, 0.05), new THREE.Vector3(1.76, 0.55, 0.2), new THREE.Vector3(1.82, 0.6, 0.3)],
      0.03,
      m.rubber,
    );

    // Transmission and drivetrain
    const transmission = this.rounded(car, 0.56, 0.34, 0.42, 0.08, m.steel, 0.48, 0.68, 0);
    this.addPickable(transmission, 'transmission');
    this.cylinder(car, 0.06, 0.06, 0.95, 12, m.steel, 0.1, 0.42, 0, 0, 0, Math.PI / 2);
  }

  private buildUnderside(car: THREE.Group, m: CampusMaterials): void {
    // Frame rails and floor pan
    this.box(car, 3.3, 0.09, 0.09, m.trim, -0.05, 0.36, 0.58);
    this.box(car, 3.3, 0.09, 0.09, m.trim, -0.05, 0.36, -0.58);
    this.box(car, 2.2, 0.05, 1.15, m.trim, -0.2, 0.4, 0);
    // Suspension struts and springs
    for (const x of [1.25, -1.25]) {
      for (const z of [0.68, -0.68]) {
        this.cylinder(car, 0.028, 0.028, 0.42, 10, m.trim, x, 0.56, z);
        this.cylinder(car, 0.058, 0.058, 0.18, 12, m.steel, x, 0.64, z);
        this.box(car, 0.3, 0.035, 0.06, m.trim, x - 0.12, 0.4, z);
      }
    }
    // Exhaust system: downpipe, catalytic converter, muffler, tailpipe, O2 sensor
    const exhaust = new THREE.Group();
    car.add(exhaust);
    const pipePoints = [
      new THREE.Vector3(0.82, 0.56, 0.04),
      new THREE.Vector3(0.5, 0.34, 0.02),
      new THREE.Vector3(-0.25, 0.3, 0.03),
      new THREE.Vector3(-1.1, 0.3, 0.08),
      new THREE.Vector3(-1.78, 0.33, 0.1),
      new THREE.Vector3(-2.04, 0.36, 0.12),
    ];
    this.hose(exhaust, pipePoints, 0.035, m.steel);
    this.cylinder(exhaust, 0.09, 0.09, 0.44, 16, m.steel, -0.1, 0.3, 0.03, 0, 0, Math.PI / 2);
    this.rounded(exhaust, 0.58, 0.22, 0.3, 0.08, m.steel, -1.55, 0.34, 0.09);
    this.cylinder(exhaust, 0.045, 0.055, 0.14, 12, m.chrome, -2.08, 0.36, 0.12, 0, 0, Math.PI / 2);
    this.tagGroup(exhaust, 'exhaust');
    const o2 = this.cylinder(car, 0.023, 0.023, 0.07, 10, m.copper, 0.18, 0.4, 0.1);
    this.addPickable(o2, 'o2_sensor');
    // Fuel tank + in-tank fuel pump (accessible via parts list/focus)
    const tank = this.rounded(car, 0.72, 0.16, 1.05, 0.05, m.trim, -1.02, 0.4, 0);
    this.addPickable(tank, 'fuel_pump');
  }

  private buildJackStands(): void {
    const stands = new THREE.Group();
    this.scene.add(stands);
    const yellow = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.35 });
    const black = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.7, metalness: 0.4 });
    for (const x of [1.05, -1.05]) {
      for (const z of [0.58, -0.58]) {
        this.box(stands, 0.36, 0.055, 0.3, black, x, 0.03, z);
        this.cylinder(stands, 0.036, 0.045, 0.56, 10, yellow, x, 0.33, z);
        this.box(stands, 0.24, 0.045, 0.16, yellow, x, 0.635, z);
        this.box(stands, 0.028, 0.5, 0.028, black, x + 0.1, 0.27, z + 0.1, 0.3, 0, -0.35);
        this.box(stands, 0.028, 0.5, 0.028, black, x - 0.1, 0.27, z - 0.1, -0.3, 0, 0.35);
      }
    }
    stands.visible = false;
    this.jackStands = stands;
  }

  // ---------------------------------------------------------------- interaction

  private cancelCameraAnimation = (): void => {
    this.cameraAnimating = false;
  };

  private handlePointerDown = (event: PointerEvent): void => {
    this.pointerStartX = event.clientX;
    this.pointerStartY = event.clientY;
    this.pointerStartTime = performance.now();
  };

  private handlePointerUp = (event: PointerEvent): void => {
    if (Math.hypot(event.clientX - this.pointerStartX, event.clientY - this.pointerStartY) > 6) return;
    if (performance.now() - this.pointerStartTime > 600) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    this.pointerNdc.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    const firstVisible = hits.find((hit) => isObjectVisible(hit.object));
    const partId = firstVisible?.object.userData.partId;
    this.onSelectPart?.(typeof partId === 'string' ? partId : null);
  };

  private resize(): void {
    if (!this.ready && !this.renderer) return;
    const width = Math.max(1, this.mount.clientWidth || 640);
    const height = Math.max(1, this.mount.clientHeight || 420);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- animation loop

  private animate = (): void => {
    if (this.disposed || !this.ready) return;
    this.raf = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;
    const t = this.elapsed;
    const k = 1 - Math.exp(-dt * 6.5);
    const running = this.state.engineOn;

    // Smoothly animate hinged panels, ride height and camera goals
    this.hoodPivot.rotation.z += ((this.state.hoodOpen ? 0.95 : 0) - this.hoodPivot.rotation.z) * k;
    this.doorLeftPivot.rotation.y += ((this.state.doorsOpen ? 1.02 : 0) - this.doorLeftPivot.rotation.y) * k;
    this.doorRightPivot.rotation.y += ((this.state.doorsOpen ? -1.02 : 0) - this.doorRightPivot.rotation.y) * k;
    this.trunkPivot.rotation.z += ((this.state.trunkOpen ? -0.72 : 0) - this.trunkPivot.rotation.z) * k;
    const jackTarget = this.state.jacked ? 0.34 : 0;
    this.car.position.y += (jackTarget - this.car.position.y) * k;
    this.jackStands.visible = this.state.jacked || this.car.position.y > 0.015;

    // Engine vibration, pistons, pulleys, fan and wheels
    const shake = running ? 1 : 0;
    this.engineGroup.position.y = Math.sin(t * 36) * 0.0028 * shake;
    this.engineGroup.position.x = Math.sin(t * 27 + 0.8) * 0.0016 * shake;
    for (let i = 0; i < this.pistons.length; i += 1) {
      const piston = this.pistons[i];
      piston.position.y = 0.9 + (running ? Math.sin(t * 19 + (i * Math.PI) / 2) * 0.032 : 0);
    }
    for (const pulley of this.pulleys) {
      pulley.rotation.x += dt * (running ? 11 : 0);
    }
    this.fan.rotation.x += dt * (running ? 9.5 : 0);
    for (const wheel of this.wheels) {
      wheel.rotation.z -= dt * (running ? 2.2 : 0);
    }
    if (this.screenMaterial) {
      this.screenMaterial.emissiveIntensity = 0.8 + Math.sin(t * 2.2) * 0.15 + (running ? Math.sin(t * 20) * 0.08 : 0);
    }
    this.engineGlow.intensity = running ? 1.05 + Math.sin(t * 24) * 0.2 : 0.18;

    // Highlight bounding frame for the selected part
    const highlighted = this.state.highlightPart;
    if (highlighted) {
      const meshes = this.partMeshes.get(highlighted);
      this.car.updateMatrixWorld(true);
      this.highlightTargetBox.makeEmpty();
      if (meshes) {
        for (const mesh of meshes) {
          if (isObjectVisible(mesh)) this.highlightTargetBox.expandByObject(mesh);
        }
      }
      if (!this.highlightTargetBox.isEmpty()) {
        this.highlightBox.box.copy(this.highlightTargetBox);
        this.highlightBox.visible = true;
      } else {
        this.highlightBox.visible = false;
      }
    } else {
      this.highlightBox.visible = false;
    }

    // Camera goal damping (cancelled by user drag/wheel)
    if (this.cameraAnimating) {
      const lerp = 1 - Math.exp(-dt * 4.5);
      this.camera.position.lerp(this.camGoal, lerp);
      this.controls.target.lerp(this.targetGoal, lerp);
      if (this.camera.position.distanceTo(this.camGoal) < 0.015 && this.controls.target.distanceTo(this.targetGoal) < 0.01) {
        this.cameraAnimating = false;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };
}
