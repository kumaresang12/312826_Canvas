const EPSILON = 0.01;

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
 */
export function initializeOSScaleNormalization(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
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
}
