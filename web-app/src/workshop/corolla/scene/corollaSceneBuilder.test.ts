import { describe, expect, it } from 'vitest';
import { COROLLA_DEFAULT_CONFIG } from '../corollaData';
import { buildCorollaScene } from './corollaSceneBuilder';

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
});
