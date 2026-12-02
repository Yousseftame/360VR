import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { headingLabel } from './geo.js';
import { buildFloors } from './building.js';

/**
 * 3D Architectural Mini-Map
 * ---------------------------------------------------------------------------
 * Renders the REAL 3D model the 360° panoramas were rendered from (GLB), with
 * the roof cut away so every wall, glass pane, pool and chair sits exactly
 * where it appears in the panoramas.
 *  - blue (unvisited) / orange (visited) camera-spot pins, black "i" exhibit badges
 *  - translucent view cone synced to the 360° camera direction and zoom
 *  - 2D overhead <-> 3D dollhouse tilt, drag to orbit, scroll to zoom, click to walk
 *
 * Coordinates: site meters (x = east, y = north, z = up) -> three.js (x, z, -y).
 */

// Brand: navy #232F72 + white
const BRAND = 0x232f72;
// Room-name labels (expanded map): same placement/size as the original label sprites
const PIN_RADIUS = 1.6; // marker sprite radius in units (scale 3.2 / 2)
const LABEL_HEIGHT = 0.8; // label height in units (before the marker scale)
const LABEL_GAP = 4; // px between the top of a marker and its label
const LABEL_MIN_PX = 18; // minimum on-screen label height (≈10px text) so names stay readable
const COLORS = {
  unvisited: 0xffffff, // white dot, navy ring
  visited: 0x7d86b8, // soft navy tint
  current: BRAND, // solid navy, white ring
  cone: BRAND,
};

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (dt, lambda) => 1 - Math.exp(-lambda * dt);
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const angleDiff = (a, b) => ((((b - a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
const lerpAngle = (a, b, t) => a + angleDiff(a, b) * t;

export class MiniMap {
  constructor(root, { nodes, pois = [], site, onNodeClick = () => {} }) {
    this.root = root;
    this.nodesData = nodes;
    this.poisData = pois;
    this.site = site;
    this.onNodeClick = onNodeClick;

    this.floorY = site.model?.floorZ ?? 0; // walking level in the model
    this.mode = '2d';
    this.tilt = 0;
    this.expanded = false;
    this.collapsed = false;
    this.zoom = 1;
    this.targetZoom = 1;
    this.userOrbit = 0;
    this.targetOrbit = 0;

    this.heading = 0;
    this.smoothHeading = 0;
    this.fov = THREE.MathUtils.degToRad(65);
    this.smoothFov = this.fov;

    this.visited = new Set();
    this.currentId = null;
    this.previewId = null;
    this.hovered = null;
    this.dragging = null;
    this.needsRender = true;

    // Multi-floor buildings: show one floor at a time (auto-follows the visitor)
    this.floors = site.model?.floors || [{ id: 0, name: 'Floor', short: '1', z: this.floorY }];
    this.activeFloor = this.floors[0].id;
    this.showCompass = site.showCompass !== false;

    const toWorld = (x, y, z = this.floorY) => new THREE.Vector3(x, z, -y);
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    // pins sit on the floor they belong to (mapZ = height on the compact map model)
    const pinZ = (n) => {
      const fl = this.floors.find((f) => f.id === n.floor) || this.floors[0];
      return n.mapZ !== undefined ? fl.z + n.mapZ : n.z ?? fl.z ?? this.floorY;
    };
    this.positions = new Map(nodes.map((n) => [n.id, toWorld(n.x, n.y, pinZ(n))]));
    this.poiPositions = new Map(
      pois.map((p) => [p.id, toWorld(p.x, p.y, (this.floors.find((f) => f.id === nodeById.get(p.node)?.floor) || this.floors[0]).z)])
    );
    this.nodeFloor = new Map(nodes.map((n) => [n.id, n.floor ?? this.floors[0].id]));
    this.poiFloor = new Map(pois.map((p) => [p.id, this.nodeFloor.get(p.node)]));

    // Frame the camera on the site (refined once the model has loaded)
    const b = site.model?.bounds || { minX: -10, maxX: 10, minY: -10, maxY: 10 };
    this._setFrame(b);

    this.playerPos = this.center.clone();
    this.moveFrom = this.center.clone();
    this.moveTo = this.center.clone();
    this.moveT = 1;

    this._buildDom();
    this._buildScene();
    this._bindEvents();
    this._syncButtons();

    this.clock = new THREE.Clock();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  // ===========================================================================
  // Public API
  // ===========================================================================
  get visitedCount() {
    return this.visited.size;
  }

  setCurrentNode(id) {
    const pos = this.positions.get(id);
    if (!pos) return;
    const prev = this.currentId;
    this.currentId = id;
    this.visited.add(id);

    if (!prev) {
      this.playerPos.copy(pos);
      this.moveT = 1;
    } else {
      this.moveFrom.copy(this.playerPos);
      this.moveTo.copy(pos);
      this.moveT = 0;
    }

    this.setFloor(this.nodeFloor.get(id));
    this._refreshNodeStyles();
    const data = this.nodesData.find((n) => n.id === id);
    this.el.place.textContent = data?.name || '';
    this.el.progress.textContent = `${this.visited.size}`;
    this.el.progressBar.style.width = `${(this.visited.size / this.nodesData.length) * 100}%`;
    this.needsRender = true;
  }

  setPreviewNode(id) {
    if (this.previewId === id) return;
    this.previewId = id || null;
    const tag = this.el?.previewTag;
    if (!this.previewId) {
      if (this.previewMarker) this.previewMarker.visible = false;
      if (tag) tag.classList.remove('visible', 'below', 'other-floor');
      this.needsRender = true;
      return;
    }
    const data = this.nodesData.find((n) => n.id === this.previewId);
    if (!data) return;
    if (tag) {
      const targetFloor = this.nodeFloor.get(this.previewId);
      const fl = this.floors.find((f) => f.id === targetFloor);
      const sameFloor = targetFloor === this.activeFloor;
      tag.textContent = sameFloor ? data.name : `${fl?.name || 'Other floor'} · ${data.name}`;
      tag.classList.toggle('other-floor', !sameFloor);
      tag.classList.add('visible');
    }
    this.needsRender = true;
  }

  setFloor(id) {
    if (id === undefined) return;
    const prev = this.activeFloor;
    const changed = this._floorReady && prev !== id && this.floorGroups?.has(prev) && this.floorGroups?.has(id);
    this.activeFloor = id;
    if (changed) {
      // Animated floor change: old floor sinks/rises away and fades, new floor settles in
      const fromZ = this.floors.find((f) => f.id === prev)?.z ?? 0;
      const toZ = this.floors.find((f) => f.id === id)?.z ?? 0;
      this._finishFloorAnim();
      this.floorAnim = { from: prev, to: id, t: 0, dir: Math.sign(toZ - fromZ) || 1 };
      this.floorGroups.get(id).visible = true;
      this._showPins(null); // pins re-appear once the new floor has landed
    } else if (!this.floorAnim) {
      this.floorGroups?.forEach((g, fid) => (g.visible = fid === id));
      this._showPins(id);
    }
    this._floorReady = true;
    const fl = this.floors.find((f) => f.id === id);
    if (fl) this.focusY = fl.z;
    if (this.el?.floorName) this.el.floorName.textContent = this.floors.length > 1 ? fl?.name || 'Floor plan' : 'Floor plan';
    // fit the map to this floor's footprint
    const slabs = this.site.layout?.[id]?.slabs;
    if (slabs?.length) {
      const xs = slabs.flatMap((s) => [s[0], s[2]]);
      const ys = slabs.flatMap((s) => [s[1], s[3]]);
      this._setFrame({ minX: Math.min(...xs) - 1, maxX: Math.max(...xs) + 1, minY: Math.min(...ys) - 1, maxY: Math.max(...ys) + 1 });
    }
    this.el?.floorBtns?.forEach((b) => b.classList.toggle('active', +b.dataset.floor === id));
    this.needsRender = true;
  }

  _showPins(id) {
    this.nodeObjects?.forEach((g, nid) => (g.visible = id !== null && this.nodeFloor.get(nid) === id));
    this.poiObjects?.forEach((g, pid) => (g.visible = id !== null && this.poiFloor.get(pid) === id));
    if (this.player) this.player.visible = id !== null && (!this.currentId || this.nodeFloor.get(this.currentId) === id);
  }

  /** Fade/offset every material of a floor group (alpha 0..1) */
  _setFloorLook(id, alpha, offsetY) {
    const g = this.floorGroups?.get(id);
    if (!g) return;
    g.position.y = offsetY;
    g.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      const base = m.userData.baseOpacity ?? 1;
      const baseTransparent = !!m.userData.baseTransparent;
      if (alpha < 0.999) {
        m.transparent = true;
        m.depthWrite = alpha > 0.5 && !baseTransparent;
      } else {
        m.transparent = baseTransparent;
        m.depthWrite = !baseTransparent;
      }
      m.opacity = base * alpha;
    });
  }

  _finishFloorAnim() {
    if (!this.floorAnim) return;
    const { from, to } = this.floorAnim;
    this._setFloorLook(from, 1, 0);
    this._setFloorLook(to, 1, 0);
    this.floorGroups.forEach((g, fid) => (g.visible = fid === this.activeFloor));
    this.floorAnim = null;
    this._showPins(this.activeFloor);
  }

  setHeading(yaw) {
    this.heading = yaw;
    if (!this.showCompass) {
      this.needsRender = true;
      return;
    }
    const label = headingLabel(yaw);
    if (label !== this._lastLabel) {
      this.el.heading.textContent = label;
      this._lastLabel = label;
    }
    this.needsRender = true;
  }

  setFov(hFovDeg) {
    this.fov = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(hFovDeg, 22, 125));
    this.needsRender = true;
  }

  toggleMode() {
    this.setMode(this.mode === '3d' ? '2d' : '3d');
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === '2d') this.targetOrbit = 0;
    this._syncButtons();
    this.needsRender = true;
  }

  toggleExpanded() {
    this.setExpanded(!this.expanded);
  }

  /**
   * Open/close the large map with a FLIP animation: the card switches to its
   * final size immediately (so the 3D canvas is resized exactly once), then is
   * animated from its previous on-screen rectangle using GPU transforms only.
   * No layout or canvas work happens during the animation -> no flicker.
   */
  setExpanded(v) {
    if (v === this.expanded) return;
    const card = this.root;

    // First: where the card is on screen right now (also mid-animation)
    const first = card.getBoundingClientRect();
    this._flip?.cancel();

    // Last: apply the final state instantly and resize the map once
    this.expanded = v;
    if (v) this.collapsed = false;
    card.classList.toggle('expanded', v);
    card.classList.toggle('collapsed', this.collapsed);
    this.targetZoom = 1;
    this.targetOrbit = 0;
    this.nameSprites.forEach((s) => (s.visible = v));
    this._syncButtons();
    this._resize();
    this._renderNow(); // draw the final-size frame before the animation starts
    this._backdrop().classList.toggle('is-visible', v);

    const last = card.getBoundingClientRect();
    if (!last.width || !last.height || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    // Invert + Play: start from the old rectangle, glide to the new one
    // (the card may be zoomed by the UI scale: its own px are zoomed too)
    const z = this._zoom();
    const dx = (first.left - last.left) / z;
    const dy = (first.top - last.top) / z;
    const sx = first.width / last.width;
    const sy = first.height / last.height;
    card.classList.add('is-animating');
    this._flip = card.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
        { transform: 'translate(0, 0) scale(1, 1)' },
      ],
      { duration: v ? 460 : 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
    const done = () => card.classList.remove('is-animating');
    this._flip.finished.then(done, done);
  }

  /** Lazily created dimmed backdrop behind the expanded map (click to close) */
  _backdrop() {
    if (!this._backdropEl) {
      this._backdropEl = document.createElement('div');
      this._backdropEl.className = 'mm-backdrop';
      this._backdropEl.addEventListener('click', () => this.setExpanded(false));
      this.root.parentNode.insertBefore(this._backdropEl, this.root);
    }
    return this._backdropEl;
  }

  /** Render one frame immediately (used right after a resize) */
  _renderNow() {
    this.needsRender = true;
    if (this.renderer && this.camera) this.renderer.render(this.scene, this.camera);
  }

  // ===========================================================================
  // DOM
  // ===========================================================================
  _buildDom() {
    const ICON_EXPAND = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/></svg>`;
    const ICON_COLLAPSE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"/></svg>`;
    const floorSeg =
      this.floors.length > 1
        ? `<div class="mm-group">
             <span class="mm-group__label">Floor</span>
             <div class="mm-seg">${this.floors
               .map((f) => `<button class="mm-seg__btn mm-floor" data-floor="${f.id}" title="${f.name}">${f.label || f.short}</button>`)
               .join('')}</div>
           </div>`
        : '';

    this.root.innerHTML = `
      <section class="mm-card">
        <header class="mm-head">
          <div class="mm-head__text">
            <span class="mm-eyebrow"><span class="mm-floorname">Floor plan</span><span class="mm-heading"></span></span>
            <span class="mm-place">—</span>
          </div>
          <div class="mm-head__actions">
            <button class="mm-icon-btn mm-expand" title="Expand map (M)" aria-label="Expand map">${ICON_EXPAND}</button>
            <button class="mm-icon-btn mm-collapse" title="Hide map" aria-label="Hide map">${ICON_COLLAPSE}</button>
          </div>
        </header>

        <div class="mm-stage">
          <canvas class="mm-canvas"></canvas>
          <div class="mm-labels" aria-hidden="true"></div>
          <div class="mm-loading">Loading 3D map…</div>
          <div class="mm-north" title="North"><span>N</span></div>
          <div class="mm-preview-tag" aria-hidden="true"></div>
        </div>

        <footer class="mm-foot">
          ${floorSeg}
          <div class="mm-group">
            <span class="mm-group__label">View</span>
            <div class="mm-seg">
              <button class="mm-seg__btn" data-mode="2d" title="Top view of the floor plan (V)">Top</button>
              <button class="mm-seg__btn" data-mode="3d" title="Angled view of the floor plan (V)">Angled</button>
            </div>
          </div>
          <div class="mm-progress" title="Viewpoints explored">
            <span class="mm-progress__num"><b class="mm-progress__count">0</b>/${this.nodesData.length}</span>
            <span class="mm-progress__track"><span class="mm-progress__bar"></span></span>
          </div>
        </footer>

        <div class="mm-legend">
          <span class="mm-legend__item"><i class="mm-key mm-key--here"></i>You are here</span>
          <span class="mm-legend__item"><i class="mm-key mm-key--visited"></i>Visited</span>
          <span class="mm-legend__item"><i class="mm-key mm-key--point"></i>Viewpoint</span>
          <span class="mm-legend__item"><i class="mm-key mm-key--info">i</i>Point of interest</span>
          <span class="mm-legend__hint">Select a viewpoint to walk there · Drag to rotate · Scroll to zoom · Esc to close</span>
        </div>
      </section>

      <div class="mm-tooltip"></div>
    `;

    const q = (s) => this.root.querySelector(s);
    this.el = {
      stage: q('.mm-stage'),
      canvas: q('.mm-canvas'),
      loading: q('.mm-loading'),
      labels: q('.mm-labels'),
      north: q('.mm-north'),
      place: q('.mm-place'),
      floorName: q('.mm-floorname'),
      heading: q('.mm-heading'),
      progress: q('.mm-progress__count'),
      progressBar: q('.mm-progress__bar'),
      tooltip: q('.mm-tooltip'),
      previewTag: q('.mm-preview-tag'),
      btn2d: q('[data-mode="2d"]'),
      btn3d: q('[data-mode="3d"]'),
      expand: q('.mm-expand'),
      collapse: q('.mm-collapse'),
      floorBtns: [...this.root.querySelectorAll('.mm-floor')],
    };
    if (!this.showCompass) {
      this.el.north.remove();
      this.el.heading.remove();
      this.el.north = null;
    }
  }

  // ===========================================================================
  // Scene
  // ===========================================================================
  _buildScene() {
    const renderer = new THREE.WebGLRenderer({
      canvas: this.el.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;

    // Same sun direction as the panorama renders (site.model.sun) so shadows match
    scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x9c8f7a, 1.25));
    const sunCfg = this.site.model?.sun || { azimuth: 215, elevation: 45 };
    const az = THREE.MathUtils.degToRad(sunCfg.azimuth);
    const el = THREE.MathUtils.degToRad(sunCfg.elevation);
    const sun = new THREE.DirectionalLight(0xfff4e2, 2.4);
    const dist = 80;
    sun.position.set(
      this.center.x + Math.sin(az) * Math.cos(el) * dist,
      Math.sin(el) * dist,
      this.center.z - Math.cos(az) * Math.cos(el) * dist
    );
    sun.target.position.copy(this.center);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const d = Math.max(36, Math.max(this.size.x, this.size.z) * 0.62);
    Object.assign(sun.shadow.camera, { left: -d, right: d, top: d, bottom: -d, near: 10, far: 260 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    scene.add(sun, sun.target);

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.5, 800);

    this.pickables = [];
    this.focusY = this.floors[0].z;
    if (this.site.layout) {
      // Model built from the site's floor layout (real-photo tours)
      this.floorGroups = buildFloors(this.site);
      this.floorGroups.forEach((g) => this.scene.add(g));
      this.el.loading.remove();
    } else {
      this._buildGround();
      this._loadModel();
    }
    this._buildPlayer();
    this._buildNodes();
    this._buildPois();
    this.setFloor(this.activeFloor);
  }

  /** Set the area the camera frames; animates smoothly unless it is the first frame */
  _setFrame(b) {
    const c = new THREE.Vector3((b.minX + b.maxX) / 2, this.floorY, -(b.minY + b.maxY) / 2);
    const s = new THREE.Vector3(b.maxX - b.minX, 4, b.maxY - b.minY);
    this.frameTarget = { center: c, size: s };
    if (!this.center) {
      this.center = c.clone();
      this.size = s.clone();
    }
  }

  _buildGround() {
    // Soft-edged lawn just around the podium so the building does not float
    const tex = softRectTexture('rgba(118,152,96,0.95)');
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(this.size.x + 9, this.size.z + 9).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 1, depthWrite: false })
    );
    ground.position.set(this.center.x, 0.01, this.center.z);
    ground.receiveShadow = true;
    ground.renderOrder = -1;
    this.scene.add(ground);
  }

  _loadModel() {
    const cfg = this.site.model;
    if (!cfg?.url) return;
    const hide = new Set((cfg.hide || []).map((n) => n.replace(/[^\w]/g, '')));

    new GLTFLoader().load(
      cfg.url,
      (gltf) => {
        const model = gltf.scene;
        model.traverse((o) => {
          if (hide.has(o.name.replace(/[^\w]/g, ''))) o.visible = false; // roof cut away
          if (!o.isMesh) return;
          o.castShadow = true;
          o.receiveShadow = true;
          // Clean "architectural model" look: one tidy colour per real material
          const style = (m) => mapStyle(m?.name || '');
          if (Array.isArray(o.material)) o.material = o.material.map((m) => style(m));
          else o.material = style(o.material);
          if ([].concat(o.material).some((m) => m.transparent)) o.castShadow = false;
        });
        this.scene.add(model);
        this.el.loading.remove();
        this.needsRender = true;
      },
      undefined,
      (err) => {
        console.error('Mini-map model failed to load', err);
        this.el.loading.textContent = 'Map unavailable';
      }
    );
  }

  _buildPlayer() {
    const player = new THREE.Group();
    this.player = player;
    this.scene.add(player);

    this.headingPivot = new THREE.Group();
    player.add(this.headingPivot);

    this.coneRadius = 6.5;
    this.coneMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(COLORS.cone) },
        uRadius: { value: this.coneRadius },
      },
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uRadius;
        varying vec3 vPos;
        void main() {
          float d = clamp(length(vPos.xz) / uRadius, 0.0, 1.0);
          float alpha = pow(1.0 - d, 0.9) * 0.58;
          gl_FragColor = vec4(uColor, alpha);
        }`,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
    });

    this.cone = new THREE.Mesh(new THREE.BufferGeometry(), this.coneMat);
    this.cone.position.y = 0.08;
    this.cone.renderOrder = 5;

    this.pulseRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.68, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: COLORS.current, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false })
    );
    this.pulseRing.position.y = 0.1;
    this.pulseRing.renderOrder = 4;

    this.headingPivot.add(this.cone);
    player.add(this.pulseRing);
    this._rebuildCone(this.fov);

    // Highlight halo shown on the target dot when hovering a walk spot in the 360° scene
    const previewMarker = new THREE.Group();
    previewMarker.visible = false;
    const previewDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1.15, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: BRAND, transparent: true, opacity: 0.22, depthWrite: false, depthTest: false })
    );
    previewDisc.position.y = 0.12;
    previewDisc.renderOrder = 8;

    this.previewRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.22, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: BRAND, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false })
    );
    this.previewRing.position.y = 0.14;
    this.previewRing.renderOrder = 12;

    previewMarker.add(previewDisc, this.previewRing);
    this.previewMarker = previewMarker;
    this.scene.add(previewMarker);
  }

  _rebuildCone(fov) {
    if (!this.cone) return;
    const h = fov / 2;
    this.cone.geometry.dispose();
    this.cone.geometry = new THREE.CircleGeometry(this.coneRadius, 40, Math.PI / 2 - h, fov).rotateX(-Math.PI / 2);
  }

  _buildNodes() {
    this.nodeObjects = new Map();
    this.nameSprites = [];
    this.labelEls = new Map();
    // Round markers that always face the camera, so they stay perfectly circular
    // in the tilted 3D view; one crisp texture per state
    this.pinTextures = {
      point: pinTexture('point'),
      visited: pinTexture('visited'),
      current: pinTexture('current'),
    };
    const pickGeo = new THREE.CylinderGeometry(1.4, 1.4, 4, 12);
    const pickMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

    this.nodesData.forEach((n, i) => {
      const g = new THREE.Group();
      g.position.copy(this.positions.get(n.id));

      const pinSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: this.pinTextures.point, depthWrite: false, depthTest: false })
      );
      pinSprite.scale.set(3.2, 3.2, 1);
      pinSprite.position.y = 0.6;
      pinSprite.renderOrder = 9;

      // Room name as real HTML text (crisp at any size), positioned over the marker each frame
      const label = document.createElement('span');
      label.className = 'mm-label';
      label.textContent = `${i + 1}. ${n.name}`;
      this.el.labels.appendChild(label);
      this.labelEls.set(n.id, label);

      const pick = new THREE.Mesh(pickGeo, pickMat);
      pick.position.y = 1.5;
      pick.userData = { kind: 'node', id: n.id };
      this.pickables.push(pick);

      g.add(pinSprite, pick);
      g.userData = { pinSprite, hover: 0, baseScale: 1 };
      this.scene.add(g);
      this.nodeObjects.set(n.id, g);
    });

    this._refreshNodeStyles();
  }

  _buildPois() {
    const tex = infoBadgeTexture();
    this.poiObjects = new Map();
    this.poisData.forEach((poi) => {
      const g = new THREE.Group();
      g.position.copy(this.poiPositions.get(poi.id));

      const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, depthTest: false }));
      badge.scale.set(0.75, 0.75, 1);
      badge.position.y = 0.6;
      badge.renderOrder = 14;
      g.add(badge);

      const pick = new THREE.Mesh(
        new THREE.CylinderGeometry(1.0, 1.0, 4, 12),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      pick.position.y = 1.5;
      pick.userData = { kind: 'poi', id: poi.id };
      this.pickables.push(pick);
      g.add(pick);

      this.scene.add(g);
      this.poiObjects.set(poi.id, g);
    });
  }

  _refreshNodeStyles() {
    this.nodeObjects?.forEach((g, id) => {
      const isCurr = id === this.currentId;
      const state = isCurr ? 'current' : this.visited.has(id) ? 'visited' : 'point';
      g.userData.pinSprite.material.map = this.pinTextures[state];
      g.userData.pinSprite.material.needsUpdate = true;
      g.userData.pinSprite.renderOrder = isCurr ? 11 : 9;
      g.userData.baseScale = isCurr ? 1.2 : 1.0;
    });
  }

  _syncButtons() {
    this.el.btn2d.classList.toggle('active', this.mode === '2d');
    this.el.btn3d.classList.toggle('active', this.mode === '3d');
  }

  // ===========================================================================
  // Interaction
  // ===========================================================================
  _bindEvents() {
    const { canvas, btn2d, btn3d, expand, collapse } = this.el;

    btn2d.addEventListener('click', () => this.setMode('2d'));
    btn3d.addEventListener('click', () => this.setMode('3d'));
    this.el.floorBtns.forEach((b) => b.addEventListener('click', () => this.setFloor(+b.dataset.floor)));
    expand.addEventListener('click', () => this.toggleExpanded());
    collapse.addEventListener('click', () => {
      if (this.expanded) {
        this.setExpanded(false);
        return;
      }
      this.collapsed = !this.collapsed;
      this.root.classList.toggle('collapsed', this.collapsed);
      this.needsRender = true;
    });

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    canvas.addEventListener('pointerdown', (e) => {
      this.dragging = { x: e.clientX, startOrbit: this.targetOrbit, moved: false };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.dragging) {
        const dx = e.clientX - this.dragging.x;
        if (Math.abs(dx) > 4) this.dragging.moved = true;
        if (this.dragging.moved && this.mode === '3d') {
          this.targetOrbit = this.dragging.startOrbit - dx * 0.01;
          this.needsRender = true;
        }
      }
      this._updateHover(e);
    });
    canvas.addEventListener('pointerup', () => {
      const wasDrag = this.dragging?.moved;
      this.dragging = null;
      if (!wasDrag && this.hovered) {
        if (this.hovered.kind === 'node') this.onNodeClick(this.hovered.id);
        else this.onNodeClick(this.poisData.find((p) => p.id === this.hovered.id)?.node);
      }
    });
    canvas.addEventListener('pointerleave', () => this._setHovered(null));
    canvas.addEventListener('dblclick', () => this.toggleExpanded());
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.targetZoom = THREE.MathUtils.clamp(this.targetZoom * Math.exp(e.deltaY * 0.001), 0.45, 1.6);
        this.needsRender = true;
      },
      { passive: false }
    );

    new ResizeObserver(() => this._resize()).observe(this.el.stage);
    this._resize();
  }

  _updateHover(e) {
    const rect = this.el.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.pickables, false)[0];
    this._setHovered(hit ? hit.object.userData : null, e);
  }

  _setHovered(target, e) {
    const tip = this.el.tooltip;
    if (!target) {
      if (this.hovered) this.needsRender = true;
      this.hovered = null;
      tip.classList.remove('visible');
      this.el.canvas.style.cursor = this.mode === '3d' ? 'grab' : 'default';
      return;
    }

    if (this.hovered?.id !== target.id) {
      this.needsRender = true;
      if (target.kind === 'node') {
        const n = this.nodesData.find((x) => x.id === target.id);
        const idx = this.nodesData.indexOf(n) + 1;
        const status =
          target.id === this.currentId ? 'You are here' : this.visited.has(target.id) ? 'Visited · click to return' : 'Click to walk here';
        tip.innerHTML = `<img src="${n.thumbnail}" alt=""><div><b>${idx}. ${n.name}</b><small>${status}</small></div>`;
      } else {
        const p = this.poisData.find((x) => x.id === target.id);
        tip.innerHTML = `<div><b>${p.name}</b><small>Point of interest · click to view</small></div>`;
      }
    }

    this.hovered = target;
    this.el.canvas.style.cursor = 'pointer';
    if (e) {
      const rootRect = this.root.getBoundingClientRect();
      const z = this._zoom();
      tip.style.left = `${(e.clientX - rootRect.left) / z + 14}px`;
      tip.style.top = `${(e.clientY - rootRect.top) / z + 14}px`;
    }
    tip.classList.add('visible');
  }

  /** CSS zoom applied to the card by the UI scale (1 when not scaled) */
  _zoom() {
    const z = parseFloat(getComputedStyle(this.root).zoom);
    return Number.isFinite(z) && z > 0 ? z : 1;
  }

  /** The UI scale changed: re-render the map at the new on-screen resolution */
  refreshScale() {
    this._w = this._h = 0;
    this._resize();
  }

  _resize() {
    const w = this.el.stage.clientWidth;
    const h = this.el.stage.clientHeight;
    if (!w || !h) return;
    // Resizing a WebGL canvas clears it, so only do it when the size really changed
    if (w === this._w && h === this._h) return;
    this._w = w;
    this._h = h;
    // render at the real on-screen size (zoomed card) so the map stays sharp on big screens
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio * this._zoom(), 3));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.needsRender = true;
  }

  // ===========================================================================
  // Animation loop — only re-renders when something changed
  // ===========================================================================
  _loop() {
    requestAnimationFrame(this._loop);
    const dt = Math.min(this.clock.getDelta(), 0.08);
    if (this.collapsed || document.hidden) return;

    const t = this.clock.elapsedTime;
    let animating = false;

    if (this.moveT < 1) {
      this.moveT = Math.min(1, this.moveT + dt / 0.65);
      this.playerPos.lerpVectors(this.moveFrom, this.moveTo, easeOutCubic(this.moveT));
      animating = true;
    }
    this.player.position.copy(this.playerPos);

    const hd = angleDiff(this.smoothHeading, this.heading);
    if (Math.abs(hd) > 0.001) {
      this.smoothHeading = lerpAngle(this.smoothHeading, this.heading, damp(dt, 18));
      animating = true;
    }
    this.headingPivot.rotation.y = -this.smoothHeading;

    if (Math.abs(this.fov - this.smoothFov) > 0.002) {
      this.smoothFov = lerp(this.smoothFov, this.fov, damp(dt, 14));
      this._rebuildCone(this.smoothFov);
      animating = true;
    }

    // Gentle pulse (cheap; throttled to ~30 fps when nothing else moves)
    const p = (t * 0.65) % 1;
    const ps = 1.4 + p * 2.2;
    this.pulseRing.scale.set(ps, 1, ps);
    this.pulseRing.material.opacity = (1 - p) * 0.55;

    const targetTilt = this.mode === '3d' ? 1 : 0;
    if (Math.abs(this.tilt - targetTilt) > 0.001) { this.tilt = lerp(this.tilt, targetTilt, damp(dt, 7)); animating = true; }
    if (Math.abs(this.zoom - this.targetZoom) > 0.001) { this.zoom = lerp(this.zoom, this.targetZoom, damp(dt, 10)); animating = true; }
    if (Math.abs(this.userOrbit - this.targetOrbit) > 0.001) { this.userOrbit = lerp(this.userOrbit, this.targetOrbit, damp(dt, 10)); animating = true; }

    // Floor change animation (0.75 s)
    if (this.floorAnim) {
      const a = this.floorAnim;
      a.t = Math.min(1, a.t + dt / 0.75);
      const e = a.t < 0.5 ? 4 * a.t ** 3 : 1 - Math.pow(-2 * a.t + 2, 3) / 2; // ease in-out
      const LIFT = 4.5;
      this._setFloorLook(a.from, 1 - e, -a.dir * LIFT * e);
      this._setFloorLook(a.to, e, a.dir * LIFT * (1 - e));
      if (a.t >= 1) this._finishFloorAnim();
      animating = true;
    }

    // Smoothly move the framed area (e.g. to the new floor's outline)
    if (this.frameTarget) {
      const k = damp(dt, 6);
      this.center.lerp(this.frameTarget.center, k);
      this.size.lerp(this.frameTarget.size, k);
      if (this.center.distanceToSquared(this.frameTarget.center) + this.size.distanceToSquared(this.frameTarget.size) > 1e-3) animating = true;
    }

    // Fit the whole floor: width/height of the plan plus a margin, in 2D and 3D
    const aspect = this.camera.aspect || 1.3;
    const margin = this.expanded ? 1.08 : 1.14;
    const depth = this.size.z * lerp(1, 0.78, this.tilt) + 3 * this.tilt; // tilted plans look shallower
    const fitSpan = Math.max(depth * margin, (this.size.x * margin) / aspect);
    const baseDist = (fitSpan / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)))) * this.zoom;

    // Markers keep a constant, readable size on screen whatever the building size
    const pin = baseDist * 0.0145;
    this.nodeObjects.forEach((g, id) => {
      const isHov = (this.hovered?.kind === 'node' && this.hovered.id === id) || this.previewId === id ? 1 : 0;
      const nh = lerp(g.userData.hover, isHov, damp(dt, 14));
      if (Math.abs(nh - g.userData.hover) > 0.001) animating = true;
      g.userData.hover = nh;
      const s = (g.userData.baseScale + nh * 0.35) * pin;
      g.scale.set(s, s, s);
    });
    this.poiObjects?.forEach((g) => g.scale.setScalar(pin * 0.95));
    this.player.scale.setScalar(pin * 0.8);

    // Update target dot highlight halo when hovering a walk spot in the 360° scene
    const previewPos = this.previewId ? this.positions.get(this.previewId) : null;
    const previewOnFloor = !!(previewPos && this.nodeFloor.get(this.previewId) === this.activeFloor && !this.floorAnim);
    if (this.previewMarker) {
      this.previewMarker.visible = previewOnFloor;
      if (previewOnFloor) {
        this.previewMarker.position.copy(previewPos);
        this.previewMarker.scale.setScalar(pin * 1.45);
        const rp = (t * 1.15) % 1;
        const rs = 1.0 + rp * 0.9;
        this.previewRing.scale.set(rs, 1, rs);
        this.previewRing.material.opacity = (1 - rp) * 0.85;
        animating = true;
      }
    }

    this._frameSkip = (this._frameSkip || 0) + 1;
    if (!animating && !this.needsRender && this._frameSkip % 2) return;
    this.needsRender = false;

    // 2D: near-overhead plan; 3D: ~45° dollhouse
    const polar = lerp(0.04, 0.78, this.tilt);
    const horiz = Math.sin(polar) * baseDist;
    const vert = Math.cos(polar) * baseDist;

    // Smoothly follow the active floor's height
    this.camY = lerp(this.camY ?? this.focusY, this.focusY, damp(dt, 6));
    if (Math.abs(this.camY - this.focusY) > 0.01) animating = true;
    const target = new THREE.Vector3(this.center.x, this.camY, this.center.z);

    this.camera.position.set(
      target.x - Math.sin(this.userOrbit) * horiz,
      target.y + vert,
      target.z + Math.cos(this.userOrbit) * horiz
    );
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();
    if (this.el.north) this.el.north.style.transform = `rotate(${-this.userOrbit}rad)`;

    // Position the mini-map preview label pill right over the target dot
    if (this.previewId && this.el.previewTag) {
      const tag = this.el.previewTag;
      if (previewOnFloor) {
        const w = this.el.stage.clientWidth;
        const h = this.el.stage.clientHeight;
        const proj = previewPos.clone().project(this.camera);
        const px = (proj.x * 0.5 + 0.5) * w;
        const py = (-proj.y * 0.5 + 0.5) * h;
        const halfW = (tag.offsetWidth || 90) / 2;
        const clampedX = THREE.MathUtils.clamp(px, halfW + 8, Math.max(halfW + 8, w - halfW - 8));
        const flipBelow = py < 36;
        tag.classList.remove('other-floor');
        tag.classList.toggle('below', flipBelow);
        tag.style.left = `${clampedX}px`;
        tag.style.top = `${flipBelow ? py + 14 : py - 14}px`;
      } else {
        tag.classList.add('other-floor');
        tag.classList.remove('below');
        tag.style.left = '50%';
        tag.style.top = '';
      }
    }

    this._placeLabels();
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Positions the HTML room labels exactly where the original label sprites were
   * (centred 2.6 units above each marker, 0.8 units tall, same proportions),
   * but as real text so they stay sharp. Expanded map only.
   */
  _placeLabels() {
    if (!this.labelEls) return;
    const show = this.expanded && !this.floorAnim;
    this.el.labels.classList.toggle('is-visible', show);
    if (!show) return;
    const w = this.el.stage.clientWidth;
    const h = this.el.stage.clientHeight;
    const c = (this._labelC ||= new THREE.Vector3());
    const top = (this._labelT ||= new THREE.Vector3());
    const bottom = (this._labelB ||= new THREE.Vector3());
    const up = (this._labelU ||= new THREE.Vector3());
    this.camera.updateMatrixWorld();
    up.setFromMatrixColumn(this.camera.matrixWorld, 1).normalize(); // screen-up, like a sprite

    this.labelEls.forEach((el, id) => {
      const g = this.nodeObjects.get(id);
      if (!g?.visible) {
        el.style.opacity = '0';
        return;
      }
      const s = g.scale.y;
      // marker centre and its top edge on screen (markers always face the camera)
      c.copy(g.position);
      c.y += 0.6 * s;
      top.copy(c).addScaledVector(up, PIN_RADIUS * s);
      // original sprite height on screen -> same font size, padding and radius
      bottom.copy(c).addScaledVector(up, LABEL_HEIGHT * s);
      c.project(this.camera);
      top.project(this.camera);
      bottom.project(this.camera);
      if (c.z > 1) {
        el.style.opacity = '0';
        return;
      }
      const x = (c.x * 0.5 + 0.5) * w;
      const markerTop = (-top.y * 0.5 + 0.5) * h;
      // never smaller than ~10px text (below that no screen can draw it clearly)
      const px = Math.max(LABEL_MIN_PX, Math.abs(bottom.y - c.y) * 0.5 * h);
      // sit just above the marker, never on top of it
      const y = markerTop - LABEL_GAP - px / 2;
      const size = Math.round(px * 4) / 4;
      if (size !== el._size) {
        el._size = size;
        el.style.height = `${size}px`;
        el.style.lineHeight = `${size}px`;
        el.style.fontSize = `${(size * 32) / 56}px`;
        el.style.padding = `0 ${(size * 17) / 56}px`;
        el.style.borderRadius = `${(size * 6) / 56}px`;
      }
      el.style.opacity = '1';
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    });
  }
}

function escapeText(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

// =============================================================================
// Map material palette (keyed by the Blender material names)
// =============================================================================
const STYLE_CACHE = new Map();
const PALETTE = [
  [/glass/i, { color: 0xb9e1f2, opacity: 0.38, roughness: 0.05 }],
  [/water/i, { color: 0x3f86ad, opacity: 0.85, roughness: 0.12, metalness: 0.1 }],
  [/marmol|verde/i, { color: 0x2f5b48, roughness: 0.35 }],          // green marble
  [/^marble/i, { color: 0xc58f5e, roughness: 0.3 }],               // onyx / warm marble
  [/metal|chrome/i, { color: 0xd5dbe1, roughness: 0.25, metalness: 0.8 }],
  [/pebble/i, { color: 0x3a3d42, roughness: 1 }],
  [/leather|matte_white/i, { color: 0xf8f8f6, roughness: 0.6 }],
  [/wood/i, { color: 0x9a6a3e, roughness: 0.7 }],
  [/black/i, { color: 0x2b2b2b, roughness: 0.5 }],
  [/lotus|leaf|grass/i, { color: 0x5f9a4a, roughness: 0.9 }],
  [/pavet|floor/i, { color: 0xdcd0bb, roughness: 0.85 }],          // travertine floor
  [/.*/, { color: 0xf3ede2, roughness: 0.8 }],                     // travertine walls, default
];

function mapStyle(name) {
  if (STYLE_CACHE.has(name)) return STYLE_CACHE.get(name);
  const [, s] = PALETTE.find(([re]) => re.test(name));
  const m = new THREE.MeshStandardMaterial({
    color: s.color,
    roughness: s.roughness ?? 0.8,
    metalness: s.metalness ?? 0,
    side: THREE.DoubleSide, // some source faces are flipped; draw both sides
    transparent: s.opacity !== undefined,
    opacity: s.opacity ?? 1,
    depthWrite: s.opacity === undefined,
  });
  STYLE_CACHE.set(name, m);
  return m;
}

// =============================================================================
// Small canvas textures
// =============================================================================
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function softRectTexture(colour) {
  const [c, g] = makeCanvas(256, 256);
  g.filter = 'blur(14px)';
  g.fillStyle = colour;
  g.beginPath();
  g.roundRect(30, 30, 196, 196, 40);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Crisp round map marker with a soft shadow (128px canvas) */
function pinTexture(state) {
  const [c, g] = makeCanvas(128, 128);
  const cx = 64;
  const cy = 62;
  // soft shadow
  g.save();
  g.shadowColor = 'rgba(14, 19, 52, 0.45)';
  g.shadowBlur = 12;
  g.shadowOffsetY = 4;
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(cx, cy, 44, 0, TAU); g.fill();
  g.restore();
  if (state === 'current') {
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(cx, cy, 44, 0, TAU); g.fill();
    g.fillStyle = '#232F72';
    g.beginPath(); g.arc(cx, cy, 35, 0, TAU); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(cx, cy, 12, 0, TAU); g.fill();
  } else if (state === 'visited') {
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(cx, cy, 44, 0, TAU); g.fill();
    g.fillStyle = '#6b75b0';
    g.beginPath(); g.arc(cx, cy, 34, 0, TAU); g.fill();
  } else {
    g.fillStyle = '#232F72';
    g.beginPath(); g.arc(cx, cy, 44, 0, TAU); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(cx, cy, 31, 0, TAU); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function infoBadgeTexture() {
  const [c, g] = makeCanvas(128, 128);
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(64, 64, 58, 0, TAU); g.fill();
  g.fillStyle = '#232F72';
  g.beginPath(); g.arc(64, 64, 49, 0, TAU); g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(64, 40, 8, 0, TAU); g.fill();
  g.fillRect(56, 55, 16, 38);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function textSprite(text) {
  const font = '700 32px Inter, system-ui, sans-serif';
  const [, mg] = makeCanvas(8, 8);
  mg.font = font;
  const w = Math.ceil(mg.measureText(text).width) + 34;
  const [c, g] = makeCanvas(w, 56);
  g.fillStyle = '#232F72';
  g.beginPath(); g.roundRect(2, 2, w - 4, 52, 6); g.fill();
  g.font = font;
  g.fillStyle = '#ffffff';
  g.textBaseline = 'middle';
  g.fillText(text, 17, 30);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, depthTest: false }));
  const height = 0.8;
  s.scale.set((height * w) / 56, height, 1);
  s.renderOrder = 20;
  return s;
}
