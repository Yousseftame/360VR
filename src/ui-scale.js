/**
 * UI SCALE — keeps the interface the same *proportion* of the screen on every desktop.
 * ---------------------------------------------------------------------------
 * The HUD was designed on a ~1920×1080 window. This sets the CSS variable --ui
 * (used as `zoom` on the floating panels, see "Responsive desktop scaling" in
 * style.css):
 *   - big screens (1440p, ultrawide, 4K): grows with the window, up to 2.4×
 *   - normal desktops / laptops: 1
 *   - short or narrow desktop windows: shrinks a little (never below 0.8)
 *     so nothing collides; phones turned sideways (< 520px tall): down to 0.62
 *   - phones / small tablets (≤ 640px wide): 1 — they have their own layout
 */
const DESIGN_W = 1920;
const DESIGN_H = 1080;

export function computeUiScale(w, h) {
  if (w <= 640) return 1;
  const up = Math.min(w / DESIGN_W, h / DESIGN_H);
  if (up > 1) return round(Math.min(up, 2.4));
  const down = Math.min(1, h / 760, w / 1180);
  // very short screens (phones turned sideways): allow a smaller interface
  return round(Math.max(h < 520 ? 0.62 : 0.8, down));
}

const round = (v) => Math.round(v * 100) / 100;

let current = 1;
/** Current scale factor (1 = design size) */
export const uiScale = () => current;

/** Applies the scale now and on every resize; `onChange(scale)` runs when it changes */
export function initUiScale(onChange) {
  const listeners = onChange ? [onChange] : [];
  const apply = () => {
    const next = computeUiScale(window.innerWidth, window.innerHeight);
    if (next === current && document.documentElement.style.getPropertyValue('--ui')) return;
    current = next;
    document.documentElement.style.setProperty('--ui', String(next));
    listeners.forEach((fn) => fn(next));
  };
  apply();
  window.addEventListener('resize', apply);
  return { onChange: (fn) => listeners.push(fn) };
}
