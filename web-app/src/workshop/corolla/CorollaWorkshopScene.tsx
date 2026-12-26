import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CorollaComponentRecord, CorollaVehicleConfig } from './corollaData';
import type { CorollaCircuitDefinition } from './corollaElectrical';
import type { CorollaLang } from './corollaTranslations';
import { COROLLA_TRANSLATIONS } from './corollaTranslations';
import { buildCorollaScene, type CorollaSceneHandle } from './scene/corollaSceneBuilder';
import { CorollaFallback2D } from './CorollaFallback2D';

export type CorollaCameraPreset = 'exterior' | 'interior' | 'engineBay' | 'undercarriage';

interface CorollaWorkshopSceneProps {
  lang: CorollaLang;
  config: CorollaVehicleConfig;
  components: CorollaComponentRecord[];
  circuits: CorollaCircuitDefinition[];
  selectedId: string | null;
  onSelectComponent: (id: string) => void;
  forceFallback2D?: boolean;
}

export const COROLLA_CAMERA_PRESETS: Record<
  CorollaCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  exterior: { pos: [3.2, 2.0, 3.6], target: [0, 0.55, 0.2] },
  interior: { pos: [0.05, 1.35, -0.85], target: [0, 0.9, 0.45] },
  engineBay: { pos: [1.3, 1.45, 2.3], target: [0, 0.6, 1.35] },
  undercarriage: { pos: [2.2, -0.55, 1.8], target: [0, 0.35, 0.5] },
};

export const CorollaWorkshopScene: React.FC<CorollaWorkshopSceneProps> = ({
  lang,
  config,
  components,
  circuits,
  selectedId,
  onSelectComponent,
  forceFallback2D = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneHandleRef = useRef<CorollaSceneHandle | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const [webglFailed, setWebglFailed] = useState(forceFallback2D);
  const t = COROLLA_TRANSLATIONS[lang];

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
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1220);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(...COROLLA_CAMERA_PRESETS.exterior.pos);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(...COROLLA_CAMERA_PRESETS.exterior.target);
    controlsRef.current = controls;

    const ambient = new THREE.AmbientLight(0xffffff, 0.85);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.1);
    dirLight.position.set(4, 6, 5);
    scene.add(ambient, dirLight);

    const handle = buildCorollaScene(config);
    sceneHandleRef.current = handle;
    scene.add(handle.root);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const onPointerDown = (ev: PointerEvent) => {
      if (!renderer) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(handle.selectableMeshes, false);
      if (hits.length > 0) {
        const compId = hits[0].object.userData.componentId as string | undefined;
        if (compId) onSelectComponent(compId);
      }
    };

    const onResize = () => {
      if (!container || !renderer) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', onResize);

    const animate = () => {
      frameId = window.requestAnimationFrame(animate);
      controls.update();
      renderer?.render(scene, camera);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', onResize);
      renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
      controls.dispose();
      handle.dispose();
      renderer?.dispose();
      if (renderer?.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneHandleRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forceFallback2D]);

  useEffect(() => {
    sceneHandleRef.current?.updateConfig(config);
  }, [config]);

  useEffect(() => {
    sceneHandleRef.current?.highlightComponent(selectedId);
  }, [selectedId]);

  const applyPreset = (preset: CorollaCameraPreset) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    cam.position.set(...COROLLA_CAMERA_PRESETS[preset].pos);
    ctrl.target.set(...COROLLA_CAMERA_PRESETS[preset].target);
    ctrl.update();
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

  return (
    <div className="relative flex h-full min-h-[420px] flex-col overflow-hidden rounded-xl border border-slate-700/80 bg-[#0b1220]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-3 py-2">
        <span className="text-xs text-slate-300">{t.educationalNotice}</span>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => applyPreset('exterior')}
            className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-slate-200 hover:bg-slate-700"
          >
            {t.viewExterior}
          </button>
          <button
            type="button"
            onClick={() => applyPreset('engineBay')}
            className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-slate-200 hover:bg-slate-700"
          >
            {t.viewEngineBay}
          </button>
          <button
            type="button"
            onClick={() => applyPreset('interior')}
            className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-slate-200 hover:bg-slate-700"
          >
            {t.viewInterior}
          </button>
          <button
            type="button"
            onClick={() => applyPreset('undercarriage')}
            className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-slate-200 hover:bg-slate-700"
          >
            {t.viewUndercarriage}
          </button>
          <button
            type="button"
            onClick={() => applyPreset('exterior')}
            className="rounded border border-blue-600/60 bg-blue-600/20 px-2 py-1 text-xs text-blue-200 hover:bg-blue-600/30"
          >
            {t.resetCamera}
          </button>
        </div>
      </div>
      <div ref={containerRef} className="h-full min-h-[360px] w-full flex-1" aria-label={t.tab3D} />
    </div>
  );
};
