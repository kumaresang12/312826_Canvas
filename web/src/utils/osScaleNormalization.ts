const EPSILON = 0.01;

let isInitialized = false;
let cleanupFn: (() => void) | null = null;

function isWindowsPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /win/i.test(navigator.userAgent);
}

function resetNormalization(root: HTMLElement): void {
  root.classList.remove('os-scale-normalized');
  root.style.setProperty('--os-scale-inverse', '1');
  root.style.setProperty('--os-scale-compensation', '1');
}

/**
 * Keeps the UI visually consistent across Windows OS display scales
 * by applying an inverse page scale based on devicePixelRatio.
 * Returns a cleanup function to remove event listeners.
 */
export function initializeOSScaleNormalization(): (() => void) | void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  // Prevent duplicate initialization during HMR / repeated bootstraps
  if (isInitialized) {
    return cleanupFn || undefined;
  }

  const root = document.documentElement;

  const applyNormalization = () => {
    if (!isWindowsPlatform()) {
      resetNormalization(root);
      return;
    }

    const currentRatio = window.devicePixelRatio || 1;
    const effectiveRatio = Number(currentRatio.toFixed(3));

    if (effectiveRatio <= 1 + EPSILON) {
      resetNormalization(root);
      return;
    }

    const inverseScale = Number((1 / effectiveRatio).toFixed(6));
    root.style.setProperty('--os-scale-inverse', `${inverseScale}`);
    root.style.setProperty('--os-scale-compensation', `${effectiveRatio}`);
    root.classList.add('os-scale-normalized');
  };

  applyNormalization();
  window.addEventListener('resize', applyNormalization, { passive: true });
  window.visualViewport?.addEventListener('resize', applyNormalization, { passive: true });

  // Define cleanup function
  cleanupFn = () => {
    window.removeEventListener('resize', applyNormalization);
    window.visualViewport?.removeEventListener('resize', applyNormalization);
    isInitialized = false;
    cleanupFn = null;
  };

  isInitialized = true;
  return cleanupFn;
}
