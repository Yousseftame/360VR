import * as THREE from 'three';
import { headingLabel } from './geo.js';

/**
 * 3D Architectural Cutaway Floor-Plan Mini-Map
 * ---------------------------------------------------------------------------
 * Floats cleanly over the 360° tour with a transparent background (no Google Maps box!):
 *  - Thick sculpted marble/plaster 3D cutaway walls casting crisp real-time shadows
 *  - Textured room floors (travertine stone, deep crimson museum carpet, parquet wood, slate)
 *  - Architectural columns, doorways, entrance stairs, and exhibit plinths
 *  - Reference-style blue (unvisited) & orange (visited/active) white-ringed pins + black "i" badges
 *  - Silky-smooth translucent sky-blue directional view cone synced to the 360° camera
 *  - Smooth 2D Cutaway <-> 3D Dollhouse tilt animation, drag-to-orbit, click-to-teleport
 */

const COLORS = {
  unvisited: 0x1482cf, // crisp museum-guide blue (matching reference)
  visited: 0xf3921f,   // warm amber-orange (matching reference)
  current: 0xf59e0b,   // glowing active gold-orange
  cone: 0x6ec3e8,      // soft translucent sky-blue directional FOV fan
};

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (dt, lambda) => 1 - Math.exp(-lambda * dt);
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const angleDiff = (a, b) => ((((b - a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
const lerpAngle = (a, b, t) => a + angleDiff(a, b) * t;

export class MiniMap {
  constructor(root, { nodes, pois = [], site = null, onNodeClick = () => {} }) {
    this.root = root;
    this.nodesData = nodes;
    this.poisData = pois;
    this.site = site;
    this.onNodeClick = onNodeClick;

    this.mode = '2d'; // '2d' = architectural cutaway overhead (reference style), '3d' = tilted dollhouse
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
    this.hovered = null;
    this.dragging = null;

    // Room positions in Three.js world (x = east, z = -north)
    this.positions = new Map();
    nodes.forEach((n) => this.positions.set(n.id, new THREE.Vector3(n.x, 0, -n.y)));
    this.poiPositions = new Map(pois.map((p) => [p.id, new THREE.Vector3(p.x, 0, -p.y)]));

    // Compute exact building bounding box
    const box = new THREE.Box3();
    if (site?.floorplan?.rooms) {
      site.floorplan.rooms.forEach((r) => {
        box.expandByPoint(new THREE.Vector3(r.x - r.w / 2 - 1.5, 0, -(r.y - r.d / 2 - 1.5)));
        box.expandByPoint(new THREE.Vector3(r.x + r.w / 2 + 1.5, 0, -(r.y + r.d / 2 + 1.5)));
      });
    } else {
      this.positions.forEach((p) => box.expandByPoint(p));
    }
    this.center = box.getCenter(new THREE.Vector3());
    this.size = box.getSize(new THREE.Vector3());
    this.extent = Math.max(this.size.x, this.size.z) / 2;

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

    this._refreshNodeStyles();
    const data = this.nodesData.find((n) => n.id === id);
    this.el.place.textContent = data?.name || '';
    this.el.progress.textContent = `${this.visited.size}/${this.nodesData.length}`;
  }

  setHeading(yaw) {
    this.heading = yaw;
    const label = headingLabel(yaw);
    if (label !== this._lastLabel) {
      this.el.heading.textContent = label;
      this._lastLabel = label;
    }
  }

  setFov(hFovDeg) {
    this.fov = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(hFovDeg, 22, 125));
  }

  toggleMode() {
    this.mode = this.mode === '3d' ? '2d' : '3d';
    if (this.mode === '2d') this.targetOrbit = 0;
    this._syncButtons();
  }

  toggleExpanded() {
    this.setExpanded(!this.expanded);
  }

  setExpanded(v) {
    this.expanded = v;
    if (v) this.collapsed = false;
    this.root.classList.toggle('expanded', v);
    this.root.classList.toggle('collapsed', this.collapsed);
    this.targetZoom = 1;
    this.targetOrbit = 0;
    this.nameSprites.forEach((s) => (s.visible = v));
    this._syncButtons();
  }

  // ===========================================================================
  // DOM — Transparent floating architectural cutaway + sleek compact pill bar
  // ===========================================================================
  _buildDom() {
    this.root.innerHTML = `
      <div class="mm-stage">
        <canvas class="mm-canvas"></canvas>
      </div>

      <div class="mm-bar">
        <div class="mm-bar__loc">
          <span class="mm-dot-live"></span>
          <span class="mm-place">Main Entrance Lobby</span>
          <span class="mm-sep">·</span>
          <span class="mm-heading">N 0°</span>
          <span class="mm-progress">1/${this.nodesData.length}</span>
        </div>
        <div class="mm-bar__btns">
          <button class="mm-pill" data-mode="2d" title="Overhead Floor Plan (V)">2D</button>
          <button class="mm-pill" data-mode="3d" title="3D Dollhouse Cutaway (V)">3D</button>
          <button class="mm-icon-btn mm-expand" title="Expand Floor Plan (M)">
            <svg viewBox="0 0 24 24" width="14" height="14"><path fill="currentColor" d="M4 4h6v2H7.4l3.3 3.3-1.4 1.4L6 7.4V10H4V4zm16 0v6h-2V7.4l-3.3 3.3-1.4-1.4L16.6 6H14V4h6zM4 20v-6h2v2.6l3.3-3.3 1.4 1.4L7.4 18H10v2H4zm16 0h-6v-2h2.6l-3.3-3.3 1.4-1.4 3.3 3.3V14h2v6z"/></svg>
          </button>
          <button class="mm-icon-btn mm-collapse" title="Hide/Show Floor Plan">
            <svg viewBox="0 0 24 24" width="14" height="14"><path fill="currentColor" d="M19 13H5v-2h14v2z"/></svg>
          </button>
        </div>
      </div>

      <div class="mm-legend">
        <span><i style="background:#f59e0b"></i>You / Visited</span>
        <span><i style="background:#1482cf"></i>Gallery room</span>
        <span><i class="mm-leg-i">i</i>Exhibit info</span>
        <span class="mm-legend__hint">Click any room dot to walk there · drag in 3D to orbit · scroll to zoom · Esc to close</span>
      </div>

      <div class="mm-tooltip"></div>
    `;

    const q = (s) => this.root.querySelector(s);
    this.el = {
      stage: q('.mm-stage'),
      canvas: q('.mm-canvas'),
      place: q('.mm-place'),
      heading: q('.mm-heading'),
      progress: q('.mm-progress'),
      tooltip: q('.mm-tooltip'),
      btn2d: q('[data-mode="2d"]'),
      btn3d: q('[data-mode="3d"]'),
      expand: q('.mm-expand'),
      collapse: q('.mm-collapse'),
    };
  }

  // ===========================================================================
  // 3D Architectural Cutaway Scene (with real cast shadows!)
  // ===========================================================================
  _buildScene() {
    const renderer = new THREE.WebGLRenderer({
      canvas: this.el.canvas,
      antialias: true,
      alpha: true, // TRANSPARENT background so the floor plan floats directly over the 360 view!
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;

    // Warm museum lighting + crisp angled directional light that casts bold architectural wall shadows!
    scene.add(new THREE.HemisphereLight(0xfffdf8, 0xb8afa2, 0.95));
    const sun = new THREE.DirectionalLight(0xfffaf0, 1.35);
    sun.position.set(22, 42, -18); // angled from top-right so walls cast crisp dark shadows into every room!
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const d = 48;
    Object.assign(sun.shadow.camera, { left: -d, right: d, top: d, bottom: -d, near: 5, far: 140 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    scene.add(sun);

    this.camera = new THREE.PerspectiveCamera(34, 1, 0.5, 600);

    this.pickables = [];
    this._buildArchitecture();
    this._buildPlayer();
    this._buildNodes();
    this._buildPois();
  }

  _buildArchitecture() {
    const fp = this.site?.floorplan;
    if (!fp) return;

    const floorMats = {
      stone: new THREE.MeshStandardMaterial({ map: floorTexture('stone'), roughness: 0.92 }),
      carpet: new THREE.MeshStandardMaterial({ map: floorTexture('carpet'), roughness: 0.96 }),
      wood: new THREE.MeshStandardMaterial({ map: floorTexture('wood'), roughness: 0.85 }),
      slate: new THREE.MeshStandardMaterial({ map: floorTexture('slate'), roughness: 0.9 }),
    };

    // 1. Textured Room Floors (receive crisp shadows from the cutaway walls!)
    fp.rooms.forEach((r) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(r.w, 0.4, r.d),
        floorMats[r.floor] || floorMats.stone
      );
      mesh.position.set(r.x, -0.2, -r.y);
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    });

    // 2. Sculpted Thick Marble/Plaster Cutaway Walls (cast crisp shadows onto room floors!)
    const wallTopMat = new THREE.MeshStandardMaterial({
      map: plasterTexture(),
      color: 0xf4f2ee,
      roughness: 0.88,
    });
    const wallSideMat = new THREE.MeshStandardMaterial({
      color: 0xd6d0c6,
      roughness: 0.92,
    });
    const wallMats = [wallSideMat, wallSideMat, wallTopMat, wallSideMat, wallSideMat, wallSideMat];
    const WALL_H = 3.2;

    fp.walls.forEach(([x1, y1, x2, y2, thick = 1.0]) => {
      const len = Math.hypot(x2 - x1, y2 - y1) + thick * 0.9;
      const geo = new THREE.BoxGeometry(len, WALL_H, thick);
      const wall = new THREE.Mesh(geo, wallMats);
      wall.position.set((x1 + x2) / 2, WALL_H / 2, -(y1 + y2) / 2);
      wall.rotation.y = Math.atan2(y2 - y1, x2 - x1);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.scene.add(wall);
    });

    // 3. Sculpted Stone Columns inside the Main Lobby & Grand Atrium
    const colGeo = new THREE.BoxGeometry(1.7, WALL_H * 0.92, 1.7);
    (fp.columns || []).forEach(([cx, cy]) => {
      const col = new THREE.Mesh(colGeo, wallMats);
      col.position.set(cx, (WALL_H * 0.92) / 2, -cy);
      col.castShadow = true;
      col.receiveShadow = true;
      this.scene.add(col);
    });

    // 4. Grand Entrance Staircase Treads
    const stairMat = new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: 0.9 });
    const riserMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 });
    (fp.stairs || []).forEach((s) => {
      const stepD = s.d / s.steps;
      for (let i = 0; i < s.steps; i++) {
        const tread = new THREE.Mesh(new THREE.BoxGeometry(s.w, 0.25, stepD * 0.85), stairMat);
        tread.position.set(s.x, 0.12 - i * 0.04, -(s.y + s.d / 2 - stepD * (i + 0.5)));
        tread.receiveShadow = true;
        const line = new THREE.Mesh(new THREE.BoxGeometry(s.w, 0.26, 0.08), riserMat);
        line.position.set(s.x, 0.12, -(s.y + s.d / 2 - stepD * i));
        this.scene.add(tread, line);
      }
    });

    // 5. Exhibit Display Plinths / Centerpieces
    (fp.plinths || []).forEach((p) => {
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(p.w, 1.2, p.d),
        new THREE.MeshStandardMaterial({ color: p.color || 0x8b5a2b, roughness: 0.75 })
      );
      plinth.position.set(p.x, 0.6, -p.y);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      this.scene.add(plinth);
    });
  }

  _buildPlayer() {
    const player = new THREE.Group();
    this.player = player;
    this.scene.add(player);

    this.headingPivot = new THREE.Group();
    player.add(this.headingPivot);

    // Translucent sky-blue directional vision cone (matches the exact cone in the reference image!)
    this.coneRadius = 9.5;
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
          float alpha = pow(1.0 - d, 0.85) * 0.68;
          gl_FragColor = vec4(uColor, alpha);
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.cone = new THREE.Mesh(new THREE.BufferGeometry(), this.coneMat);
    this.cone.position.y = 0.25;
    this.cone.renderOrder = 5;

    // Gentle living pulse ring around the active dot
    this.pulseRing = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.0, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: COLORS.current, transparent: true, opacity: 0.6, depthWrite: false })
    );
    this.pulseRing.position.y = 0.22;
    this.pulseRing.renderOrder = 4;

    this.headingPivot.add(this.cone);
    player.add(this.pulseRing);
    this._rebuildCone(this.fov);
  }

  _rebuildCone(fov) {
    if (!this.cone) return;
    const h = fov / 2;
    this.cone.geometry.dispose();
    this.cone.geometry = new THREE.CircleGeometry(this.coneRadius, 48, Math.PI / 2 - h, fov).rotateX(-Math.PI / 2);
  }

  _buildNodes() {
    this.nodeObjects = new Map();
    this.nameSprites = [];

    const shadowGeo = new THREE.CircleGeometry(2.05, 28).rotateX(-Math.PI / 2);
    const borderGeo = new THREE.CircleGeometry(1.75, 28).rotateX(-Math.PI / 2);
    const fillGeo = new THREE.CircleGeometry(1.38, 28).rotateX(-Math.PI / 2);
    const pickGeo = new THREE.CylinderGeometry(3.2, 3.2, 6, 12);
    const pickMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

    this.nodesData.forEach((n, i) => {
      const g = new THREE.Group();
      g.position.copy(this.positions.get(n.id));

      const shadow = new THREE.Mesh(
        shadowGeo,
        new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })
      );
      shadow.position.set(0.25, 0.28, 0.3);
      shadow.renderOrder = 6;

      const border = new THREE.Mesh(
        borderGeo,
        new THREE.MeshBasicMaterial({ color: 0xffffff, depthWrite: false })
      );
      border.position.y = 0.34;
      border.renderOrder = 7;

      const fill = new THREE.Mesh(
        fillGeo,
        new THREE.MeshBasicMaterial({ color: COLORS.unvisited, depthWrite: false })
      );
      fill.position.y = 0.38;
      fill.renderOrder = 8;

      const shortName = n.name.replace(/ Gallery| Hall| Exhibition| Area| Museum/g, '');
      const name = textSprite(`${i + 1}. ${shortName}`);
      name.position.y = 4.2;
      name.visible = false;
      this.nameSprites.push(name);

      const pick = new THREE.Mesh(pickGeo, pickMat);
      pick.position.y = 2;
      pick.userData = { kind: 'node', id: n.id };
      this.pickables.push(pick);

      g.add(shadow, border, fill, name, pick);
      g.userData = { fill, border, hover: 0, baseScale: 1 };
      this.scene.add(g);
      this.nodeObjects.set(n.id, g);
    });

    this._refreshNodeStyles();
  }

  _buildPois() {
    this.poisData.forEach((poi) => {
      const pos = this.poiPositions.get(poi.id);
      const g = new THREE.Group();
      g.position.copy(pos);

      // Exact black circular "i" badge with white italic serif "i" (just like the reference image!)
      const badge = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: infoBadgeTexture(), depthWrite: false, depthTest: false })
      );
      badge.scale.set(3.2, 3.2, 1);
      badge.position.y = 1.6;
      badge.renderOrder = 14;
      g.add(badge);

      const pick = new THREE.Mesh(
        new THREE.CylinderGeometry(2.6, 2.6, 6, 12),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      pick.position.y = 2;
      pick.userData = { kind: 'poi', id: poi.id };
      this.pickables.push(pick);
      g.add(pick);

      this.scene.add(g);
    });
  }

  _refreshNodeStyles() {
    this.nodeObjects?.forEach((g, id) => {
      const isCurr = id === this.currentId;
      const isVisited = this.visited.has(id);
      const color = isCurr ? COLORS.current : isVisited ? COLORS.visited : COLORS.unvisited;
      g.userData.fill.material.color.setHex(color);
      g.userData.baseScale = isCurr ? 1.2 : 1.0;
    });
  }

  _syncButtons() {
    this.el.btn2d.classList.toggle('active', this.mode === '2d');
    this.el.btn3d.classList.toggle('active', this.mode === '3d');
  }

  // ===========================================================================
  // Interaction (click room to walk, drag to orbit in 3D, scroll to zoom)
  // ===========================================================================
  _bindEvents() {
    const { canvas, btn2d, btn3d, expand, collapse } = this.el;

    btn2d.addEventListener('click', () => {
      this.mode = '2d';
      this.targetOrbit = 0;
      this._syncButtons();
    });
    btn3d.addEventListener('click', () => {
      this.mode = '3d';
      this._syncButtons();
    });
    expand.addEventListener('click', () => this.toggleExpanded());
    collapse.addEventListener('click', () => {
      if (this.expanded) {
        this.setExpanded(false);
        return;
      }
      this.collapsed = !this.collapsed;
      this.root.classList.toggle('collapsed', this.collapsed);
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
        }
      }
      this._updateHover(e);
    });
    canvas.addEventListener('pointerup', () => {
      const wasDrag = this.dragging?.moved;
      this.dragging = null;
      if (!wasDrag && this.hovered) {
        if (this.hovered.kind === 'node') this.onNodeClick(this.hovered.id);
        else this.onNodeClick(this._nearestNodeTo(this.poiPositions.get(this.hovered.id)));
      }
    });
    canvas.addEventListener('pointerleave', () => this._setHovered(null));
    canvas.addEventListener('dblclick', () => this.toggleExpanded());
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.targetZoom = THREE.MathUtils.clamp(this.targetZoom * Math.exp(e.deltaY * 0.001), 0.55, 1.6);
      },
      { passive: false }
    );

    new ResizeObserver(() => this._resize()).observe(this.el.stage);
    this._resize();
  }

  _updateHover(e) {
    const rect = this.el.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.pickables, false)[0];
    this._setHovered(hit ? hit.object.userData : null, e);
  }

  _setHovered(target, e) {
    const tip = this.el.tooltip;
    if (!target) {
      this.hovered = null;
      tip.classList.remove('visible');
      this.el.canvas.style.cursor = this.mode === '3d' ? 'grab' : 'default';
      return;
    }

    if (this.hovered?.id !== target.id) {
      if (target.kind === 'node') {
        const n = this.nodesData.find((x) => x.id === target.id);
        const idx = this.nodesData.indexOf(n) + 1;
        const status =
          target.id === this.currentId
            ? 'You are here'
            : this.visited.has(target.id)
              ? 'Visited · click to return'
              : 'Click to explore gallery';
        tip.innerHTML = `<img src="${n.thumbnail}" alt=""><div><b>${idx}. ${n.name}</b><small>${status}</small></div>`;
      } else {
        const p = this.poisData.find((x) => x.id === target.id);
        tip.innerHTML = `<div><b>${p.name}</b><small>Exhibit · click to go nearby</small></div>`;
      }
    }

    this.hovered = target;
    this.el.canvas.style.cursor = 'pointer';
    if (e) {
      const rootRect = this.root.getBoundingClientRect();
      tip.style.left = `${e.clientX - rootRect.left + 14}px`;
      tip.style.top = `${e.clientY - rootRect.top + 14}px`;
    }
    tip.classList.add('visible');
  }

  _nearestNodeTo(p) {
    let best = null;
    let bestD = Infinity;
    this.positions.forEach((pos, id) => {
      const d = pos.distanceTo(p);
      if (d < bestD) [best, bestD] = [id, d];
    });
    return best;
  }

  _resize() {
    const w = this.el.stage.clientWidth;
    const h = this.el.stage.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ===========================================================================
  // Silky-smooth animation loop
  // ===========================================================================
  _loop() {
    requestAnimationFrame(this._loop);
    if (this.collapsed) return;

    const dt = Math.min(this.clock.getDelta(), 0.08);
    const t = this.clock.elapsedTime;

    // 1. Smoothly glide visitor marker to the new room
    if (this.moveT < 1) {
      this.moveT = Math.min(1, this.moveT + dt / 0.65);
      this.playerPos.lerpVectors(this.moveFrom, this.moveTo, easeOutCubic(this.moveT));
    }
    this.player.position.copy(this.playerPos);

    // 2. Silky heading & FOV cone updates
    this.smoothHeading = lerpAngle(this.smoothHeading, this.heading, damp(dt, 18));
    this.headingPivot.rotation.y = -this.smoothHeading;

    if (Math.abs(this.fov - this.smoothFov) > 0.002) {
      this.smoothFov = lerp(this.smoothFov, this.fov, damp(dt, 14));
      this._rebuildCone(this.smoothFov);
    }

    // Gentle living pulse ring
    const p = (t * 0.65) % 1;
    const ps = 1.6 + p * 3.0;
    this.pulseRing.scale.set(ps, 1, ps);
    this.pulseRing.material.opacity = (1 - p) * 0.55;

    // 3. Smooth 2D Cutaway <-> 3D Dollhouse tilt + orbit + zoom
    this.tilt = lerp(this.tilt, this.mode === '3d' ? 1 : 0, damp(dt, 7));
    this.zoom = lerp(this.zoom, this.targetZoom, damp(dt, 10));
    this.userOrbit = lerp(this.userOrbit, this.targetOrbit, damp(dt, 10));

    this.nodeObjects.forEach((g, id) => {
      const isHov = this.hovered?.kind === 'node' && this.hovered.id === id ? 1 : 0;
      g.userData.hover = lerp(g.userData.hover, isHov, damp(dt, 14));
      const s = g.userData.baseScale + g.userData.hover * 0.35;
      g.scale.set(s, 1, s);
    });

    // Camera framed cleanly on the entire sculpted museum cutaway!
    const aspect = this.camera.aspect || 1.3;
    const fitH = this.size.z * 1.05;
    const fitW = (this.size.x * 1.05) / aspect;
    const fitSpan = Math.max(fitH, fitW);
    const baseDist = (fitSpan / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)))) * 1.06 * this.zoom;

    // In 2D mode: slight 8° architectural cutaway angle so wall thickness & shadows pop!
    // In 3D mode: rich 46° dollhouse diorama angle!
    const polar = lerp(0.14, 0.80, this.tilt);
    const horiz = Math.sin(polar) * baseDist;
    const vert = Math.cos(polar) * baseDist;

    this.camera.position.set(
      this.center.x - Math.sin(this.userOrbit) * horiz,
      vert,
      this.center.z + Math.cos(this.userOrbit) * horiz
    );
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.center);

    this.renderer.render(this.scene, this.camera);
  }
}

// =============================================================================
// Procedural Architectural Textures (stone, crimson carpet, wood, slate, plaster)
// =============================================================================
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function floorTexture(kind) {
  const [c, g] = makeCanvas(256, 256);
  if (kind === 'carpet') {
    // Rich museum crimson carpet (matches the red sanctuary/gallery floor in the reference!)
    g.fillStyle = '#8b1111';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4500; i++) {
      g.fillStyle = Math.random() > 0.5 ? 'rgba(180,35,35,0.28)' : 'rgba(60,5,5,0.28)';
      g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    g.strokeStyle = 'rgba(220, 175, 110, 0.14)';
    g.lineWidth = 1;
    for (let i = 0; i < 256; i += 32) {
      g.strokeRect(i + 4, i + 4, 24, 24);
    }
  } else if (kind === 'wood') {
    g.fillStyle = '#bfa07a';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) {
      g.fillStyle = y % 32 ? 'rgba(140,100,60,0.16)' : 'rgba(235,215,185,0.14)';
      g.fillRect(0, y, 256, 15);
      g.fillStyle = 'rgba(80,55,30,0.22)';
      g.fillRect(0, y, 256, 1);
    }
  } else if (kind === 'slate') {
    g.fillStyle = '#b4aba0';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5000; i++) {
      g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(60,55,50,0.14)';
      g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    g.strokeStyle = 'rgba(70,65,60,0.18)';
    for (let i = 0; i < 256; i += 32) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
    }
  } else {
    // Warm speckled travertine stone (matches the main hall floor in the reference image!)
    g.fillStyle = '#c2b29b';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6500; i++) {
      g.fillStyle = Math.random() > 0.5 ? 'rgba(255,248,235,0.22)' : 'rgba(110,92,72,0.22)';
      g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  return t;
}

function plasterTexture() {
  const [c, g] = makeCanvas(128, 128);
  g.fillStyle = '#f2f0ec';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2000; i++) {
    g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(160,155,148,0.2)';
    g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  return t;
}

function infoBadgeTexture() {
  const [c, g] = makeCanvas(128, 128);
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(64, 64, 58, 0, TAU); g.fill();
  g.fillStyle = '#111111';
  g.beginPath(); g.arc(64, 64, 49, 0, TAU); g.fill();
  g.fillStyle = '#ffffff';
  g.font = 'italic bold 74px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('i', 64, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function textSprite(text) {
  const font = '600 34px Inter, system-ui, sans-serif';
  const [, mg] = makeCanvas(8, 8);
  mg.font = font;
  const w = Math.ceil(mg.measureText(text).width) + 34;
  const [c, g] = makeCanvas(w, 56);
  g.fillStyle = 'rgba(15, 23, 42, 0.9)';
  g.beginPath(); g.roundRect(2, 2, w - 4, 52, 14); g.fill();
  g.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  g.lineWidth = 2;
  g.stroke();
  g.font = font;
  g.fillStyle = '#ffffff';
  g.textBaseline = 'middle';
  g.fillText(text, 17, 30);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, depthTest: false }));
  const height = 1.75;
  s.scale.set((height * w) / 56, height, 1);
  s.renderOrder = 20;
  return s;
}
