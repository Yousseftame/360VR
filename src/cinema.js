/**
 * CINEMATIC TOUR — "Surprise me" plays the building like a short film.
 * ---------------------------------------------------------------------------
 * Title card -> letterbox bars -> the camera WALKS through the building
 * (every hop along the real path, up the staircase...) -> at each stop a slow
 * establishing pan, a close-up on the highlight and a film-style caption
 * -> end card with Replay / Explore.
 *
 * Tap the screen or press Space to pause, → to skip a chapter, Esc to leave.
 * The storyboard (STORY) is plain data: edit it for another building.
 */

// ------------------------------------------------------------------ storyboard
// node: viewpoint id · feature: poi id to close in on (optional)
// look: { pitch, zoom } for the establishing shot · pan: degrees swept (+ right, − left)
const STORY = [
  {
    node: 'porch',
    chapter: 'Prologue',
    title: 'The Entrance',
    text: 'Columned arcades face the city ring road. Step inside.',
    start: { yaw: -35, pitch: 4, zoom: 18 },
    pan: 55,
  },
  {
    node: 'lowerEast',
    feature: 'poi-vaults',
    chapter: 'Chapter I · Ground floor',
    title: 'The Lower Hall',
    text: 'Cross vaults, terracotta floors and light from the courtyard windows.',
    pan: -40,
  },
  {
    node: 'stairFoot',
    feature: 'poi-stair',
    chapter: 'Chapter II',
    title: 'The Grand Staircase',
    text: 'Modelled on the ceremonial stairs of Baroque palaces.',
    pan: 35,
  },
  {
    node: 'stairTop',
    chapter: 'Chapter III · Main floor',
    title: 'A Stucco Sky',
    text: 'At the head of the stairs, ornate stucco and a chandelier crown the stairwell.',
    look: { pitch: 70, zoom: 14 },
    pan: 60,
  },
  {
    node: 'council',
    feature: 'poi-coffers',
    chapter: 'Chapter IV',
    title: 'The Historic Council Chamber',
    text: 'A painted, gilded coffered ceiling — one of the building’s treasures.',
    pan: -35,
  },
  {
    node: 'upperEast',
    feature: 'poi-ceiling',
    chapter: 'Chapter V',
    title: 'The Upper Hall',
    text: 'Art Nouveau stucco, crystal chandeliers and polished red marble.',
    pan: 40,
  },
  {
    node: 'banquet',
    feature: 'poi-stage',
    chapter: 'Chapter VI',
    title: 'The Banquet Hall',
    text: 'Rebuilt in 1968 for receptions, concerts and celebrations.',
    pan: -45,
  },
  {
    node: 'cityCouncil',
    feature: 'poi-presidium',
    chapter: 'Finale',
    title: 'The City Council Chamber',
    text: 'Where Leipzig’s city council meets today.',
    pan: 40,
  },
];

const T = {
  title: 4200, // opening title card
  establish: 5200, // slow pan on arrival
  closeUp: 2800, // glide to the highlight
  hold: 3200, // linger on it
  hopPause: 120, // between walking hops
};

const DEG = Math.PI / 180;
const shortest = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (t) => -(Math.cos(Math.PI * t) - 1) / 2; // easeInOutSine: soft, cinematic
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ICON = {
  pause: '<svg viewBox="0 0 24 24"><rect x="6.5" y="5" width="3.6" height="14" rx="1"/><rect x="13.9" y="5" width="3.6" height="14" rx="1"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7.5 4.8v14.4L19 12z"/></svg>',
  skip: '<svg viewBox="0 0 24 24"><path d="M5 5.5v13l9-6.5zM16 5.5h3v13h-3z"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  replay: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

const ABORT = Symbol('abort');
const SKIP = Symbol('skip');

export function createCinema({ viewer, tour, nodes, pois, walkTo, buildingName, onStart, onEnd }) {
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const poiById = new Map(pois.map((p) => [p.id, p]));
  const story = STORY.filter((s) => nodeById.has(s.node));

  let active = false;
  let paused = false;
  let skipRequested = false;
  let runId = 0;
  let resumeWaiters = [];

  // ------------------------------------------------------------------ markup
  const root = document.createElement('div');
  root.className = 'cine';
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = `
    <div class="cine__vignette"></div>
    <div class="cine__bar cine__bar--top">
      <span class="cine__brand"><b>QUIP</b> · Cinematic tour</span>
      <div class="cine__controls">
        <button type="button" class="cine__btn" data-cine="pause" aria-label="Pause">${ICON.pause}</button>
        <button type="button" class="cine__btn" data-cine="skip" aria-label="Next chapter">${ICON.skip}</button>
        <button type="button" class="cine__btn" data-cine="exit" aria-label="Leave the cinematic tour">${ICON.close}</button>
      </div>
    </div>
    <div class="cine__bar cine__bar--bottom">
      <div class="cine__next"><span class="cine__next-dot"></span><span class="cine__next-label"></span></div>
      <div class="cine__progress">${story.map(() => '<span class="cine__seg"><i></i></span>').join('')}</div>
    </div>
    <div class="cine__caption">
      <span class="cine__chapter"></span>
      <h2 class="cine__title"></h2>
      <p class="cine__text"></p>
    </div>
    <div class="cine__paused"><button type="button" class="cine__resume" data-cine="pause" aria-label="Resume">${ICON.play}</button><span>Paused · look around, then press play</span></div>
    <div class="cine__card cine__card--title">
      <img src="/quip-branding-07.png" alt="QUIP" class="cine__logo" />
      <span class="cine__presents">presents</span>
      <h1 class="cine__headline">${esc(buildingName)}</h1>
      <span class="cine__tagline">A cinematic 360° journey</span>
    </div>
    <div class="cine__card cine__card--end">
      <span class="cine__presents">Thank you for watching</span>
      <h1 class="cine__headline">${esc(buildingName)}</h1>
      <div class="cine__end-actions">
        <button type="button" class="cine__cta cine__cta--ghost" data-cine="replay">${ICON.replay}<span>Watch again</span></button>
        <button type="button" class="cine__cta" data-cine="exit"><span>Explore on your own</span></button>
      </div>
    </div>`;
  (document.getElementById('app') || document.body).appendChild(root);

  const $ = (sel) => root.querySelector(sel);
  const caption = $('.cine__caption');
  const segs = [...root.querySelectorAll('.cine__seg')];
  const nextBox = $('.cine__next');
  const pauseBtn = root.querySelector('[data-cine="pause"]');

  // ----------------------------------------------------------- flow control
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const guard = (id) => {
    if (id !== runId) throw ABORT;
    if (skipRequested) throw SKIP;
  };
  const waitWhilePaused = () => (paused ? new Promise((r) => resumeWaiters.push(r)) : Promise.resolve());

  /** Smooth camera move; resolves false if paused / skipped / stopped midway */
  function move(to, ms, id) {
    return new Promise((resolve) => {
      const from = { ...viewer.getPosition(), zoom: viewer.getZoomLevel() };
      const dYaw = to.yaw === undefined ? 0 : shortest(to.yaw - from.yaw);
      const pitch = to.pitch ?? from.pitch;
      const zoom = to.zoom ?? from.zoom;
      const t0 = performance.now();
      const frame = (now) => {
        if (id !== runId || paused || skipRequested) return resolve(false);
        const k = Math.min(1, (now - t0) / ms);
        const e = ease(k);
        viewer.rotate({ yaw: from.yaw + dYaw * e, pitch: from.pitch + (pitch - from.pitch) * e });
        viewer.zoom(from.zoom + (zoom - from.zoom) * e);
        if (k < 1) requestAnimationFrame(frame);
        else resolve(true);
      };
      requestAnimationFrame(frame);
    });
  }

  /** Runs a camera move; when paused midway, waits and continues to the same target */
  async function shot(to, ms, id) {
    for (;;) {
      await waitWhilePaused();
      guard(id);
      if (await move(to, ms, id)) return;
      guard(id);
    }
  }

  async function wait(ms, id) {
    let left = ms;
    while (left > 0) {
      await waitWhilePaused();
      guard(id);
      const step = Math.min(left, 100);
      await sleep(step);
      left -= step;
    }
    guard(id);
  }

  /** Shortest walking path between two viewpoints (breadth-first over the links) */
  function path(from, to) {
    const prev = new Map([[from, null]]);
    const queue = [from];
    while (queue.length) {
      const id = queue.shift();
      if (id === to) break;
      for (const l of nodeById.get(id)?.links ?? []) {
        if (!prev.has(l.nodeId)) {
          prev.set(l.nodeId, id);
          queue.push(l.nodeId);
        }
      }
    }
    if (!prev.has(to)) return [to];
    const route = [];
    for (let id = to; id && id !== from; id = prev.get(id)) route.unshift(id);
    return route;
  }

  async function walkAlong(toId, id) {
    const route = path(tour.getCurrentNode()?.id, toId);
    for (const hop of route) {
      await waitWhilePaused();
      if (id !== runId) throw ABORT;
      await walkTo(hop);
      await sleep(T.hopPause);
    }
  }

  // -------------------------------------------------------------------- UI
  function showCaption(scene) {
    $('.cine__chapter').textContent = scene.chapter;
    $('.cine__title').textContent = scene.title;
    $('.cine__text').textContent = scene.text;
    caption.classList.remove('is-in');
    void caption.offsetWidth; // restart the reveal animation
    caption.classList.add('is-in');
  }
  const hideCaption = () => caption.classList.remove('is-in');

  function showNext(scene) {
    $('.cine__next-label').textContent = `Next · ${scene.title}`;
    nextBox.classList.add('is-in');
  }
  const hideNext = () => nextBox.classList.remove('is-in');

  function setProgress(index, sceneMs) {
    segs.forEach((s, i) => {
      s.classList.toggle('is-done', i < index);
      s.classList.toggle('is-active', i === index);
      if (i === index) s.style.setProperty('--d', `${sceneMs}ms`);
    });
  }

  function setPaused(next) {
    if (!active || paused === next) return;
    paused = next;
    root.classList.toggle('is-paused', paused);
    pauseBtn.innerHTML = paused ? ICON.play : ICON.pause;
    pauseBtn.setAttribute('aria-label', paused ? 'Play' : 'Pause');
    viewer.setOption('mousemove', paused); // look around freely while paused
    if (!paused) {
      resumeWaiters.forEach((r) => r());
      resumeWaiters = [];
    }
  }

  // ------------------------------------------------------------------ film
  async function play(id) {
    // 1. title card over a black frame, jump to the entrance underneath
    root.classList.add('is-title');
    await sleep(900);
    guard(id);
    const first = story[0];
    if (tour.getCurrentNode()?.id !== first.node) {
      await tour.setCurrentNode(first.node, { effect: 'none', rotation: false, showLoader: false });
    }
    const s0 = first.start ?? { yaw: 0, pitch: 4, zoom: 18 };
    viewer.rotate({ yaw: s0.yaw * DEG, pitch: s0.pitch * DEG });
    viewer.zoom(s0.zoom);
    await wait(T.title - 900, id);
    root.classList.remove('is-title');
    root.classList.add('is-rolling');
    await wait(700, id);

    // 2. the chapters
    for (let i = 0; i < story.length; i++) {
      const scene = story[i];
      const feature = scene.feature && poiById.get(scene.feature);
      setProgress(i, T.establish + (feature ? T.closeUp + T.hold : 1200) + 4000);
      try {
        if (tour.getCurrentNode()?.id !== scene.node) {
          showNext(scene);
          await walkAlong(scene.node, id);
          hideNext();
        }
        guard(id);

        // establishing shot: slow pan with a gentle push-in
        showCaption(scene);
        const startYaw = viewer.getPosition().yaw;
        const look = scene.look ?? { pitch: 3, zoom: 34 };
        await shot({ yaw: startYaw + (scene.pan ?? 40) * DEG, pitch: look.pitch * DEG, zoom: look.zoom }, T.establish, id);

        // close-up on the highlight, then linger with a slow drift
        if (feature) {
          const { yaw, pitch } = feature.position;
          await shot({ yaw, pitch, zoom: 52 }, T.closeUp, id);
          await shot({ yaw: yaw + 4 * DEG, pitch, zoom: 58 }, T.hold, id);
        } else {
          await wait(1200, id);
        }
        hideCaption();
        await wait(500, id);
      } catch (e) {
        if (e !== SKIP) throw e;
        // skip: finish any walk in progress, then go straight to the next chapter
        skipRequested = false;
        hideCaption();
        hideNext();
        if (tour.getCurrentNode()?.id !== scene.node) await walkAlong(scene.node, id);
      }
    }

    // 3. end card
    setProgress(story.length, 0);
    await shot({ zoom: 22 }, 1800, id).catch((e) => {
      if (e === ABORT) throw e; // left during the last shot: no end card
    });
    root.classList.remove('is-rolling');
    root.classList.add('is-end');
  }

  // -------------------------------------------------------------- controls
  const rolling = () => root.classList.contains('is-rolling');

  async function start() {
    if (active) return;
    active = true;
    paused = false;
    skipRequested = false;
    const id = ++runId;
    root.className = 'cine is-on';
    root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-cinema');
    viewer.setOption('mousemove', false);
    viewer.setOption('mousewheel', false);
    pauseBtn.innerHTML = ICON.pause;
    onStart?.();
    try {
      await play(id);
    } catch (e) {
      if (e !== ABORT) console.error('[cinema]', e);
    }
  }

  function stop() {
    if (!active) return;
    active = false;
    runId++;
    paused = false;
    resumeWaiters.forEach((r) => r());
    resumeWaiters = [];
    root.className = 'cine';
    root.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('is-cinema');
    viewer.setOption('mousemove', true);
    viewer.setOption('mousewheel', true);
    hideCaption();
    hideNext();
    onEnd?.();
    // ease back to the normal eye-level view (animate() returns a thenable, not a Promise)
    Promise.resolve(viewer.animate({ zoom: 30, pitch: 0, speed: 900 })).catch(() => {});
  }

  function replay() {
    stop();
    setTimeout(start, 350);
  }

  root.addEventListener('click', (e) => {
    const act = e.target.closest('[data-cine]')?.dataset.cine;
    if (act === 'pause') setPaused(!paused);
    else if (act === 'skip' && !paused && rolling()) skipRequested = true;
    else if (act === 'exit') stop();
    else if (act === 'replay') replay();
  });

  // tapping the picture pauses the film (so the visitor can look around)
  viewer.container.addEventListener(
    'pointerdown',
    () => {
      if (active && rolling() && !paused) setPaused(true);
    },
    { capture: true }
  );

  window.addEventListener(
    'keydown',
    (e) => {
      if (!active) return;
      if (e.key === 'Escape') stop();
      else if (e.key === ' ') setPaused(!paused);
      else if (e.key === 'ArrowRight') {
        if (!paused && rolling()) skipRequested = true;
      }
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    { capture: true }
  );

  return { start, stop, isActive: () => active };
}
