import { Viewer } from '@photo-sphere-viewer/core';
import { VirtualTourPlugin } from '@photo-sphere-viewer/virtual-tour-plugin';
import { MarkersPlugin } from '@photo-sphere-viewer/markers-plugin';
import { GalleryPlugin } from '@photo-sphere-viewer/gallery-plugin';

import '@photo-sphere-viewer/core/index.css';
import '@photo-sphere-viewer/virtual-tour-plugin/index.css';
import '@photo-sphere-viewer/markers-plugin/index.css';
import '@photo-sphere-viewer/gallery-plugin/index.css';
import './style.css';

import { TOUR, NODES, POIS } from './tour-data.js';
import { SITE } from './site.js';
import { MiniMap } from './minimap.js';

// ---------------------------------------------------------------------------
// 1. Convert our simple tour data into Photo Sphere Viewer "nodes"
// ---------------------------------------------------------------------------
const poiMarkers = POIS.map((poi) => ({
  id: poi.id,
  gps: poi.gps,
  html: `<div class="hotspot"><span>i</span></div>`,
  size: { width: 40, height: 40 },
  anchor: 'center center',
  tooltip: { content: poi.name, position: 'top center' },
  content: poi.description, // opens the side panel on click
}));

const tourNodes = NODES.map((n, i) => ({
  id: n.id,
  panorama: n.panorama,
  thumbnail: n.thumbnail,
  panoData: n.panoData,
  name: n.name,
  caption: `<b>${i + 1}/${NODES.length}</b> · ${n.name}`,
  gps: n.gps,
  sphereCorrection: n.sphereCorrection,
  links: n.links.map((nodeId) => ({ nodeId })),
  markers: poiMarkers,
}));

// ---------------------------------------------------------------------------
// 2. Create the 360 viewer + plugins
// ---------------------------------------------------------------------------
const viewer = new Viewer({
  container: 'viewer',
  defaultYaw: '0deg',
  defaultZoomLvl: 30,
  touchmoveTwoFingers: false,
  mousewheelCtrlKey: false,
  navbar: ['zoom', 'move', 'gallery', 'caption', 'fullscreen'],
  plugins: [
    MarkersPlugin,
    GalleryPlugin.withConfig({
      thumbnailSize: { width: 120, height: 80 },
      hideOnClick: true,
    }),
    VirtualTourPlugin.withConfig({
      positionMode: 'gps',
      renderMode: '3d',
      nodes: tourNodes,
      startNodeId: TOUR.startNodeId,
      preload: true,
      transitionOptions: { showLoader: true, speed: '20rpm', effect: 'fade', rotation: true },
    }),
  ],
});

const tour = viewer.getPlugin(VirtualTourPlugin);

// ---------------------------------------------------------------------------
// 3. Mini-map (top-left) — synced with the viewer
// ---------------------------------------------------------------------------
const minimap = new MiniMap(document.getElementById('minimap'), {
  nodes: NODES,
  pois: POIS,
  site: SITE,
  onNodeClick: (nodeId) => {
    if (tour.getCurrentNode()?.id !== nodeId) tour.setCurrentNode(nodeId);
  },
});

// Viewer yaw is already "world" yaw (0 = north) because every node has a sphereCorrection.
viewer.addEventListener('position-updated', ({ position }) => {
  minimap.setHeading(position.yaw);
});
const syncFov = () => minimap.setFov(viewer.state.hFov);
viewer.addEventListener('zoom-updated', syncFov);
viewer.addEventListener('size-updated', syncFov);

// ---------------------------------------------------------------------------
// 4. HUD (location banner, title, intro)
// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
$('tour-title').textContent = TOUR.title;
$('tour-subtitle').textContent = TOUR.subtitle;
$('intro-title').textContent = TOUR.title;

let bannerTimer;
tour.addEventListener('node-changed', ({ node }) => {
  const data = NODES.find((n) => n.id === node.id);
  const index = NODES.indexOf(data);
  minimap.setCurrentNode(node.id);
  minimap.setHeading(viewer.getPosition().yaw);
  syncFov();

  $('hud-step').textContent = `Location ${index + 1} of ${NODES.length} · ${minimap.visitedCount}/${NODES.length} explored`;
  $('hud-name').textContent = data.name;
  $('hud-desc').textContent = data.description;
  const banner = $('hud-location');
  banner.classList.add('visible');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => banner.classList.remove('visible'), 4500);
});

viewer.addEventListener('ready', () => {
  const btn = $('intro-start');
  btn.disabled = false;
  btn.textContent = 'Start the tour';
}, { once: true });

$('intro-start').addEventListener('click', () => {
  $('intro').classList.add('hidden');
  // small "look around" animation to show it's 360
  viewer.animate({ yaw: viewer.getPosition().yaw + 0.6, pitch: 0, speed: '3rpm' });
});

// ---------------------------------------------------------------------------
// 5. Keyboard shortcuts
// ---------------------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea')) return;
  if (e.key === 'm' || e.key === 'M') minimap.toggleExpanded();
  if (e.key === 'v' || e.key === 'V') minimap.toggleMode();
  if (e.key === 'Escape') minimap.setExpanded(false);
});

// handy for debugging in the browser console
window.tourApp = { viewer, tour, minimap };
