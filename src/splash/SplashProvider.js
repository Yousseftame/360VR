/**
 * Module-side access to the Quip splash state.
 * The splash itself (SplashScreen + SplashProvider) lives in /public/splash.js —
 * a tiny classic script that runs before the tour bundle so the splash starts instantly.
 */

/** True once the splash has finished */
export function useSplashDone() {
  return window.QuipSplash?.useSplashDone() ?? true;
}

/** Run `cb` when the splash finishes (immediately if it already has, or if there is none) */
export function onSplashDone(cb) {
  if (window.QuipSplash) window.QuipSplash.onSplashDone(cb);
  else cb();
}
