// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sceneState = vi.hoisted(() => ({
  cameras: [] as Array<{ position: { x: number; y: number; z: number } }>,
  controls: [] as Array<{ target: { x: number; y: number; z: number } }>,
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
    updateConfig: vi.fn(),
    highlightComponent: vi.fn(),
    dispose: vi.fn(),
  })),
}));

import { CorollaWorkshopScene } from './CorollaWorkshopScene';
import { COROLLA_DEFAULT_CONFIG, filterCorollaComponents } from './corollaData';
import { filterCorollaCircuits } from './corollaElectrical';

beforeEach(() => {
  sceneState.cameras.length = 0;
  sceneState.controls.length = 0;
  vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderScene(forceFallback2D = false, onSelectComponent = vi.fn()) {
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

    expect(position()).toEqual([3.2, 2.0, 3.6]);
    expect(target()).toEqual([0, 0.55, 0.2]);

    fireEvent.click(screen.getByRole('button', { name: 'Engine Bay' }));
    expect(position()).toEqual([1.3, 1.45, 2.3]);
    expect(target()).toEqual([0, 0.6, 1.35]);

    fireEvent.click(screen.getByRole('button', { name: 'Interior' }));
    expect(position()).toEqual([0.05, 1.35, -0.85]);
    expect(target()).toEqual([0, 0.9, 0.45]);

    fireEvent.click(screen.getByRole('button', { name: 'Undercarriage' }));
    expect(position()).toEqual([2.2, -0.55, 1.8]);
    expect(target()).toEqual([0, 0.35, 0.5]);

    fireEvent.click(screen.getByRole('button', { name: 'Reset Camera' }));
    expect(position()).toEqual([3.2, 2.0, 3.6]);
    expect(target()).toEqual([0, 0.55, 0.2]);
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
});
