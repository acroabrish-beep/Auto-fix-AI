/**
 * Full-screen helper with a CSS fallback.
 *
 * The Fullscreen API is not available in every embedded browser or test
 * environment. Callers get an explicit result instead of having to guess
 * whether the browser honoured the request.
 */

export interface FullscreenElementLike {
  requestFullscreen?: () => Promise<void>;
}

export interface FullscreenDocumentLike {
  fullscreenElement?: unknown;
  exitFullscreen?: () => Promise<void>;
}

export interface FullscreenToggleResult {
  active: boolean;
  /** Native browser fullscreen or the in-page CSS fallback. */
  mode: 'native' | 'fallback';
  usedFallback: boolean;
}

/**
 * Toggle fullscreen for an element.
 *
 * - Native fullscreen is preferred when the API exists and resolves.
 * - If the API is missing or rejects, the caller can still use a CSS overlay.
 * - Passing `fallbackActive=true` closes an existing CSS fallback.
 */
export async function toggleWorkshopFullscreen(
  element: FullscreenElementLike | null,
  doc: FullscreenDocumentLike | null,
  fallbackActive: boolean,
): Promise<FullscreenToggleResult> {
  if (fallbackActive) {
    return { active: false, mode: 'fallback', usedFallback: false };
  }

  if (!element) {
    return { active: false, mode: 'fallback', usedFallback: false };
  }

  const nativeActive = Boolean(doc?.fullscreenElement && doc.fullscreenElement === element);
  if (nativeActive) {
    try {
      await doc?.exitFullscreen?.();
    } catch {
      // The browser can reject while a transition is in progress. The caller
      // will receive active=false and can resync on fullscreenchange.
    }
    return { active: false, mode: 'native', usedFallback: false };
  }

  if (typeof element.requestFullscreen === 'function') {
    try {
      await element.requestFullscreen();
      return { active: true, mode: 'native', usedFallback: false };
    } catch {
      // Fall through to the CSS overlay. This is common in sandboxed iframes.
    }
  }

  return { active: true, mode: 'fallback', usedFallback: true };
}
