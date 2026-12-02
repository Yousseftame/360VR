import * as THREE from 'three';

/**
 * Builds a clean "architectural model" (one THREE.Group per floor) from the
 * simple layout description in site.js. Used by the mini-map when a tour has
 * no ready-made 3D model (e.g. real photos of a building with no CAD plans).
 *
 * Site coordinates: x = east, y = north, z = up  ->  three.js (x, z, -y)
 */

const WALL_H = 2.8; // walls are cut to dollhouse height so you can see in
const WALL_T = 0.6;

const PALETTE = {
  wall: { color: 0xf4efe6, roughness: 0.85 },
  stone: { color: 0xcfc6b8, roughness: 0.9 },
  stoneDark: { color: 0x6f665e, roughness: 0.6 },
  terracotta: { color: 0xd8b19c, roughness: 0.75 },
  marble: { color: 0xd3b0a6, roughness: 0.35 },
  parquet: { color: 0xdcc3a0, roughness: 0.6 },
  carpet: { color: 0xa9505e, roughness: 0.95 },
  carpetGrey: { color: 0xc3c8d6, roughness: 0.95 },
  wood: { color: 0x8a5632, roughness: 0.6 },
  table: { color: 0xf1ede6, roughness: 0.6 },
  balcony: { color: 0xf1ebe1, roughness: 0.8 },
  curtain: { color: 0x8e3a46, roughness: 0.9 },
  statue: { color: 0xfafaf7, roughness: 0.5 },
  pier: { color: 0xfbf8f2, roughness: 0.7 },
  glass: { color: 0xb9cdea, roughness: 0.05, opacity: 0.75 },
};

// One material set per floor, so each floor can fade on its own
const cache = new Map();
let currentFloor = 0;
function mat(name) {
  const key = currentFloor + ':' + name;
  if (cache.has(key)) return cache.get(key);
  const p = PALETTE[name] || PALETTE.wall;
  const m = new THREE.MeshStandardMaterial({
    color: p.color,
    roughness: p.roughness,
    metalness: 0,
    transparent: p.opacity !== undefined,
    opacity: p.opacity ?? 1,
  });
  m.userData.baseOpacity = m.opacity;
  m.userData.baseTransparent = m.transparent;
  cache.set(key, m);
  return m;
}

function box(x1, y1, x2, y2, z, h, material) {
  const w = Math.abs(x2 - x1);
  const d = Math.abs(y2 - y1);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(Math.max(w, 0.05), Math.max(h, 0.05), Math.max(d, 0.05)), material);
  mesh.position.set((x1 + x2) / 2, z + h / 2, -(y1 + y2) / 2);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function wallMesh(x1, y1, x2, y2, t, z, h, material) {
  const len = Math.hypot(x2 - x1, y2 - y1) + t;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, h, t), material);
  mesh.position.set((x1 + x2) / 2, z + h / 2, -(y1 + y2) / 2);
  mesh.rotation.y = Math.atan2(y2 - y1, x2 - x1);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** A straight flight of steps rising from (start edge) to (end edge) */
function steps(x1, y1, x2, y2, zFrom, rise, towardMinY, material) {
  const g = new THREE.Group();
  const n = 12;
  const run = Math.abs(y2 - y1) / n;
  for (let i = 0; i < n; i++) {
    const h = ((i + 1) / n) * rise;
    const ya = towardMinY ? y2 - i * run : y1 + i * run;
    const yb = towardMinY ? ya - run : ya + run;
    g.add(box(x1, Math.min(ya, yb), x2, Math.max(ya, yb), zFrom, h, material));
  }
  return g;
}

export function buildFloors(site) {
  const floors = new Map();
  const layout = site.layout || {};
  for (const fl of site.model.floors) {
    const spec = layout[fl.id];
    const g = new THREE.Group();
    g.name = `floor-${fl.id}`;
    if (!spec) { floors.set(fl.id, g); continue; }
    const z0 = fl.z;
    currentFloor = fl.id;

    (spec.slabs || []).forEach(([x1, y1, x2, y2, m]) => g.add(box(x1, y1, x2, y2, z0 - 0.3, 0.3, mat(m))));

    (spec.walls || []).forEach(([x1, y1, x2, y2, t = WALL_T]) => g.add(wallMesh(x1, y1, x2, y2, t, z0, WALL_H, mat('wall'))));

    (spec.windows || []).forEach(([x1, y1, x2, y2]) => {
      const w = wallMesh(x1, y1, x2, y2, WALL_T + 0.12, z0 + 0.9, WALL_H - 0.6, mat('glass'));
      w.castShadow = false;
      // pull the glass ends in so it sits inside the wall run
      w.scale.x = Math.max(0.2, (Math.hypot(x2 - x1, y2 - y1) - 0.2) / (Math.hypot(x2 - x1, y2 - y1) + WALL_T + 0.12));
      g.add(w);
    });

    (spec.piers || []).forEach(([x, y, s = 0.9]) => g.add(box(x - s / 2, y - s / 2, x + s / 2, y + s / 2, z0, WALL_H + 0.2, mat('pier'))));

    (spec.blocks || []).forEach(([x1, y1, x2, y2, h, m, zOff = 0]) => {
      if (m === 'stair') g.add(steps(x1, y1, x2, y2, z0 + zOff, h, false, mat('carpet')));
      else if (m === 'stairUp') g.add(steps(x1, y1, x2, y2, z0 + zOff, h, true, mat('carpet')));
      else g.add(box(x1, y1, x2, y2, z0 + zOff, h, mat(m)));
    });

    floors.set(fl.id, g);
  }
  return floors;
}
