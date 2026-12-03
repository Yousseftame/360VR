import { Viewer } from '@photo-sphere-viewer/core';
import { VirtualTourPlugin } from '@photo-sphere-viewer/virtual-tour-plugin';
import { MarkersPlugin } from '@photo-sphere-viewer/markers-plugin';
import { GalleryPlugin } from '@photo-sphere-viewer/gallery-plugin';

import '@photo-sphere-viewer/core/index.css';
import '@photo-sphere-viewer/virtual-tour-plugin/index.css';
import '@photo-sphere-viewer/markers-plugin/index.css';
import '@photo-sphere-viewer/gallery-plugin/index.css';
import AOS from 'aos';
import 'aos/dist/aos.css';
import './style.css';

import { TOUR, NODES, POIS } from './tour-data.js';
import { SITE } from './site.js';
import { MiniMap } from './minimap.js';
import { onSplashDone } from './splash/SplashProvider.js';
import { createIntroVideo } from './intro-video.js';
import { createGuide } from './guide.js';
import { createCinema } from './cinema.js';
import { createProgress } from './progress.js';
import { createVideoScene } from './video-scene.js';
import { initUiScale, uiScale } from './ui-scale.js';

// Interface scale for this screen size (big monitors / short laptop windows), set before any UI is built
const uiScaling = initUiScale();
import quipMark from './quip-mark.png';
import instructionImage from './instruction.png';

// ---------------------------------------------------------------------------
// 1. Convert our simple tour data into Photo Sphere Viewer "nodes"
// ---------------------------------------------------------------------------
const INFO_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="1.6" fill="currentColor"/><rect x="10.6" y="10.2" width="2.8" height="8.2" rx="1.4" fill="currentColor"/></svg>`;
const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Info point: frosted-glass badge with a soft halo; its label slides out on hover */
const poiMarker = (poi) => ({
  id: poi.id,
  position: poi.position, // pinned to the real feature in this photo
  html: `<div class="poi"><span class="poi__halo"></span><span class="poi__dot">${INFO_ICON}</span><span class="poi__label">${escapeHtml(poi.name)}</span></div>`,
  size: { width: 44, height: 44 },
  anchor: 'center center',
  content: poi.description, // opens the side panel on click
  data: { kind: 'poi' },
});

/** Walk point: a simple white ring with a chevron, resting on the floor toward the next viewpoint */
const WALK_ICON = `<svg viewBox="0 0 64 64" aria-hidden="true">
  <circle class="walk__fill" cx="32" cy="32" r="27"/>
  <circle class="walk__ring" cx="32" cy="32" r="27"/>
  <path class="walk__chevron" d="M21.5 37.5 L32 27 L42.5 37.5"/>
</svg>`;
function ringMarker(node, ring) {
  return {
    id: `walk-${node.id}-${ring.to}`,
    html: `<div class="walk">${WALK_ICON}</div>`,
    size: { width: ring.size, height: ring.size },
    anchor: 'center center',
    position: { yaw: ring.yaw, pitch: ring.pitch },
    data: { kind: 'walk', to: ring.to },
  };
}

const tourNodes = NODES.map((n, i) => ({
  id: n.id,
  panorama: n.panorama,
  thumbnail: n.thumbnail,
  panoData: n.panoData,
  name: n.name,
  caption: `<b>${i + 1}/${NODES.length}</b> · ${n.name}`,
  sphereCorrection: n.sphereCorrection,
  links: n.links, // still used for preloading + transition direction (arrows are hidden)
  markers: [
    ...n.rings.map((r) => ringMarker(n, r)),
    ...POIS.filter((p) => p.node === n.id).map(poiMarker), // only this room's own features
  ],
}));

// ---------------------------------------------------------------------------
// 2. Create the 360 viewer + plugins
//    Starts in Little Planet (stereographic) view and smoothly zooms into
//    normal 360° eye-level view right after the splash screen finishes.
// ---------------------------------------------------------------------------
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const PLANET_INTRO = !REDUCED_MOTION;
const NORMAL_MAX_FOV = 90;
const NORMAL_ZOOM_LVL = 30; // -> vFov = 72°
const PLANET_MAX_FOV = 155;
const PLANET_FISHEYE = 1.96;
const PLANET_START_YAW = -0.95; // rad (~-54°), sweeps gently to 0
const PLANET_START_PITCH = -Math.PI / 2;
const PLANET_END_ZOOM_LVL = ((PLANET_MAX_FOV - 72) / (PLANET_MAX_FOV - 30)) * 100; // exact 72° match

if (PLANET_INTRO) document.body.classList.add('is-intro');

const viewer = new Viewer({
  container: 'viewer',
  defaultYaw: PLANET_INTRO ? PLANET_START_YAW : 0,
  defaultPitch: PLANET_INTRO ? PLANET_START_PITCH : 0,
  defaultZoomLvl: PLANET_INTRO ? 0 : NORMAL_ZOOM_LVL,
  maxFov: PLANET_INTRO ? PLANET_MAX_FOV : NORMAL_MAX_FOV,
  fisheye: PLANET_INTRO ? PLANET_FISHEYE : 0,
  mousemove: !PLANET_INTRO,
  mousewheel: !PLANET_INTRO,
  touchmoveTwoFingers: false,
  mousewheelCtrlKey: false,
  navbar: false, // replaced by the custom control dock (#dock)
  // keep the last frame readable so the walk transition can take a snapshot of it
  rendererParameters: { alpha: true, antialias: true, preserveDrawingBuffer: true },
  loadingTxt: '',
  plugins: [
    MarkersPlugin.withConfig({ defaultHoverScale: false }),
    GalleryPlugin.withConfig({
      thumbnailSize: { width: 156, height: 100 },
      hideOnClick: true,
    }),
    VirtualTourPlugin.withConfig({
      positionMode: 'manual', // arrows are placed on the doorways seen in each photo
      renderMode: '3d',
      nodes: tourNodes,
      startNodeId: TOUR.startNodeId,
      preload: true, // neighbours are loaded in the background -> no loading screen
      transitionOptions: { showLoader: false, effect: 'fade', speed: 750, rotation: false },
    }),
  ],
});

const tour = viewer.getPlugin(VirtualTourPlugin);
const markers = viewer.getPlugin(MarkersPlugin);

// Preview card next to the cursor while hovering a floor ring
const walkCard = document.createElement('div');
walkCard.className = 'walk-card';
document.body.appendChild(walkCard);
markers.addEventListener('enter-marker', ({ marker }) => {
  if (marker.data?.kind !== 'walk') return;
  const t = NODES.find((x) => x.id === marker.data.to);
  walkCard.innerHTML = `<img src="${t.thumbnail}" alt=""><span>${escapeHtml(t.name)}</span>`;
  walkCard.classList.add('visible');
  minimap.setPreviewNode(marker.data.to);
});
markers.addEventListener('leave-marker', () => {
  walkCard.classList.remove('visible');
  minimap.setPreviewNode(null);
});
viewer.container.addEventListener('pointermove', (e) => {
  // the card is zoomed by --ui, so its own px are scaled: divide to land at the cursor
  const k = uiScale();
  walkCard.style.transform = `translate(${e.clientX / k + 16}px, ${e.clientY / k + 16}px)`;
});

// ---------------------------------------------------------------------------
// Walk transition (Matterport-style "fly-through")
//  1. turn smoothly toward the destination
//  2. glide forward (camera zooms in) while the next photo cross-fades in
//  3. "arrive": the new photo eases back out to the normal field of view
// Markers fade out while travelling and back in on arrival.
// ---------------------------------------------------------------------------
const DEG = Math.PI / 180;
const nodeById = new Map(NODES.map((n) => [n.id, n]));
let walking = false;

function directionTo(fromId, toId) {
  const link = tour.getCurrentNode()?.links.find((l) => l.nodeId === toId);
  if (link) return link.position.yaw;
  const a = nodeById.get(fromId);
  const b = nodeById.get(toId);
  if (!a || !b || a.floor !== b.floor) return null; // other floor: no turn, just glide
  return Math.atan2(b.x - a.x, b.y - a.y);
}

/** Freezes the current view into an overlay canvas (used to "fly" out of the old photo) */
function snapshotView() {
  const src = viewer.container.querySelector('.psv-canvas');
  const shot = document.createElement('canvas');
  shot.className = 'walk-shot';
  shot.width = src.width;
  shot.height = src.height;
  shot.getContext('2d').drawImage(src, 0, 0);
  viewer.container.appendChild(shot);
  return shot;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function walkTo(toId) {
  const from = tour.getCurrentNode();
  if (walking || !from || from.id === toId) return;
  walking = true;
  autoRotate.pause(0);
  document.body.classList.add('is-walking');
  walkCard.classList.remove('visible');
  minimap.setPreviewNode(null);
  let shot = null;
  try {
    // 1. quick, smooth turn toward the destination
    const yaw = directionTo(from.id, toId);
    if (yaw !== null) {
      const cur = viewer.getPosition();
      const turn = Math.abs(Math.atan2(Math.sin(yaw - cur.yaw), Math.cos(yaw - cur.yaw))) / DEG;
      if (turn > 4 || Math.abs(cur.pitch) > 0.15) {
        await viewer.animate({ yaw, pitch: -0.04, speed: Math.min(560, 200 + turn * 2), easing: 'inOutCubic' });
      }
    }

    // 2. freeze the old view on top, switch the scene underneath instantly (already
    //    preloaded) at the normal field of view, then glide the old view forward and dissolve it
    shot = snapshotView();
    const push = shot.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }],
      { duration: 200, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }
    );
    await Promise.all([
      tour.setCurrentNode(toId, { effect: 'none', rotation: false, showLoader: false }),
      push.finished,
    ]);
    await shot.animate(
      [
        { transform: 'scale(1.1)', opacity: 1, filter: 'blur(0px)' },
        { transform: 'scale(1.32)', opacity: 0, filter: 'blur(3px)' },
      ],
      { duration: 460, easing: 'cubic-bezier(0, 0, 0.2, 1)', fill: 'forwards' }
    ).finished;
  } catch (e) {
    // navigation aborted -> nothing to undo, the overlay is removed below
  } finally {
    shot?.remove();
    document.body.classList.remove('is-walking');
    walking = false;
    autoRotate.scheduleResume(AUTO_ROTATE_ARRIVE_MS);
  }
}

markers.addEventListener('select-marker', ({ marker }) => {
  if (marker.data?.kind === 'walk') walkTo(marker.data.to);
});

// ---------------------------------------------------------------------------
// 3. Mini-map (top-left) — synced with the viewer
// ---------------------------------------------------------------------------
const minimap = new MiniMap(document.getElementById('minimap'), {
  nodes: NODES,
  pois: POIS,
  site: SITE,
  onNodeClick: (nodeId) => {
    minimap.setExpanded(false);
    walkTo(nodeId);
  },
});

// Viewer yaw is already "world" yaw (0 = north) because every node has a sphereCorrection.
viewer.addEventListener('position-updated', ({ position }) => {
  minimap.setHeading(position.yaw);
});
const syncFov = () => minimap.setFov(viewer.state.hFov);
uiScaling.onChange(() => minimap.refreshScale());
viewer.addEventListener('zoom-updated', syncFov);
viewer.addEventListener('size-updated', syncFov);

// ---------------------------------------------------------------------------
// 4. HUD (floating bubble speed-dial menu, music, instructions, location banner)
// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);

// Background music: 'Piano Background' by Dmytro Khatskevych (public/music/piano-background.mp3)
//  - starts with a gentle fade-in on the 'Start the tour' click (a user gesture, so it is allowed)
//  - loops, fades out while the tab is in the background, fades back in when visible
//  - the menu's music button fades it out / in
const MUSIC_SRC = '/music/piano-background.mp3';
const MUSIC_VOLUME = 0.14; // soft, calm background level
const MUSIC_START_S = 7; // start (and loop back) from second 7 of the track
const ambientMusic = (() => {
  let muted = false;
  let started = false;
  let available = true;
  const audio = new Audio();
  audio.src = MUSIC_SRC;
  audio.loop = false; // looped manually so every loop also restarts at MUSIC_START_S
  audio.preload = 'auto';
  audio.volume = 0;
  audio.addEventListener('error', () => (available = false));
  let positioned = false;
  const toStart = () => {
    try {
      audio.currentTime = MUSIC_START_S;
      positioned = true;
    } catch {}
  };
  audio.addEventListener('loadedmetadata', () => { if (!started) toStart(); });
  audio.addEventListener('ended', () => {
    toStart();
    audio.play().catch(() => {});
  });

  let fadeRaf = 0;
  function fadeTo(target, ms) {
    cancelAnimationFrame(fadeRaf);
    const from = audio.volume;
    const t0 = performance.now();
    return new Promise((resolve) => {
      const step = (now) => {
        const k = Math.min(1, Math.max(0, (now - t0) / ms));
        const e = k * k * (3 - 2 * k); // smoothstep
        audio.volume = Math.min(1, Math.max(0, from + (target - from) * e));
        if (k < 1) fadeRaf = requestAnimationFrame(step);
        else resolve();
      };
      fadeRaf = requestAnimationFrame(step);
    });
  }

  async function play(fadeMs = 4500) {
    if (!available || muted) return;
    try {
      if (!positioned) toStart();
      await audio.play();
      started = true;
      fadeTo(level(), fadeMs);
    } catch {
      // not allowed yet (no user gesture) -> the next click/tap starts it
    }
  }

  async function pauseSoftly(ms = 700) {
    await fadeTo(0, ms);
    if (muted || document.hidden) audio.pause();
  }

  // safety net: start on the first user gesture if nothing started it yet
  const unlock = () => {
    if (!started && !muted) play();
    if (started || muted) {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    }
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);

  document.addEventListener('visibilitychange', () => {
    if (!started || muted) return;
    if (document.hidden) pauseSoftly(400);
    else play(2000);
  });

  const MUSIC_CINEMA_VOLUME = 0.32; // swells during the cinematic tour
  let boosted = false;
  let ducked = false; // silent while a 360° video scene plays with sound
  const level = () => (ducked ? 0 : boosted ? MUSIC_CINEMA_VOLUME : MUSIC_VOLUME);

  return {
    tryStart: () => (started ? Promise.resolve() : play()),
    /** louder while the cinematic tour plays, back to the calm level after */
    boost: (on) => {
      boosted = on;
      if (!started || muted || document.hidden) return;
      fadeTo(level(), on ? 2500 : 1800);
    },
    /** fades out under a 360° video's own sound, and back in after */
    duck: (on) => {
      if (ducked === on) return;
      ducked = on;
      if (!started || muted || document.hidden) return;
      fadeTo(level(), on ? 600 : 2200);
    },
    isMuted: () => muted,
    toggle: () => {
      muted = !muted;
      if (muted) pauseSoftly();
      else play(2000);
      return muted;
    },
  };
})();

const MENU_ICONS = {
  musicOn: `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>`,
  musicOff: `<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M22 9l-6 6M16 9l6 6"/>`,
  spotsOn: `<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>`,
  spotsOff: `<path d="M9.9 4.2A10.4 10.4 0 0 1 12 4c6.5 0 10 8 10 8a17.6 17.6 0 0 1-2.2 3.2M6.6 6.6A17 17 0 0 0 2 12s3.5 8 10 8a10 10 0 0 0 5.4-1.6M2 2l20 20"/>`,
  mapOn: `<polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21 3 6"/><path d="M9 3v15M15 6v15"/>`,
  mapOff: `<polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21 3 6"/><path d="M2 2l20 20"/>`,
  fsEnter: `<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>`,
  fsExit: `<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>`,
  guide: `<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 4.8.8c0 1.7-2.3 2.2-2.3 3.7"/><circle cx="12" cy="17" r="0.6" fill="currentColor"/>`,
  // speech bubble with an AI sparkle (smart guide)
  chatOn: `<path d="M6 4.5h12A2.5 2.5 0 0 1 20.5 7v8a2.5 2.5 0 0 1-2.5 2.5h-6.6L7.2 20.6a.5.5 0 0 1-.8-.4v-2.7H6A2.5 2.5 0 0 1 3.5 15V7A2.5 2.5 0 0 1 6 4.5Z"/><path d="M12 7.4c.3 1.6 1 2.3 2.6 2.6-1.6.3-2.3 1-2.6 2.6-.3-1.6-1-2.3-2.6-2.6 1.6-.3 2.3-1 2.6-2.6Z" fill="currentColor" stroke-width="1"/><circle cx="15.6" cy="13.4" r=".9" fill="currentColor" stroke="none"/>`,
  chatOff: `<path d="M6 4.5h12A2.5 2.5 0 0 1 20.5 7v8a2.5 2.5 0 0 1-2.5 2.5h-6.6L7.2 20.6a.5.5 0 0 1-.8-.4v-2.7H6A2.5 2.5 0 0 1 3.5 15V7A2.5 2.5 0 0 1 6 4.5Z"/><path d="M3 3l18 18"/>`,
  // tower crane: construction progress timeline
  progress: `<path d="M4.5 21h7"/><path d="M7 21V7M9 21V7"/><path d="M7 19.5l2-3-2-3 2-3-2-3" stroke-width="1.4"/><path d="M8 7V3.5"/><path d="M3 7h17.5"/><path d="M8 3.5L3.5 7M8 3.5L20.5 7" stroke-width="1.4"/><path d="M17 7v4.5"/><rect x="15.5" y="11.5" width="3" height="3" rx=".5"/>`,
  cinema: `<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.2v5.6l4.6-2.8z" fill="currentColor"/>`,
  website: `<circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>`,
};

const fabMenu = $('fab-menu');
const fabBtn = $('fab-menu-btn');
const fabList = $('fab-menu-list');
const guideModal = $('guide-modal');
const guideImage = $('guide-image');
if (guideImage) guideImage.src = instructionImage;
let menuOpen = false;
let spotsHidden = false;
let mapHidden = false;
let chatHidden = false;
let closeChat = () => {}; // set once the guide exists (section 6)
let guideOpen = false;

function setGuideOpen(open) {
  if (!guideModal || guideOpen === open) return;
  guideOpen = open;
  guideModal.classList.toggle('is-open', open);
  guideModal.setAttribute('aria-hidden', String(!open));
  if (open) {
    setMenuOpen(false);
    autoRotate.pause(0);
  } else {
    autoRotate.scheduleResume(1500);
  }
}
guideModal?.querySelectorAll('[data-guide-close]').forEach((el) =>
  el.addEventListener('click', () => setGuideOpen(false))
);

const MENU_ITEMS = [
  { id: 'cinema', label: 'Cinematic tour', icon: MENU_ICONS.cinema },
  { id: 'progress', label: 'Construction timeline', icon: MENU_ICONS.progress },
  { id: 'music', label: 'Mute music', icon: MENU_ICONS.musicOn },
  { id: 'spots', label: 'Hide spots', icon: MENU_ICONS.spotsOn },
  { id: 'map', label: 'Hide map', icon: MENU_ICONS.mapOn },
  { id: 'chat', label: 'Hide guide', icon: MENU_ICONS.chatOn },
  { id: 'fullscreen', label: 'Fullscreen', icon: MENU_ICONS.fsEnter },
  { id: 'guide', label: 'Instructions', icon: MENU_ICONS.guide },
  { id: 'website', label: 'Quip Website', img: quipMark, href: 'https://quipinnovate.com/' },
];

if (fabList) {
  fabList.style.setProperty('--total', String(MENU_ITEMS.length));
  // an item with `img` (the QUIP logo) gets the blue brand bubble instead of a line icon
  const itemInner = (item) => `
           ${item.img
             ? `<img class="fab-menu__logo" src="${item.img}" alt="" width="192" height="192" draggable="false" />`
             : `<svg viewBox="0 0 24 24" aria-hidden="true">${item.icon}</svg>`}
           <span class="fab-menu__tip">${escapeHtml(item.label)}</span>`;
  const itemClass = (item) => `fab-menu__item${item.img ? ' fab-menu__item--brand' : ''}`;
  fabList.innerHTML = MENU_ITEMS.map((item, i) =>
    item.href
      ? `<a class="${itemClass(item)}" data-menu-id="${item.id}" href="${item.href}" target="_blank" rel="noopener noreferrer" role="menuitem" aria-label="${escapeHtml(item.label)}" style="--i:${i}">${itemInner(item)}
         </a>`
      : `<button class="${itemClass(item)}" type="button" data-menu-id="${item.id}" role="menuitem" aria-label="${escapeHtml(item.label)}" style="--i:${i}">${itemInner(item)}
         </button>`
  ).join('');
}

function updateMenuItem(id, { icon, label, active }) {
  const el = fabList?.querySelector(`[data-menu-id="${id}"]`);
  if (!el) return;
  if (icon) el.querySelector('svg').innerHTML = icon;
  if (label) {
    el.setAttribute('aria-label', label);
    const tip = el.querySelector('.fab-menu__tip');
    if (tip) tip.textContent = label;
  }
  if (active !== undefined) el.classList.toggle('is-active', active);
}

fabList?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-menu-id]');
  if (!btn) return;
  const id = btn.dataset.menuId;
  if (id === 'music') {
    const isMuted = ambientMusic.toggle();
    updateMenuItem('music', {
      icon: isMuted ? MENU_ICONS.musicOff : MENU_ICONS.musicOn,
      label: isMuted ? 'Unmute music' : 'Mute music',
      active: isMuted,
    });
  } else if (id === 'spots') {
    spotsHidden = !spotsHidden;
    document.body.classList.toggle('spots-hidden', spotsHidden);
    if (spotsHidden) {
      walkCard.classList.remove('visible');
      minimap.setPreviewNode(null);
    }
    updateMenuItem('spots', {
      icon: spotsHidden ? MENU_ICONS.spotsOff : MENU_ICONS.spotsOn,
      label: spotsHidden ? 'Show spots' : 'Hide spots',
      active: spotsHidden,
    });
  } else if (id === 'map') {
    setMapHidden(!mapHidden);
    mapChoice[layoutKey()] = mapHidden; // remember it for this layout
  } else if (id === 'chat') {
    chatHidden = !chatHidden;
    if (chatHidden) guide.setOpen(false);
    document.body.classList.toggle('chat-hidden', chatHidden);
    updateMenuItem('chat', {
      icon: chatHidden ? MENU_ICONS.chatOff : MENU_ICONS.chatOn,
      label: chatHidden ? 'Show guide' : 'Hide guide',
      active: chatHidden,
    });
  } else if (id === 'fullscreen') {
    viewer.toggleFullscreen();
  } else if (id === 'guide') {
    setGuideOpen(true);
  } else if (id === 'progress') {
    setMenuOpen(false);
    progress.toggle();
  } else if (id === 'cinema') {
    startCinema();
  }
});

// Phones: full screen shows only the 360° view (the tour controls stay outside it),
// so an "Exit full screen" button lives inside the view itself. Works for real
// full screen (Android) and PSV's emulated one (iPhone). Hidden on desktop by CSS.
const fsExit = document.createElement('button');
fsExit.type = 'button';
fsExit.className = 'fs-exit';
fsExit.setAttribute('aria-label', 'Exit full screen');
fsExit.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${MENU_ICONS.fsExit}</svg><span>Exit full screen</span>`;
viewer.parent.appendChild(fsExit);
fsExit.addEventListener('click', (e) => {
  e.stopPropagation();
  viewer.exitFullscreen();
});
viewer.addEventListener('fullscreen', () => {
  fsExit.classList.toggle('is-visible', viewer.isFullscreenEnabled());
});

document.addEventListener('fullscreenchange', () => {
  const isFs = !!document.fullscreenElement;
  updateMenuItem('fullscreen', {
    icon: isFs ? MENU_ICONS.fsExit : MENU_ICONS.fsEnter,
    label: isFs ? 'Exit fullscreen' : 'Fullscreen',
    active: isFs,
  });
});

function setMapHidden(hidden) {
  mapHidden = hidden;
  if (mapHidden && minimap.expanded) minimap.setExpanded(false);
  document.body.classList.toggle('map-hidden', mapHidden);
  updateMenuItem('map', {
    icon: mapHidden ? MENU_ICONS.mapOff : MENU_ICONS.mapOn,
    label: mapHidden ? 'Show map' : 'Hide map',
    active: mapHidden,
  });
}

// Phones: start with the floor plan hidden (it covers too much of a small screen);
// the visitor can show it from the menu ("Show map"). Desktop is unchanged.
// Follows the screen size live (e.g. rotating a tablet, resizing a window, the
// browser's device preview): phone layout -> hidden, desktop layout -> shown,
// unless the visitor chose otherwise from the menu for that layout.
// (phones held upright, and phones turned sideways: too short for the map)
const phoneQuery = window.matchMedia('(max-width: 640px), (max-height: 500px)');
const mapChoice = { phone: null, desktop: null }; // visitor's own choice per layout
const layoutKey = () => (phoneQuery.matches ? 'phone' : 'desktop');
const applyDefaultMap = () => {
  const choice = mapChoice[layoutKey()];
  setMapHidden(choice ?? phoneQuery.matches);
};
applyDefaultMap();
phoneQuery.addEventListener('change', applyDefaultMap);

function setMenuOpen(open) {
  if (!fabMenu || menuOpen === open) return;
  menuOpen = open;
  fabMenu.classList.toggle('is-open', open);
  fabBtn?.setAttribute('aria-expanded', String(open));
  fabBtn?.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  fabList?.setAttribute('aria-hidden', String(!open));
  if (open) closeChat(); // the chat panel would cover the menu column
  if (open) autoRotate.pause(0);
  else autoRotate.scheduleResume(1500);
}

fabBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  setMenuOpen(!menuOpen);
});
document.addEventListener('pointerdown', (e) => {
  if (menuOpen && fabMenu && !fabMenu.contains(e.target)) setMenuOpen(false);
});

let bannerTimer;
let introActive = PLANET_INTRO;

function showLocationBanner() {
  const banner = $('hud-location');
  banner.classList.add('visible');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => banner.classList.remove('visible'), 4500);
}

tour.addEventListener('node-changed', ({ node }) => {
  const data = NODES.find((n) => n.id === node.id);
  const index = NODES.indexOf(data);
  minimap.setCurrentNode(node.id);
  minimap.setHeading(viewer.getPosition().yaw);
  syncFov();

  $('dock-count').textContent = `${String(index + 1).padStart(2, '0')} / ${NODES.length}`;
  $('dock-name').textContent = data.name;

  $('hud-step').textContent = `Location ${index + 1} of ${NODES.length} · ${minimap.visitedCount}/${NODES.length} explored`;
  $('hud-name').textContent = data.name;
  $('hud-desc').textContent = data.description;
  if (!introActive) {
    showLocationBanner();
    if (!walking) autoRotate.scheduleResume(AUTO_ROTATE_ARRIVE_MS);
  }
});

// ---------------------------------------------------------------------------
// Smart ambient auto-rotate (all scenes)
//  - Unlocks after splash + Little Planet intro + AOS HUD reveal finish
//  - Smoothly ramps velocity from 0 -> calm architectural glide
//  - Instantly pauses on manual drag/wheel/keys/walk/gallery/panel and
//    resumes gently after user inactivity or arriving at a new scene
// ---------------------------------------------------------------------------
const AUTO_ROTATE_SPEED = 0.045; // rad/s (~2.6°/s)
const AUTO_ROTATE_IDLE_MS = 4000;
const AUTO_ROTATE_ARRIVE_MS = 1600;

let galleryOpen = false;
let cinemaOn = false;
let progressComparing = () => false; // set once the timeline exists (section 6)
let videoPlaying = () => false; // set once the 360° video scene exists (section 6)
const autoRotate = (() => {
  let enabled = false;
  let active = false;
  let speed = 0;
  let resumeTimer = null;
  let lastTime = 0;
  let rafId = null;

  const canRun = () =>
    enabled &&
    !REDUCED_MOTION &&
    !introActive &&
    !cinemaOn &&
    !progressComparing() &&
    !videoPlaying() &&
    !walking &&
    !galleryOpen &&
    !menuOpen &&
    !guideOpen &&
    !minimap.expanded &&
    !document.hidden &&
    !viewer.panel?.isVisible?.() &&
    viewer.state.ready;

  function step(now) {
    rafId = null;
    if (!lastTime) lastTime = now;
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    if (!active || !canRun()) {
      speed = 0;
      lastTime = 0;
      return;
    }

    // Smooth ease-in ramp so starting/resuming never jerks
    speed += (AUTO_ROTATE_SPEED - speed) * (1 - Math.exp(-2.2 * dt));

    const pos = viewer.getPosition();
    viewer.rotate({ yaw: pos.yaw + speed * dt, pitch: pos.pitch });

    rafId = requestAnimationFrame(step);
  }

  function start() {
    if (!canRun()) return;
    active = true;
    lastTime = 0;
    if (!rafId) rafId = requestAnimationFrame(step);
  }

  function pause(resumeAfterMs = AUTO_ROTATE_IDLE_MS) {
    active = false;
    speed = 0;
    lastTime = 0;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    clearTimeout(resumeTimer);
    if (enabled && resumeAfterMs > 0) {
      resumeTimer = setTimeout(() => {
        if (canRun()) start();
      }, resumeAfterMs);
    }
  }

  function scheduleResume(delayMs = AUTO_ROTATE_IDLE_MS) {
    clearTimeout(resumeTimer);
    if (!enabled) return;
    resumeTimer = setTimeout(() => {
      if (canRun()) start();
    }, delayMs);
  }

  function unlock(delayMs = 850) {
    if (REDUCED_MOTION) return;
    enabled = true;
    scheduleResume(delayMs);
  }

  return { start, pause, scheduleResume, unlock };
})();

let pointerInViewer = false;
viewer.container.addEventListener(
  'pointerdown',
  (e) => {
    if (e.target.closest('.psv-gallery, .psv-panel')) return;
    pointerInViewer = true;
    autoRotate.pause(0);
  },
  { capture: true }
);
const onViewerPointerEnd = () => {
  if (!pointerInViewer) return;
  pointerInViewer = false;
  autoRotate.scheduleResume(AUTO_ROTATE_IDLE_MS);
};
window.addEventListener('pointerup', onViewerPointerEnd);
window.addEventListener('pointercancel', onViewerPointerEnd);

viewer.container.addEventListener(
  'wheel',
  (e) => {
    if (e.target.closest('.psv-gallery, .psv-panel')) return;
    autoRotate.pause(AUTO_ROTATE_IDLE_MS);
  },
  { capture: true, passive: true }
);

viewer.addEventListener('hide-panel', () => autoRotate.scheduleResume(1500));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) autoRotate.pause(0);
  else autoRotate.scheduleResume(1500);
});

// ---------------------------------------------------------------------------
// After the Quip splash: smooth Little Planet -> 360° eye-level zoom-in
// ---------------------------------------------------------------------------
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function revealHudWithAos() {
  introActive = false;
  document.body.classList.remove('is-intro');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      AOS.init({
        duration: 750,
        easing: 'ease-out-cubic',
        once: true,
        offset: -9999,
        disable: REDUCED_MOTION,
      });
      showLocationBanner();
      autoRotate.unlock(850);
      ambientMusic.tryStart();
    });
  });
}

function runPlanetIntro() {
  if (!introActive) return;

  const HOLD_MS = 320;
  const DURATION_MS = 2500;

  setTimeout(() => {
    const startTime = performance.now();

    function frame(now) {
      const u = Math.min(1, (now - startTime) / DURATION_MS);
      const e = easeInOutCubic(u);
      // Dive into the planet slightly before tilting up to the horizon
      const pitchU = Math.max(0, Math.min(1, (u - 0.12) / 0.88));
      const ePitch = easeInOutCubic(pitchU);

      viewer.setOption('fisheye', PLANET_FISHEYE * (1 - e));
      viewer.rotate({
        yaw: PLANET_START_YAW * (1 - e),
        pitch: PLANET_START_PITCH * (1 - ePitch),
      });
      viewer.zoom(PLANET_END_ZOOM_LVL * e);

      if (u < 1) {
        requestAnimationFrame(frame);
        return;
      }

      // Seamlessly hand off to normal 360° limits (same 72° vFov -> zero jump)
      viewer.setOption('fisheye', 0);
      viewer.setOption('maxFov', NORMAL_MAX_FOV);
      viewer.zoom(NORMAL_ZOOM_LVL);
      viewer.rotate({ yaw: 0, pitch: 0 });
      viewer.setOption('mousemove', true);
      viewer.setOption('mousewheel', true);

      setTimeout(revealHudWithAos, 500);
    }

    requestAnimationFrame(frame);
  }, HOLD_MS);
}

// Splash -> intro video -> Little Planet -> tour
const introVideo = createIntroVideo({ enabled: PLANET_INTRO, onSplashDone });
// Piano music starts right after the splash. If the browser blocks sound before the
// first interaction (autoplay policy), it starts on the first click/tap/key instead
// (including the 'Start the tour' button).
onSplashDone(() => ambientMusic.tryStart());
document.getElementById('intro-video-start')?.addEventListener('click', () => ambientMusic.tryStart());
const viewerIsReady = new Promise((resolve) => {
  if (viewer.state.ready) resolve();
  else viewer.addEventListener('ready', resolve, { once: true });
});

onSplashDone(async () => {
  if (!PLANET_INTRO) {
    revealHudWithAos();
    return;
  }
  // Hold the video's last frame until both the clip has ended and the first photo is ready
  await Promise.all([introVideo.ended, viewerIsReady]);
  // Dissolve the video and start the planet motion together (seamless handoff)
  introVideo.fadeOut();
  runPlanetIntro();
});

// ---------------------------------------------------------------------------
// 5. Control dock (bottom centre)
// ---------------------------------------------------------------------------
const gallery = viewer.getPlugin(GalleryPlugin);
const stepNode = (delta) => {
  const i = NODES.findIndex((n) => n.id === tour.getCurrentNode()?.id);
  walkTo(NODES[(i + delta + NODES.length) % NODES.length].id);
};
const DOCK_ACTIONS = {
  prev: () => stepNode(-1),
  next: () => stepNode(1),
  'zoom-in': () => {
    autoRotate.pause(AUTO_ROTATE_IDLE_MS);
    viewer.animate({ zoom: Math.min(100, viewer.getZoomLevel() + 15), speed: 300 });
  },
  'zoom-out': () => {
    autoRotate.pause(AUTO_ROTATE_IDLE_MS);
    viewer.animate({ zoom: Math.max(0, viewer.getZoomLevel() - 15), speed: 300 });
  },
  gallery: () => gallery.toggle(),
  fullscreen: () => viewer.toggleFullscreen(),
};
document.querySelectorAll('#dock [data-act]').forEach((btn) =>
  btn.addEventListener('click', () => DOCK_ACTIONS[btn.dataset.act]?.())
);
gallery.addEventListener('show-gallery', () => {
  document.body.classList.add('gallery-open');
  galleryOpen = true;
  autoRotate.pause(0);
  $('dock').classList.add('gallery-open');
});
gallery.addEventListener('hide-gallery', () => {
  document.body.classList.remove('gallery-open');
  galleryOpen = false;
  $('dock').classList.remove('gallery-open');
  autoRotate.scheduleResume(1500);
});

// Fix touchpad/trackpad & mouse-wheel scrolling in the gallery:
// PSV's default wheel handler ignores deltaX and jumps by a whole tile per tick.
const galleryTrack = gallery.gallery?.items || viewer.container.querySelector('.psv-gallery-container');
if (galleryTrack) {
  galleryTrack.addEventListener(
    'wheel',
    (e) => {
      if (galleryTrack.scrollWidth <= galleryTrack.clientWidth) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      galleryTrack.scrollLeft += delta;
    },
    { passive: false, capture: true }
  );
  galleryTrack.addEventListener(
    'scroll',
    () => {
      if (gallery.gallery?.state) {
        gallery.gallery.state.scrollLeft = galleryTrack.scrollLeft;
        gallery.gallery.state.scrollTop = galleryTrack.scrollTop;
      }
    },
    { passive: true }
  );
}

// ---------------------------------------------------------------------------
// 6. AI guide (bottom-right): chats via /api/guide and can walk the visitor
//    to any viewpoint, then turn to face a feature there
// ---------------------------------------------------------------------------
const poiById = new Map(POIS.map((p) => [p.id, p]));
async function guideNavigate(action) {
  if (action.timeline) {
    progress.open();
    return;
  }
  if (action.cinema) {
    setTimeout(startCinema, 900); // let the visitor read the reply first
    return;
  }
  const { node: nodeId, feature: featureId } = action;
  if (!nodeById.has(nodeId)) return;
  autoRotate.pause(0);
  if (tour.getCurrentNode()?.id !== nodeId) await walkTo(nodeId);
  if (featureId && poiById.has(featureId) && tour.getCurrentNode()?.id === nodeId) {
    autoRotate.pause(0);
    try {
      await markers.gotoMarker(featureId, '5rpm');
    } catch {
      // marker hidden or animation interrupted by the visitor
    }
  }
  autoRotate.pause(12000); // let them look at what the guide is talking about
}

const guide = createGuide({
  getCurrentNodeId: () => tour.getCurrentNode()?.id,
  nodeName: (id) => nodeById.get(id)?.name ?? id,
  featureName: (id) => poiById.get(id)?.name ?? id,
  navigate: guideNavigate,
});
closeChat = () => guide.setOpen(false);

// Construction progress timeline (menu: "Construction timeline", or ask the guide)
const progress = createProgress({
  viewer,
  tour,
  nodes: NODES,
  walkTo,
  onChange: () => {
    autoRotate.pause(0);
    updateMenuItem('progress', {
      label: progress?.isOpen() ? 'Close timeline' : 'Construction timeline',
      active: !!progress?.isOpen(),
    });
  },
});
progressComparing = () => progress.isComparing();

// 360° video scene (the "Debating Chamber" viewpoint): plays the video on the sphere,
// quiets the piano while it speaks, and holds the auto-rotate so the guide stays in view
const videoScene = createVideoScene({
  viewer,
  tour,
  nodes: NODES,
  onSound: (on) => ambientMusic.duck(on),
  onChange: () => {
    if (videoScene?.isPlaying()) autoRotate.pause(0);
    else autoRotate.scheduleResume(AUTO_ROTATE_IDLE_MS);
  },
});
videoPlaying = () => videoScene.isPlaying();

// Cinematic tour: the building as a short film (started by "Surprise me" or the menu)
const cinema = createCinema({
  viewer,
  tour,
  nodes: NODES,
  pois: POIS,
  walkTo,
  buildingName: TOUR.title,
  onStart: () => {
    progress.close();
    videoScene.pause();
    cinemaOn = true;
    autoRotate.pause(0);
    guide.setOpen(false);
    setMenuOpen(false);
    setGuideOpen(false);
    minimap.setExpanded(false);
    gallery.hide();
    walkCard.classList.remove('visible');
    ambientMusic.tryStart().then(() => ambientMusic.boost(true));
  },
  onEnd: () => {
    cinemaOn = false;
    ambientMusic.boost(false);
    showLocationBanner();
    autoRotate.scheduleResume(2500);
  },
});
function startCinema() {
  if (introActive || cinema.isActive()) return;
  cinema.start();
}

// ---------------------------------------------------------------------------
// 7. Keyboard shortcuts
// ---------------------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  if (cinemaOn || e.target.closest('input, textarea')) return;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '-', '='].includes(e.key)) {
    autoRotate.pause(AUTO_ROTATE_IDLE_MS);
  }
  if (e.key === 'm' || e.key === 'M') {
    if (mapHidden) return;
    minimap.toggleExpanded();
    if (!minimap.expanded) autoRotate.scheduleResume(1500);
  }
  if (e.key === 'v' || e.key === 'V') minimap.toggleMode();
  if (e.key === 'Escape') {
    progress.close();
    setGuideOpen(false);
    setMenuOpen(false);
    minimap.setExpanded(false);
    autoRotate.scheduleResume(1500);
  }
});

// handy for debugging in the browser console
window.tourApp = { viewer, tour, minimap, walkTo, guide, cinema, progress, videoScene };
