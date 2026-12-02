/**
 * CONSTRUCTION PROGRESS TIMELINE
 * ---------------------------------------------------------------------------
 * The same spot of the building at different construction stages:
 *  - a timeline bar (stages + dates) cross-fades the 360° photo between stages,
 *    keeping the visitor's view direction
 *  - "Compare": before | after split view with a draggable divider
 *  - "Play": runs through all stages like a time-lapse
 *  - the chosen stage stays selected while walking to other tracked spots
 *
 * Photos: public/panos/progress/<spot>-<stage>.jpg (the last stage is the normal
 * tour photo). The current ones are SIMULATED demo stages made by
 * tools/make-demo-stages.py — replace them with real site photos and set
 * DEMO = false.
 */

export const DEMO = true;

/** Stages in order. The last one is the finished building (the tour's own photos). */
export const STAGES = [
  { id: 'structure', label: 'Structure', date: 'Mar 2025' },
  { id: 'walls', label: 'Walls & MEP', date: 'Aug 2025' },
  { id: 'finishing', label: 'Finishing', date: 'Jan 2026' },
  { id: 'handover', label: 'Handover', date: 'May 2026' },
];

/** Spots (viewpoint ids) that have progress photos for every stage */
export const TRACKED = ['porch', 'aisle', 'stairFoot', 'upperEast', 'council', 'banquet'];

const FADE_MS = 900;
const PLAY_STEP_MS = 2400;
const LAST = STAGES.length - 1;

const ICON = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6.5" y="5" width="3.6" height="14" rx="1" fill="currentColor"/><rect x="13.9" y="5" width="3.6" height="14" rx="1" fill="currentColor"/></svg>',
  compare: '<svg viewBox="0 0 24 24"><path d="M12 3v18M4 6h5v12H4zM15 6h5v12h-5z"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  handle: '<svg viewBox="0 0 24 24"><path d="M9 7l-5 5 5 5M15 7l5 5-5 5"/></svg>',
};
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

export function createProgress({ viewer, tour, nodes, walkTo, onChange }) {
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const tracked = TRACKED.filter((id) => nodeById.has(id));

  let open = false;
  let stage = LAST; // selected stage (kept while walking between tracked spots)
  let shown = LAST; // stage currently on screen
  let comparing = false;
  let before = 0; // compare: left side stage
  let playing = false;
  let job = 0; // cancels superseded photo swaps

  const here = () => tour.getCurrentNode()?.id;
  const isTracked = (id = here()) => tracked.includes(id);
  const photo = (id, i) => (i === LAST ? nodeById.get(id).panorama : `/panos/progress/${id}-${STAGES[i].id}.jpg`);

  // ------------------------------------------------------------------ markup
  const bar = document.createElement('section');
  bar.className = 'tl';
  bar.setAttribute('aria-label', 'Construction timeline');
  bar.setAttribute('aria-hidden', 'true');
  bar.innerHTML = `
    <header class="tl__head">
      <span class="tl__title">Construction timeline</span>
      ${DEMO ? '<span class="tl__demo" title="Simulated stages for demonstration">Demo</span>' : ''}
      <span class="tl__where"></span>
      <div class="tl__actions">
        <button type="button" class="tl__btn" data-tl="play" aria-label="Play the build">${ICON.play}</button>
        <button type="button" class="tl__btn" data-tl="compare" aria-label="Compare before and after">${ICON.compare}<span>Compare</span></button>
        <button type="button" class="tl__btn tl__btn--icon" data-tl="close" aria-label="Close the timeline">${ICON.close}</button>
      </div>
    </header>
    <div class="tl__track">
      <div class="tl__line"><i class="tl__fill"></i></div>
      ${STAGES.map(
        (s, i) => `<button type="button" class="tl__stop" data-stage="${i}" style="--i:${i}">
          <span class="tl__dot"></span><b>${esc(s.label)}</b><small>${esc(s.date)}</small></button>`
      ).join('')}
    </div>
    <div class="tl__empty">
      <p>No progress photos at this spot yet. Jump to a tracked spot:</p>
      <div class="tl__spots">${tracked
        .map((id) => `<button type="button" class="tl__spot" data-spot="${id}">${esc(nodeById.get(id).name)}</button>`)
        .join('')}</div>
    </div>`;
  (document.getElementById('app') || document.body).appendChild(bar);

  // Compare overlay lives inside the viewer (works in full screen too)
  const cmp = document.createElement('div');
  cmp.className = 'tl-compare';
  cmp.tabIndex = 0; // ← / → move the divider
  cmp.setAttribute('aria-label', 'Before and after comparison: drag to compare');
  cmp.innerHTML = `
    <canvas class="tl-compare__shot"></canvas>
    <div class="tl-compare__divider"><span class="tl-compare__handle">${ICON.handle}</span></div>
    <span class="tl-compare__label tl-compare__label--before"></span>
    <span class="tl-compare__label tl-compare__label--after"></span>`;
  viewer.container.appendChild(cmp);
  const shot = cmp.querySelector('canvas');

  const stops = [...bar.querySelectorAll('.tl__stop')];
  const playBtn = bar.querySelector('[data-tl="play"]');
  const compareBtn = bar.querySelector('[data-tl="compare"]');

  function render() {
    const ok = isTracked();
    bar.classList.toggle('is-empty', !ok);
    bar.classList.toggle('is-comparing', comparing);
    bar.classList.toggle('is-playing', playing);
    bar.querySelector('.tl__where').textContent = ok ? `· ${nodeById.get(here()).name}` : '';
    const active = comparing ? before : stage;
    stops.forEach((s, i) => {
      s.classList.toggle('is-active', i === active);
      s.classList.toggle('is-past', i < active);
      s.classList.toggle('is-after', comparing && i === LAST);
      s.setAttribute('aria-pressed', String(i === active));
    });
    bar.style.setProperty('--progress', String(active / LAST));
    playBtn.innerHTML = playing ? ICON.pause : ICON.play;
    playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play the build');
    compareBtn.classList.toggle('is-on', comparing);
    bar.querySelectorAll('.tl__spot').forEach((b) => b.classList.toggle('is-here', b.dataset.spot === here()));
  }

  // ------------------------------------------------------------ photo swap
  /** Shows stage `i` at the current spot; resolves when the photo is on screen */
  async function show(i, { fade = true } = {}) {
    const id = here();
    if (!isTracked(id) || i === shown) return;
    const my = ++job;
    try {
      await viewer.setPanorama(photo(id, i), {
        showLoader: false,
        transition: fade ? { effect: 'fade', speed: FADE_MS, rotation: false } : false,
      });
      if (my === job) shown = i;
    } catch {
      // superseded by a newer swap or a walk to another spot
    }
  }

  function preload(id = here()) {
    if (!isTracked(id)) return;
    STAGES.forEach((_, i) => {
      if (i !== LAST) new Image().src = photo(id, i);
    });
  }

  function select(i) {
    stopPlay();
    if (comparing) {
      setBefore(i === LAST ? 0 : i);
      return;
    }
    stage = i;
    render();
    show(i);
  }

  // ------------------------------------------------------------------ play
  async function play() {
    if (!isTracked()) return;
    if (comparing) await stopCompare();
    playing = true;
    const startedAt = here();
    for (let i = stage === LAST ? 0 : stage; i <= LAST && playing && here() === startedAt; i++) {
      stage = i;
      render();
      await show(i);
      if (i < LAST) await new Promise((r) => setTimeout(r, PLAY_STEP_MS));
    }
    playing = false;
    render();
  }
  function stopPlay() {
    if (!playing) return;
    playing = false;
    render();
  }

  // --------------------------------------------------------------- compare
  let dividerX = 0.5;
  function setDivider(x) {
    dividerX = Math.min(0.97, Math.max(0.03, x));
    cmp.style.setProperty('--x', `${dividerX * 100}%`);
  }

  /** Captures stage `b` at the current view as the "before" picture, then shows the finished stage */
  async function capture(b) {
    await show(b, { fade: false });
    viewer.needsUpdate();
    await nextFrame();
    const src = viewer.container.querySelector('.psv-canvas');
    shot.width = src.width;
    shot.height = src.height;
    shot.getContext('2d').drawImage(src, 0, 0);
    await show(LAST, { fade: false });
  }

  async function setBefore(b) {
    before = b;
    render();
    cmp.querySelector('.tl-compare__label--before').textContent = `Before · ${STAGES[b].label} · ${STAGES[b].date}`;
    cmp.classList.add('is-busy');
    await capture(b);
    cmp.classList.remove('is-busy');
  }

  async function startCompare() {
    if (comparing || !isTracked()) return;
    stopPlay();
    comparing = true;
    document.body.classList.add('is-comparing');
    viewer.setOption('mousemove', false);
    viewer.setOption('mousewheel', false);
    cmp.querySelector('.tl-compare__label--after').textContent = `Now · ${STAGES[LAST].label} · ${STAGES[LAST].date}`;
    setDivider(0.5);
    onChange?.();
    await setBefore(stage === LAST ? 0 : stage);
    if (comparing) cmp.classList.add('is-on');
  }

  async function stopCompare() {
    if (!comparing) return;
    comparing = false;
    cmp.classList.remove('is-on');
    document.body.classList.remove('is-comparing');
    viewer.setOption('mousemove', true);
    viewer.setOption('mousewheel', true);
    render();
    onChange?.();
    shown = LAST; // the finished photo is on screen after a comparison
    await show(stage, { fade: false });
  }

  // drag the divider (anywhere on the picture)
  let dragging = false;
  const fromEvent = (e) => {
    const r = cmp.getBoundingClientRect();
    setDivider((e.clientX - r.left) / r.width);
  };
  cmp.addEventListener('pointerdown', (e) => {
    dragging = true;
    cmp.setPointerCapture(e.pointerId);
    fromEvent(e);
    e.stopPropagation();
  });
  cmp.addEventListener('pointermove', (e) => dragging && fromEvent(e));
  const endDrag = () => (dragging = false);
  cmp.addEventListener('pointerup', endDrag);
  cmp.addEventListener('pointercancel', endDrag);
  cmp.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') setDivider(dividerX - 0.05);
    if (e.key === 'ArrowRight') setDivider(dividerX + 0.05);
  });
  window.addEventListener('resize', () => comparing && stopCompare());

  // ------------------------------------------------------------- open/close
  function setOpen(next) {
    if (open === next) return;
    open = next;
    bar.classList.toggle('is-open', open);
    bar.setAttribute('aria-hidden', String(!open));
    document.body.classList.toggle('timeline-open', open);
    if (open) {
      preload();
      render();
      if (stage !== LAST) show(stage);
    } else {
      stopPlay();
      stopCompare();
      if (shown !== LAST) show(LAST);
    }
    onChange?.();
  }

  // walking to another spot: keep the chosen stage where photos exist
  tour.addEventListener('node-changed', () => {
    shown = LAST;
    if (comparing) {
      comparing = false;
      cmp.classList.remove('is-on');
      document.body.classList.remove('is-comparing');
      viewer.setOption('mousemove', true);
      viewer.setOption('mousewheel', true);
      onChange?.();
    }
    if (!open) return;
    render();
    preload();
    if (stage !== LAST) show(stage, { fade: true });
  });

  bar.addEventListener('click', (e) => {
    const stop = e.target.closest('[data-stage]');
    if (stop) return select(Number(stop.dataset.stage));
    const spot = e.target.closest('[data-spot]');
    if (spot) return walkTo(spot.dataset.spot);
    const act = e.target.closest('[data-tl]')?.dataset.tl;
    if (act === 'close') setOpen(false);
    else if (act === 'play') (playing ? stopPlay() : play());
    else if (act === 'compare') (comparing ? stopCompare() : startCompare());
  });

  render();
  return {
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!open),
    isOpen: () => open,
    isComparing: () => comparing,
    isBusy: () => comparing || playing,
  };
}
