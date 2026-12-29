import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CorollaComponentRecord, CorollaVehicleConfig } from './corollaData';
import type { CorollaCircuitDefinition } from './corollaElectrical';
import type { CorollaLang } from './corollaTranslations';
import { COROLLA_TRANSLATIONS } from './corollaTranslations';
import {
  buildCorollaScene,
  COROLLA_EDU_BODY_SHELL_ID,
  type CorollaBodyPanelState,
  type CorollaSceneHandle,
  type CorollaSceneViewMode,
} from './scene/corollaSceneBuilder';
import type { CorollaHarnessMode } from './corollaHarness';
import { raycastCorollaComponent } from './scene/corollaPicking';
import { CorollaFallback2D } from './CorollaFallback2D';
import { toggleWorkshopFullscreen } from '../fullscreen';
import {
  COROLLA_SYSTEMS,
  getCorollaSystemForComponent,
  type CorollaSystemId,
} from './corollaWorkshopData';
import {
  computeCorollaSimulation,
  type CorollaSimulationSnapshot,
} from './corollaSimulation';

export type CorollaCameraPreset =
  | 'exterior'
  | 'front'
  | 'rear'
  | 'side'
  | 'top'
  | 'engineBay'
  | 'interior'
  | 'undercarriage';

export type CorollaLabelMode = 'all' | 'selected' | 'hidden';

export interface CorollaCameraPresetRequest {
  preset: CorollaCameraPreset;
  nonce: number;
}

export interface CorollaSceneViewModeRequest {
  mode: CorollaSceneViewMode;
  nonce: number;
}

export interface CorollaWorkshopSceneProps {
  lang: CorollaLang;
  config: CorollaVehicleConfig;
  components: CorollaComponentRecord[];
  circuits: CorollaCircuitDefinition[];
  selectedId: string | null;
  onSelectComponent: (id: string) => void;
  forceFallback2D?: boolean;
  hiddenComponentIds?: ReadonlySet<string>;
  focusComponentId?: string | null;
  focusTrigger?: number;
  cameraPresetRequest?: CorollaCameraPresetRequest | null;
  simulation?: CorollaSimulationSnapshot | null;
  viewModeRequest?: CorollaSceneViewModeRequest | null;
  harnessViewTrigger?: number;
  onViewModeChange?: (mode: CorollaSceneViewMode) => void;
  onHarnessModeChange?: (mode: CorollaHarnessMode) => void;
  onCameraPresetChange?: (preset: CorollaCameraPreset) => void;
  onHarnessViewTriggered?: () => void;
}

export const COROLLA_CAMERA_PRESETS: Record<
  CorollaCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  exterior: { pos: [3.55, 2.35, 4.15], target: [0, 0.32, 0.08] },
  front: { pos: [0, 1.15, 6.2], target: [0, 0.7, 0] },
  rear: { pos: [0, 1.2, -6.2], target: [0, 0.7, 0] },
  side: { pos: [6.2, 1.2, 0], target: [0, 0.7, 0] },
  top: { pos: [0.01, 7.4, 0.02], target: [0, 0.35, 0] },
  engineBay: { pos: [1.3, 1.45, 2.3], target: [0, 0.6, 1.35] },
  interior: { pos: [0.02, 1.2, -0.12], target: [-0.12, 0.88, 0.58] },
  undercarriage: { pos: [3.0, -1.15, 3.65], target: [0, 0.38, 0.12] },
};

const CAMERA_PRESET_ORDER: Array<{ id: CorollaCameraPreset; labelKey: string }> = [
  { id: 'exterior', labelKey: 'viewExterior' },
  { id: 'front', labelKey: 'viewFront' },
  { id: 'rear', labelKey: 'viewRear' },
  { id: 'side', labelKey: 'viewSide' },
  { id: 'top', labelKey: 'viewTop' },
  { id: 'engineBay', labelKey: 'viewEngineBay' },
  { id: 'interior', labelKey: 'viewInterior' },
  { id: 'undercarriage', labelKey: 'viewUndercarriage' },
];

const VIEW_MODE_ORDER: Array<{ id: CorollaSceneViewMode; labelKey: string }> = [
  { id: 'normal', labelKey: 'normalView' },
  { id: 'xray', labelKey: 'xrayView' },
  { id: 'cutaway', labelKey: 'cutawayView' },
  { id: 'engineInternal', labelKey: 'internalView' },
  { id: 'exploded', labelKey: 'explodedView' },
];

const HARNESS_MODE_ORDER: Array<{ id: CorollaHarnessMode; label: string }> = [
  { id: 'normal', label: 'Harness Normal' },
  { id: 'xray', label: 'Harness X-ray' },
  { id: 'overlay', label: 'Harness Overlay' },
];

const ENGINE_BAY_SYSTEMS = new Set<CorollaSystemId>([
  'engine',
  'air_intake',
  'cooling',
  'lubrication',
  'electrical',
  'transmission',
]);

const DEFAULT_SIMULATION = computeCorollaSimulation({ keyState: 'off', throttlePct: 0 });
const EMPTY_HIDDEN: ReadonlySet<string> = new Set();

export const CorollaWorkshopScene: React.FC<CorollaWorkshopSceneProps> = ({
  lang,
  config,
  components,
  circuits,
  selectedId,
  onSelectComponent,
  forceFallback2D = false,
  hiddenComponentIds = EMPTY_HIDDEN,
  focusComponentId = null,
  focusTrigger = 0,
  cameraPresetRequest = null,
  simulation = null,
  viewModeRequest = null,
  harnessViewTrigger = 0,
  onViewModeChange,
  onHarnessModeChange,
  onCameraPresetChange,
  onHarnessViewTriggered,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneHandleRef = useRef<CorollaSceneHandle | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const resizeRef = useRef<() => void>(() => undefined);
  const labelButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const fallbackFullscreenRef = useRef(false);

  const componentsRef = useRef(components);
  componentsRef.current = components;
  const onSelectComponentRef = useRef(onSelectComponent);
  onSelectComponentRef.current = onSelectComponent;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const hiddenComponentsRef = useRef(hiddenComponentIds);
  hiddenComponentsRef.current = hiddenComponentIds;
  const focusIdRef = useRef(focusComponentId ?? selectedId);
  focusIdRef.current = focusComponentId ?? selectedId;

  const [webglFailed, setWebglFailed] = useState(forceFallback2D);
  const [selectedPreset, setSelectedPreset] = useState<CorollaCameraPreset>('exterior');
  const [viewMode, setViewMode] = useState<CorollaSceneViewMode>('normal');
  const [harnessMode, setHarnessMode] = useState<CorollaHarnessMode>('normal');
  const [labelMode, setLabelMode] = useState<CorollaLabelMode>('all');
  const [labelSystem, setLabelSystem] = useState<CorollaSystemId | 'all'>('all');
  const [bodyState, setBodyState] = useState<CorollaBodyPanelState>({
    hoodOpen: false,
    doorsOpen: false,
    trunkOpen: false,
  });
  const [isFullscreen, setIsFullscreen] = useState(false);

  const viewModeRef = useRef(viewMode);
  viewModeRef.current = viewMode;
  const harnessModeRef = useRef(harnessMode);
  harnessModeRef.current = harnessMode;
  const labelModeRef = useRef(labelMode);
  labelModeRef.current = labelMode;
  const labelSystemRef = useRef(labelSystem);
  labelSystemRef.current = labelSystem;
  const bodyStateRef = useRef(bodyState);
  bodyStateRef.current = bodyState;
  const simulationData = simulation ?? DEFAULT_SIMULATION;
  const simulationRef = useRef(simulationData);
  simulationRef.current = simulationData;
  const onViewModeChangeRef = useRef(onViewModeChange);
  onViewModeChangeRef.current = onViewModeChange;
  const onHarnessModeChangeRef = useRef(onHarnessModeChange);
  onHarnessModeChangeRef.current = onHarnessModeChange;
  const onCameraPresetChangeRef = useRef(onCameraPresetChange);
  onCameraPresetChangeRef.current = onCameraPresetChange;
  const onHarnessViewTriggeredRef = useRef(onHarnessViewTriggered);
  onHarnessViewTriggeredRef.current = onHarnessViewTriggered;

  const t = COROLLA_TRANSLATIONS[lang];
  const selectedComponent = selectedId
    ? components.find((component) => component.id === selectedId) ?? null
    : null;

  const applyPresetNow = (preset: CorollaCameraPreset): void => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const configPreset = COROLLA_CAMERA_PRESETS[preset];
    cam.position.set(configPreset.pos[0], configPreset.pos[1], configPreset.pos[2]);
    ctrl.target.set(configPreset.target[0], configPreset.target[1], configPreset.target[2]);
    ctrl.update();
  };

  const handlePresetClick = (preset: CorollaCameraPreset): void => {
    setSelectedPreset(preset);
    if (preset === 'engineBay') {
      setBodyState((previous) => (previous.hoodOpen ? previous : { ...previous, hoodOpen: true }));
    }
    applyPresetNow(preset);
    onCameraPresetChangeRef.current?.(preset);
  };

  const handleViewModeClick = (mode: CorollaSceneViewMode): void => {
    setViewMode(mode);
    if (mode === 'exploded') {
      setBodyState((previous) => ({
        ...previous,
        hoodOpen: true,
        doorsOpen: true,
        trunkOpen: true,
      }));
    } else if (mode === 'engineInternal' || mode === 'cutaway') {
      setBodyState((previous) => (previous.hoodOpen ? previous : { ...previous, hoodOpen: true }));
    }
    onViewModeChangeRef.current?.(mode);
  };

  const handleHarnessModeClick = (mode: CorollaHarnessMode): void => {
    setHarnessMode(mode);
    onHarnessModeChangeRef.current?.(mode);
  };

  const activateWiringHarnessView = (notifyPage = true): void => {
    setHarnessMode('overlay');
    setViewMode('engineInternal');
    setSelectedPreset('engineBay');
    setBodyState((previous) => ({ ...previous, hoodOpen: true }));
    applyPresetNow('engineBay');
    onHarnessModeChangeRef.current?.('overlay');
    onViewModeChangeRef.current?.('engineInternal');
    if (notifyPage) onHarnessViewTriggeredRef.current?.();
  };

  const toggleBodyPanel = (key: keyof CorollaBodyPanelState): void => {
    setBodyState((previous) => ({ ...previous, [key]: !previous[key] }));
  };

  useEffect(() => {
    if (forceFallback2D) {
      setWebglFailed(true);
      return;
    }
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let frameId = 0;

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      setWebglFailed(true);
      return;
    }

    const getSize = (): { width: number; height: number } => ({
      width: container.clientWidth || 720,
      height: container.clientHeight || 520,
    });
    const initialSize = getSize();
    renderer.setSize(initialSize.width, initialSize.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070d17);

    const camera = new THREE.PerspectiveCamera(42, initialSize.width / initialSize.height, 0.08, 120);
    camera.position.set(
      COROLLA_CAMERA_PRESETS.exterior.pos[0],
      COROLLA_CAMERA_PRESETS.exterior.pos[1],
      COROLLA_CAMERA_PRESETS.exterior.pos[2],
    );
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.1;
    controls.maxDistance = 11.5;
    controls.maxPolarAngle = Math.PI * 0.94;
    controls.target.set(
      COROLLA_CAMERA_PRESETS.exterior.target[0],
      COROLLA_CAMERA_PRESETS.exterior.target[1],
      COROLLA_CAMERA_PRESETS.exterior.target[2],
    );
    controls.update();
    controlsRef.current = controls;

    const ambient = new THREE.AmbientLight(0xcfe0ff, 0.8);
    const keyLight = new THREE.DirectionalLight(0xfff4e2, 1.5);
    keyLight.position.set(4.5, 6.5, 5);
    const fillLight = new THREE.DirectionalLight(0x7dd3fc, 0.7);
    fillLight.position.set(-5, 3.5, -4);
    const rimLight = new THREE.DirectionalLight(0xfbbf24, 0.48);
    rimLight.position.set(2, 2.5, -6);
    scene.add(ambient, keyLight, fillLight, rimLight);

    const handle = buildCorollaScene(config);
    sceneHandleRef.current = handle;
    scene.add(handle.root);
    handle.highlightComponent?.(selectedIdRef.current);
    handle.setViewMode?.(viewModeRef.current);
    handle.setHiddenComponents?.(hiddenComponentsRef.current ?? EMPTY_HIDDEN);
    handle.setBodyState?.(bodyStateRef.current);
    const initialSimulation = simulationRef.current;
    handle.setSimulationState?.({
      keyState: initialSimulation.keyState,
      rpm: initialSimulation.rpm,
      throttlePct: initialSimulation.throttlePct,
      gear: initialSimulation.gear,
      clutchPressed: initialSimulation.clutchPressed,
      drivingEnabled: initialSimulation.drivingEnabled,
    });
    handle.setHarnessMode?.(harnessModeRef.current);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPosition: { x: number; y: number } | null = null;

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPosition = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!renderer || !pointerDownPosition) return;
      const moved = Math.hypot(ev.clientX - pointerDownPosition.x, ev.clientY - pointerDownPosition.y);
      pointerDownPosition = null;
      if (moved > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const componentId = raycastCorollaComponent(
        raycaster,
        handle.selectableMeshes,
        componentsRef.current.map((component) => component.id),
      );
      if (componentId) onSelectComponentRef.current(componentId);
    };

    const onResize = () => {
      if (!renderer) return;
      const size = getSize();
      camera.aspect = size.width / size.height;
      camera.updateProjectionMatrix();
      renderer.setSize(size.width, size.height);
    };
    resizeRef.current = onResize;

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    window.addEventListener('resize', onResize);

    const hideAllLabels = (): void => {
      for (const button of labelButtonRefs.current.values()) {
        button.style.display = 'none';
      }
    };

    const updateLabels = (): void => {
      if (!handle.projectLabel) {
        hideAllLabels();
        return;
      }
      const currentMode = labelModeRef.current;
      if (currentMode === 'hidden') {
        hideAllLabels();
        return;
      }
      const size = getSize();
      const activeSystem = labelSystemRef.current;
      const hidden = hiddenComponentsRef.current ?? EMPTY_HIDDEN;
      const candidates: Array<{
        id: string;
        x: number;
        y: number;
        distance: number;
        selected: boolean;
        labelWidth: number;
      }> = [];

      for (const component of componentsRef.current) {
        if (currentMode === 'selected' && component.id !== selectedIdRef.current) continue;
        const componentSystem = getCorollaSystemForComponent(component.id);
        if (!bodyStateRef.current.hoodOpen && ENGINE_BAY_SYSTEMS.has(componentSystem)) continue;
        if (activeSystem !== 'all' && componentSystem !== activeSystem) continue;
        if (hidden.has(component.id)) continue;
        if (
          (viewModeRef.current === 'cutaway' || viewModeRef.current === 'engineInternal') &&
          component.id === COROLLA_EDU_BODY_SHELL_ID
        ) {
          continue;
        }
        if (viewModeRef.current === 'engineInternal' && harnessModeRef.current === 'normal') {
          const harnessComponent =
            component.id.startsWith('cor_harness_') || component.id.startsWith('cor_conn_');
          if (harnessComponent) continue;
          if (
            component.id.startsWith('cor_sensor_') ||
            component.id === 'cor_ign_coils' ||
            component.id === 'cor_fuel_injectors' ||
            component.id === 'cor_intake_manifold' ||
            component.id === 'cor_exhaust_manifold' ||
            component.id === 'cor_air_filter_box'
          ) {
            continue;
          }
        }
        if (!labelButtonRefs.current.has(component.id)) continue;
        const projected = handle.projectLabel(component.id, camera, size.width, size.height);
        if (!projected || !projected.visible || projected.distance > 11) continue;
        const labelText = lang === 'am' ? component.nameAm : component.name;
        candidates.push({
          id: component.id,
          x: projected.x,
          y: projected.y,
          distance: projected.distance,
          selected: component.id === selectedIdRef.current,
          labelWidth: Math.min(220, Math.max(70, labelText.length * 6.2 + 24)),
        });
      }

      candidates.sort((a, b) => {
        if (a.selected !== b.selected) return a.selected ? -1 : 1;
        return a.distance - b.distance;
      });

      const placed: Array<{ x: number; y: number; width: number }> = [];
      const accepted = new Set<string>();
      for (const candidate of candidates) {
        const overlaps = placed.some(
          (other) =>
            Math.abs(candidate.y - other.y) < 28 &&
            Math.abs(candidate.x - other.x) < (candidate.labelWidth + other.width) / 2 + 4,
        );
        if (overlaps) continue;
        placed.push({ x: candidate.x, y: candidate.y, width: candidate.labelWidth });
        accepted.add(candidate.id);
      }

      for (const [id, button] of labelButtonRefs.current.entries()) {
        if (!accepted.has(id)) {
          button.style.display = 'none';
          continue;
        }
        const candidate = candidates.find((item) => item.id === id);
        if (!candidate) {
          button.style.display = 'none';
          continue;
        }
        button.style.display = 'inline-flex';
        button.style.left = `${candidate.x}px`;
        button.style.top = `${candidate.y}px`;
        button.style.transform = 'translate(-50%, -145%)';
      }
    };

    let lastTime = performance.now();
    const animate = (now?: number) => {
      frameId = window.requestAnimationFrame(() => animate(performance.now()));
      const timestamp = typeof now === 'number' ? now : performance.now();
      const dt = Math.min(Math.max((timestamp - lastTime) / 1000, 0), 0.1);
      lastTime = timestamp;
      handle.update?.(dt);
      controls.update();
      updateLabels();
      renderer?.render(scene, camera);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', onResize);
      renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer?.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      handle.dispose();
      renderer?.dispose();
      if (renderer?.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneHandleRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      resizeRef.current = () => undefined;
      labelButtonRefs.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forceFallback2D]);

  useEffect(() => {
    sceneHandleRef.current?.updateConfig(config);
  }, [config]);

  useEffect(() => {
    sceneHandleRef.current?.highlightComponent(selectedId);
    if (selectedId) {
      const system = getCorollaSystemForComponent(selectedId);
      if (ENGINE_BAY_SYSTEMS.has(system)) {
        setBodyState((previous) => (previous.hoodOpen ? previous : { ...previous, hoodOpen: true }));
      }
    }
  }, [selectedId]);

  useEffect(() => {
    sceneHandleRef.current?.setViewMode?.(viewMode);
  }, [viewMode]);

  useEffect(() => {
    sceneHandleRef.current?.setHarnessMode?.(harnessMode);
  }, [harnessMode]);

  useEffect(() => {
    const data = simulation ?? DEFAULT_SIMULATION;
    sceneHandleRef.current?.setSimulationState?.({
      keyState: data.keyState,
      rpm: data.rpm,
      throttlePct: data.throttlePct,
      gear: data.gear,
      clutchPressed: data.clutchPressed,
      drivingEnabled: data.drivingEnabled,
    });
  }, [simulation]);

  useEffect(() => {
    sceneHandleRef.current?.setHiddenComponents?.(hiddenComponentIds ?? EMPTY_HIDDEN);
  }, [hiddenComponentIds]);

  useEffect(() => {
    sceneHandleRef.current?.setBodyState?.(bodyState);
    sceneHandleRef.current?.update?.(0);
  }, [bodyState]);

  useEffect(() => {
    if (!cameraPresetRequest) return;
    const { preset } = cameraPresetRequest;
    setSelectedPreset(preset);
    if (preset === 'engineBay') {
      setBodyState((previous) => (previous.hoodOpen ? previous : { ...previous, hoodOpen: true }));
    }
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const presetConfig = COROLLA_CAMERA_PRESETS[preset];
    cam.position.set(presetConfig.pos[0], presetConfig.pos[1], presetConfig.pos[2]);
    ctrl.target.set(presetConfig.target[0], presetConfig.target[1], presetConfig.target[2]);
    ctrl.update();
  }, [cameraPresetRequest]);

  useEffect(() => {
    if (!viewModeRequest) return;
    const { mode } = viewModeRequest;
    setViewMode(mode);
    if (mode !== 'normal') {
      setBodyState((previous) => (previous.hoodOpen ? previous : { ...previous, hoodOpen: true }));
    }
    if (mode === 'exploded') {
      setBodyState((previous) => ({
        ...previous,
        hoodOpen: true,
        doorsOpen: true,
        trunkOpen: true,
      }));
    }
  }, [viewModeRequest]);

  useEffect(() => {
    if (!harnessViewTrigger) return;
    activateWiringHarnessView(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [harnessViewTrigger]);

  useEffect(() => {
    if (!focusTrigger) return;
    const id = focusIdRef.current;
    const handle = sceneHandleRef.current;
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!id || !handle?.getComponentBounds || !cam || !ctrl) return;
    const bounds = handle.getComponentBounds(id);
    if (!bounds) return;
    const [cx, cy, cz] = bounds.center;
    let dx = cam.position.x - ctrl.target.x;
    let dy = cam.position.y - ctrl.target.y;
    let dz = cam.position.z - ctrl.target.z;
    let length = Math.hypot(dx, dy, dz);
    if (length < 0.05) {
      dx = 1;
      dy = 0.75;
      dz = 1;
      length = Math.hypot(dx, dy, dz);
    }
    const distance = Math.max(1.35, bounds.radius * 3.0 + 0.8);
    cam.position.set(cx + (dx / length) * distance, cy + (dy / length) * distance, cz + (dz / length) * distance);
    ctrl.target.set(cx, cy, cz);
    ctrl.update();
  }, [focusTrigger]);

  useEffect(() => {
    const syncFullscreen = () => {
      if (!fallbackFullscreenRef.current) {
        setIsFullscreen(document.fullscreenElement === wrapperRef.current);
      }
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => resizeRef.current());
    return () => window.cancelAnimationFrame(frame);
  }, [isFullscreen]);

  const toggleFullscreen = async (): Promise<void> => {
    const result = await toggleWorkshopFullscreen(
      wrapperRef.current,
      document,
      fallbackFullscreenRef.current,
    );
    fallbackFullscreenRef.current = result.usedFallback && result.active;
    setIsFullscreen(result.active);
    if (result.active) {
      window.requestAnimationFrame(() => resizeRef.current());
    }
  };

  if (webglFailed) {
    return (
      <CorollaFallback2D
        lang={lang}
        config={config}
        components={components}
        circuits={circuits}
        selectedId={selectedId}
        onSelectComponent={onSelectComponent}
      />
    );
  }

  const compactButton = (active: boolean): string =>
    `rounded-md border px-2 py-1 text-[10px] font-semibold transition-colors ${
      active
        ? 'border-cyan-400/60 bg-cyan-400/15 text-cyan-100'
        : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.09]'
    }`;

  const simulationItems: Array<{ label: string; value: string }> = [
    { label: 'Key', value: simulationData.engineStateLabel },
    { label: 'RPM', value: `${simulationData.rpm}` },
    { label: 'Speed', value: `${simulationData.speedKph.toFixed(1)} km/h` },
    { label: 'Gear', value: `${simulationData.gear}${simulationData.clutchPressed ? ' · CL' : ''}` },
    { label: 'Starter', value: simulationData.starterEngaged ? 'ENGAGED' : 'OFF' },
    { label: 'Coolant', value: `${simulationData.coolantC.toFixed(1)} °C` },
    { label: 'Oil pressure', value: `${simulationData.oilPressureKpa} kPa` },
    { label: 'Battery', value: `${simulationData.batteryV.toFixed(1)} V` },
    { label: 'Throttle', value: `${simulationData.throttlePct}%` },
  ];

  return (
    <section
      ref={wrapperRef}
      className={`flex min-h-[560px] flex-col overflow-hidden border border-white/10 bg-[#070d17] shadow-[0_24px_80px_rgba(2,6,23,0.55)] ${
        isFullscreen
          ? 'fixed inset-0 z-[80] rounded-none'
          : 'relative h-full min-h-[620px] rounded-2xl'
      }`}
      aria-label="Corolla 2004 interactive 3D workshop viewport"
    >
      <div ref={containerRef} className="absolute inset-0" aria-label={t.tab3D} />

      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {components.map((component) => (
          <button
            key={component.id}
            type="button"
            data-corolla-label={component.id}
            ref={(element) => {
              if (element) labelButtonRefs.current.set(component.id, element);
              else labelButtonRefs.current.delete(component.id);
            }}
            onClick={() => onSelectComponent(component.id)}
            style={{ display: 'none', position: 'absolute', left: 0, top: 0 }}
            className={`pointer-events-auto whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold shadow-lg backdrop-blur transition-colors ${
              component.id === selectedId
                ? 'border-cyan-300/80 bg-cyan-400/25 text-white'
                : 'border-white/15 bg-slate-950/80 text-slate-100 hover:border-cyan-300/60 hover:bg-slate-900'
            }`}
          >
            {lang === 'am' ? component.nameAm : component.name}
          </button>
        ))}
      </div>

      <div className="pointer-events-none relative z-20 flex h-full min-h-0 flex-col justify-between gap-2 p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="pointer-events-auto max-w-[290px] rounded-xl border border-white/10 bg-[#08111d]/90 px-3 py-2 shadow-xl backdrop-blur">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-md border border-amber-400/50 bg-amber-400/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-amber-200">
                SIM
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                {lang === 'am' ? 'ትምህርታዊ ማስመሰያ' : 'Educational simulation'}
              </span>
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-x-3 gap-y-1">
              {simulationItems.map((item) => (
                <div key={item.label} className="min-w-0">
                  <div className="text-[8px] font-bold uppercase tracking-wider text-slate-500">
                    {item.label}
                  </div>
                  <div className="truncate text-[11px] font-semibold text-slate-100">{item.value}</div>
                </div>
              ))}
            </div>
            <div className="mt-1 text-[9px] leading-snug text-slate-500">
              {lang === 'am'
                ? 'እያንዳንዱ ንባብ ትምህርታዊ ማስመሰያ ነው፤ ከእውነተኛ መኪና ECU አይደለም።'
                : 'Every reading is educational simulation data, never live ECU telemetry.'}
            </div>
          </div>

          <div className="pointer-events-auto flex flex-col items-end gap-1">
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="rounded-lg border border-white/15 bg-slate-950/85 px-2.5 py-1.5 text-[10px] font-semibold text-slate-200 shadow-lg backdrop-blur hover:bg-slate-800"
            >
              {isFullscreen ? t.exitFullscreen : t.fullscreen}
            </button>
            {selectedComponent && (
              <div className="max-w-[250px] rounded-lg border border-cyan-400/25 bg-slate-950/85 px-2.5 py-1.5 text-right shadow-lg backdrop-blur">
                <div className="truncate text-[11px] font-semibold text-cyan-100">
                  {lang === 'am' ? selectedComponent.nameAm : selectedComponent.name}
                </div>
                <div className="text-[9px] uppercase tracking-wider text-slate-500">
                  {selectedComponent.status} · {selectedComponent.classification}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="pointer-events-auto rounded-xl border border-white/10 bg-[#08111d]/95 p-2.5 shadow-2xl backdrop-blur">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-1 text-[9px] font-bold uppercase tracking-widest text-slate-500">
                {t.cameraPresets ?? (lang === 'am' ? 'ካሜራዎች' : 'Camera')}
              </span>
              {CAMERA_PRESET_ORDER.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetClick(preset.id)}
                  className={compactButton(selectedPreset === preset.id)}
                >
                  {t[preset.labelKey]}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handlePresetClick('exterior')}
                className="rounded-md border border-blue-500/50 bg-blue-600/20 px-2 py-1 text-[10px] font-semibold text-blue-100 hover:bg-blue-600/30"
              >
                {t.resetCamera}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-1 text-[9px] font-bold uppercase tracking-widest text-slate-500">
                {t.viewModes}
              </span>
              {VIEW_MODE_ORDER.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => handleViewModeClick(mode.id)}
                  className={compactButton(viewMode === mode.id)}
                >
                  {t[mode.labelKey]}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-1 text-[9px] font-bold uppercase tracking-widest text-slate-500">
                {lang === 'am' ? 'የሽቦ ማሰሪያ' : 'Harness'}
              </span>
              {HARNESS_MODE_ORDER.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => handleHarnessModeClick(mode.id)}
                  className={compactButton(harnessMode === mode.id)}
                  title="Harness rendering mode; wires use approximate educational colors."
                >
                  {mode.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => activateWiringHarnessView(true)}
                className="rounded-md border border-cyan-400/45 bg-cyan-500/15 px-2 py-1 text-[10px] font-semibold text-cyan-100 hover:bg-cyan-500/25"
                title="Show the routed harness in overlay view and open the synchronized wiring diagram."
              >
                {lang === 'am' ? 'የሽቦ ማሰሪያ እይታ' : 'Wiring Harness View'}
              </button>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-white/5 pt-2">
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-1 text-[9px] font-bold uppercase tracking-widest text-slate-500">
                {t.bodyControls}
              </span>
              <button
                type="button"
                onClick={() => toggleBodyPanel('hoodOpen')}
                className={compactButton(bodyState.hoodOpen)}
              >
                {bodyState.hoodOpen ? t.closeHood : t.openHood}
              </button>
              <button
                type="button"
                onClick={() => toggleBodyPanel('doorsOpen')}
                className={compactButton(bodyState.doorsOpen)}
              >
                {bodyState.doorsOpen ? t.closeDoors : t.openDoors}
              </button>
              <button
                type="button"
                onClick={() => toggleBodyPanel('trunkOpen')}
                className={compactButton(bodyState.trunkOpen)}
              >
                {bodyState.trunkOpen ? t.closeTrunk : t.openTrunk}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-1 text-[9px] font-bold uppercase tracking-widest text-slate-500">
                {t.labelsHeading}
              </span>
              <button
                type="button"
                aria-label={t.labelsAll}
                onClick={() => setLabelMode('all')}
                className={compactButton(labelMode === 'all')}
              >
                {lang === 'am' ? 'ሁሉም' : 'All'}
              </button>
              <button
                type="button"
                aria-label={t.labelsSelected}
                onClick={() => setLabelMode('selected')}
                className={compactButton(labelMode === 'selected')}
              >
                {lang === 'am' ? 'የተመረጠ' : 'Selected'}
              </button>
              <button
                type="button"
                aria-label={t.labelsOff}
                onClick={() => setLabelMode('hidden')}
                className={compactButton(labelMode === 'hidden')}
              >
                {lang === 'am' ? 'ጠፍቷል' : 'Off'}
              </button>
              <select
                aria-label={t.labelSystemFilter}
                value={labelSystem}
                onChange={(event) => setLabelSystem(event.target.value as CorollaSystemId | 'all')}
                className="rounded-md border border-white/10 bg-slate-900 px-1.5 py-1 text-[10px] text-slate-200"
              >
                <option value="all">{t.allSystems}</option>
                {COROLLA_SYSTEMS.map((system) => (
                  <option key={system.id} value={system.id}>
                    {lang === 'am' ? system.labelAm : system.label}
                  </option>
                ))}
              </select>
            </div>
            <span className="ml-auto text-[9px] text-slate-500">{t.viewportHelp}</span>
          </div>
        </div>
      </div>
    </section>
  );
};
