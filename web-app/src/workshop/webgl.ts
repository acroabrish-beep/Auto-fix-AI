/**
 * Feature-detect WebGL without creating the real renderer.
 * The 3D workshop falls back to the existing 2D lab when this is false.
 */
export function isWebGLAvailable(): boolean {
  if (typeof document === 'undefined') return false;

  try {
    const canvas = document.createElement('canvas');
    const context =
      canvas.getContext('webgl2') ??
      canvas.getContext('webgl') ??
      canvas.getContext('experimental-webgl');

    return context !== null;
  } catch {
    return false;
  }
}
