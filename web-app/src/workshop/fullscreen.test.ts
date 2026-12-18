import { describe, expect, it } from 'vitest';
import { toggleWorkshopFullscreen } from './fullscreen';

describe('fullscreen helper', () => {
  it('enters native fullscreen when the browser API resolves', async () => {
    const element = { requestFullscreen: async () => undefined };
    const result = await toggleWorkshopFullscreen(element, {}, false);
    expect(result).toEqual({ active: true, mode: 'native', usedFallback: false });
  });

  it('falls back to the CSS overlay when requestFullscreen is unavailable', async () => {
    const result = await toggleWorkshopFullscreen({}, {}, false);
    expect(result).toEqual({ active: true, mode: 'fallback', usedFallback: true });
  });

  it('falls back when the browser rejects requestFullscreen', async () => {
    const element = {
      requestFullscreen: async () => {
        throw new Error('sandboxed iframe');
      },
    };
    const result = await toggleWorkshopFullscreen(element, {}, false);
    expect(result).toEqual({ active: true, mode: 'fallback', usedFallback: true });
  });

  it('closes an active CSS fallback and native fullscreen', async () => {
    const closedFallback = await toggleWorkshopFullscreen({}, {}, true);
    expect(closedFallback.active).toBe(false);

    const element = { requestFullscreen: async () => undefined };
    let exited = false;
    const doc = {
      fullscreenElement: element,
      exitFullscreen: async () => {
        exited = true;
      },
    };
    const closedNative = await toggleWorkshopFullscreen(element, doc, false);
    expect(closedNative.active).toBe(false);
    expect(exited).toBe(true);
  });
});
