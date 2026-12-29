// @vitest-environment jsdom
import type { ComponentProps } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sceneState = vi.hoisted(() => ({
  cameras: [] as Array<{ position: { x: number; y: number; z: number } }>,
  controls: [] as Array<{ target: { x: number; y: number; z: number } }>,
  builder: {
    updateConfig: vi.fn(),
    highlightComponent: vi.fn(),
    dispose: vi.fn(),
    setViewMode: vi.fn(),
    setBodyState: vi.fn(),
    setHiddenComponents: vi.fn(),
    update: vi.fn(),
    getComponentBounds: vi.fn(() => ({ center: [0.1, 0.4, 1.3] as [number, number, number], radius: 0.5 })),
    projectLabel: vi.fn(() => ({ x: 400, y: 300, visible: true, distance: 4 })),
    getLabelComponentIds: vi.fn(() => []),
  },
}));

vi.mock('three', () => {
  class Vec3 {
    x = 0;
    y = 0;
    z = 0;
    set(x: number, y: number, z: number) {
      this.x = x;
      this.y = y;
      this.z = z;
      return this;
    }
  }

  class PerspectiveCamera {
    position = new Vec3();
    aspect = 1;
    constructor(..._args: unknown[]) {
      sceneState.cameras.push(this as unknown as { position: { x: number; y: number; z: number } });
    }
    updateProjectionMatrix() {}
  }

  class Scene {
    background: unknown;
    add(..._objects: unknown[]) {}
  }

  class Color {
    constructor(public value?: number) {}
  }

  class Light {
    position = new Vec3();
  }

  class WebGLRenderer {
    domElement: HTMLCanvasElement;
    constructor(_parameters?: unknown) {
      this.domElement = document.createElement('canvas');
    }
    setSize() {}
    setPixelRatio() {}
    render() {}
    dispose() {}
  }

  class Raycaster {
    setFromCamera() {}
  }

  class Vector2 {
    x = 0;
    y = 0;
  }

  return {
    AmbientLight: Light,
    Color,
    DirectionalLight: Light,
    PerspectiveCamera,
    Raycaster,
    Scene,
    Vector2,
    WebGLRenderer,
  };
});

vi.mock('three/examples/jsm/controls/OrbitControls.js', () => {
  class OrbitControls {
    target = {
      x: 0,
      y: 0,
      z: 0,
      set(x: number, y: number, z: number) {
        this.x = x;
        this.y = y;
        this.z = z;
        return this;
      },
    };
    enableDamping = false;
    constructor(_camera: unknown, _domElement: unknown) {
      sceneState.controls.push(
        this as unknown as { target: { x: number; y: number; z: number } },
      );
    }
    update() {}
    dispose() {}
  }
  return { OrbitControls };
});

vi.mock('./scene/corollaSceneBuilder', () => ({
  buildCorollaScene: vi.fn(() => ({
    root: {},
    selectableMeshes: [],
    ...sceneState.builder,
  })),
}));

import { CorollaWorkshopScene } from './CorollaWorkshopScene';
import { COROLLA_DEFAULT_CONFIG, filterCorollaComponents } from './corollaData';
import { filterCorollaCircuits } from './corollaElectrical';
import { computeCorollaSimulation } from './corollaSimulation';

beforeEach(() => {
  sceneState.cameras.length = 0;
  sceneState.controls.length = 0;
  for (const fn of Object.values(sceneState.builder)) fn.mockClear();
  vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderScene(
  forceFallback2D = false,
  onSelectComponent = vi.fn(),
  overrides: Partial<ComponentProps<typeof CorollaWorkshopScene>> = {},
) {
  const components = filterCorollaComponents(COROLLA_DEFAULT_CONFIG, false);
  const circuits = filterCorollaCircuits(COROLLA_DEFAULT_CONFIG);
  return render(
    <CorollaWorkshopScene
      lang="en"
      config={COROLLA_DEFAULT_CONFIG}
      components={components}
      circuits={circuits}
      selectedId={null}
      onSelectComponent={onSelectComponent}
      forceFallback2D={forceFallback2D}
      {...overrides}
    />,
  );
}

describe('CorollaWorkshopScene', () => {
  it('applies exterior, engine bay, interior, undercarriage and reset camera presets', () => {
    renderScene();

    expect(sceneState.cameras).toHaveLength(1);
    expect(sceneState.controls).toHaveLength(1);
    const camera = sceneState.cameras[0];
    const controls = sceneState.controls[0];
    const position = () => [camera.position.x, camera.position.y, camera.position.z];
    const target = () => [controls.target.x, controls.target.y, controls.target.z];

    expect(position()).toEqual([3.55, 2.35, 4.15]);
    expect(target()).toEqual([0, 0.32, 0.08]);

    fireEvent.click(screen.getByRole('button', { name: 'Engine Bay' }));
    expect(position()).toEqual([1.3, 1.45, 2.3]);
    expect(target()).toEqual([0, 0.6, 1.35]);

    fireEvent.click(screen.getByRole('button', { name: 'Interior' }));
    expect(position()).toEqual([0.02, 1.2, -0.12]);
    expect(target()).toEqual([-0.12, 0.88, 0.58]);

    fireEvent.click(screen.getByRole('button', { name: 'Undercarriage' }));
    expect(position()).toEqual([3.0, -1.15, 3.65]);
    expect(target()).toEqual([0, 0.38, 0.12]);

    fireEvent.click(screen.getByRole('button', { name: 'Reset Camera' }));
    expect(position()).toEqual([3.55, 2.35, 4.15]);
    expect(target()).toEqual([0, 0.32, 0.08]);
  });

  it('falls back to the interactive 2D workshop when WebGL is unavailable', () => {
    const onSelectComponent = vi.fn();
    renderScene(true, onSelectComponent);

    expect(screen.getByRole('region', { name: '2D Interactive Workshop Fallback' })).toBeTruthy();
    expect(screen.getByText(/WebGL is unavailable on this device/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Engine Bay' })).toBeNull();

    const firstComponent = filterCorollaComponents(COROLLA_DEFAULT_CONFIG, false)[0];
    const button = screen.getByText(firstComponent.name).closest('button');
    expect(button).toBeTruthy();
    fireEvent.click(button!);
    expect(onSelectComponent).toHaveBeenCalledWith(firstComponent.id);
  });

  it('applies front, rear, side and top camera presets and opens the hood for engine-bay mode', () => {
    renderScene();
    const camera = sceneState.cameras[0];
    const controls = sceneState.controls[0];
    const position = () => [camera.position.x, camera.position.y, camera.position.z];
    const target = () => [controls.target.x, controls.target.y, controls.target.z];

    fireEvent.click(screen.getByRole('button', { name: 'Front' }));
    expect(position()).toEqual([0, 1.15, 6.2]);
    expect(target()).toEqual([0, 0.7, 0]);

    fireEvent.click(screen.getByRole('button', { name: 'Rear' }));
    expect(position()).toEqual([0, 1.2, -6.2]);

    fireEvent.click(screen.getByRole('button', { name: 'Side' }));
    expect(position()).toEqual([6.2, 1.2, 0]);

    fireEvent.click(screen.getByRole('button', { name: 'Top' }));
    expect(position()).toEqual([0.01, 7.4, 0.02]);
    expect(target()).toEqual([0, 0.35, 0]);

    fireEvent.click(screen.getByRole('button', { name: 'Engine Bay' }));
    expect(position()).toEqual([1.3, 1.45, 2.3]);
    expect(sceneState.builder.setBodyState).toHaveBeenCalledWith(
      expect.objectContaining({ hoodOpen: true }),
    );
  });

  it('drives view modes, body panel controls, labels and visibility props through the scene handle', () => {
    const { rerender } = renderScene();

    fireEvent.click(screen.getByRole('button', { name: 'Open hood' }));
    expect(sceneState.builder.setBodyState).toHaveBeenCalledWith(
      expect.objectContaining({ hoodOpen: true }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Close hood' }));
    expect(sceneState.builder.setBodyState).toHaveBeenLastCalledWith(
      expect.objectContaining({ hoodOpen: false }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'X-ray view' }));
    expect(sceneState.builder.setViewMode).toHaveBeenCalledWith('xray');
    fireEvent.click(screen.getByRole('button', { name: 'Cutaway view' }));
    expect(sceneState.builder.setViewMode).toHaveBeenCalledWith('cutaway');
    fireEvent.click(screen.getByRole('button', { name: 'Exploded view' }));
    expect(sceneState.builder.setViewMode).toHaveBeenCalledWith('exploded');
    expect(sceneState.builder.setBodyState).toHaveBeenLastCalledWith({
      hoodOpen: true,
      doorsOpen: true,
      trunkOpen: true,
    });

    expect(screen.getByRole('button', { name: 'Labels: All' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Labels: Selected' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Labels: Off' })).toBeTruthy();

    sceneState.builder.setHiddenComponents.mockClear();
    rerender(
      <CorollaWorkshopScene
        lang="en"
        config={COROLLA_DEFAULT_CONFIG}
        components={filterCorollaComponents(COROLLA_DEFAULT_CONFIG, false)}
        circuits={filterCorollaCircuits(COROLLA_DEFAULT_CONFIG)}
        selectedId="cor_eng_1zzfe"
        onSelectComponent={vi.fn()}
        hiddenComponentIds={new Set(['cor_eng_1zzfe'])}
      />,
    );
    expect(sceneState.builder.setHiddenComponents).toHaveBeenCalledWith(
      new Set(['cor_eng_1zzfe']),
    );
    expect(sceneState.builder.highlightComponent).toHaveBeenCalledWith('cor_eng_1zzfe');
  });

  it('focuses camera on requested component bounds and shows simulation telemetry disclaimer', () => {
    const { rerender } = renderScene();
    const camera = sceneState.cameras[0];
    const controls = sceneState.controls[0];

    rerender(
      <CorollaWorkshopScene
        lang="en"
        config={COROLLA_DEFAULT_CONFIG}
        components={filterCorollaComponents(COROLLA_DEFAULT_CONFIG, false)}
        circuits={filterCorollaCircuits(COROLLA_DEFAULT_CONFIG)}
        selectedId={null}
        onSelectComponent={vi.fn()}
        focusComponentId="cor_eng_1zzfe"
        focusTrigger={1}
        simulation={computeCorollaSimulation({ keyState: 'running', throttlePct: 0, secondsRunning: 0 })}
      />,
    );

    expect(sceneState.builder.getComponentBounds).toHaveBeenCalledWith('cor_eng_1zzfe');
    expect(controls.target.x).toBeCloseTo(0.1);
    expect(controls.target.y).toBeCloseTo(0.4);
    expect(controls.target.z).toBeCloseTo(1.3);
    expect(camera.position.x).not.toBeCloseTo(3.2);
    expect(screen.getByText('750')).toBeTruthy();
    expect(screen.getByText(/Every reading is educational simulation data/)).toBeTruthy();
  });
});
