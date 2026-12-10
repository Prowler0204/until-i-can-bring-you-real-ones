/**
 * Resolves when the browser has a quiet moment (or after `timeout` ms at the latest), so background
 * work such as thumbnails never lands in the middle of a page build or an animation.
 */
export function whenIdle(timeout = 1000): Promise<void> {
  return new Promise((resolve) => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(() => resolve(), { timeout });
    else setTimeout(resolve, 60);
  });
}
