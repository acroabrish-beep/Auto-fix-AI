// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { CampusCarScene } from './CampusCarScene';

describe('CampusCarScene fallback', () => {
  it('reports an honest error when WebGL is unavailable and disposes safely', () => {
    const mount = document.createElement('div');
    Object.defineProperty(mount, 'clientWidth', { value: 640 });
    Object.defineProperty(mount, 'clientHeight', { value: 420 });
    document.body.appendChild(mount);
    const errors: string[] = [];
    const scene = new CampusCarScene({ mount, onError: (message) => errors.push(message) });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/WebGL|context/i);
    expect(() => scene.dispose()).not.toThrow();
    mount.remove();
  });
});
