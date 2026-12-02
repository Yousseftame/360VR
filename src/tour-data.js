/**
 * TOUR DATA — turns the SITE layout into what the viewer and the mini-map need.
 *
 * Two coordinate systems:
 *  - photo degrees: yaw 0 = centre of the panorama image
 *  - world heading: 0 = north on the floor plan, clockwise
 *
 * world heading = photo yaw + pan   (pan = compass heading of the photo centre)
 */
import { SITE } from './site.js';

const PANOS = '/panos/';
const DEG = Math.PI / 180;

/** Wraps any angle in degrees to -180..180 */
const wrap = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180;

/** Compass bearing in degrees (0 = north, clockwise) from a to b on the floor plan */
const bearing = (a, b) => Math.atan2(b.x - a.x, b.y - a.y) / DEG;

export const TOUR = {
  title: SITE.title,
  subtitle: SITE.subtitle,
  startNodeId: SITE.startNodeId,
  credits: SITE.credits,
};

/** Handles both full 2:1 panoramas and vertically cropped ones. */
function autoPanoData(img) {
  const fullWidth = img.width;
  const fullHeight = Math.round(img.width / 2);
  return {
    fullWidth,
    fullHeight,
    croppedWidth: img.width,
    croppedHeight: img.height,
    croppedX: 0,
    croppedY: img.height >= fullHeight - 6 ? 0 : Math.round((fullHeight - img.height) / 2),
  };
}

const byId = new Map(SITE.nodes.map((n) => [n.id, n]));
const linkTo = (l) => (typeof l === 'string' ? l : l.to);

/**
 * Photo orientation:
 *  - `pan` given (rendered tours, or measured with a compass on capture day): use it
 *  - links with a hand-placed photo `yaw`: pick the rotation that best lines up the
 *    doorways with the floor plan (circular mean)
 *  - otherwise 0 (photo centre faces north)
 */
function photoPan(node) {
  if (typeof node.pan === 'number') return node.pan;
  const manual = node.links.filter((l) => typeof l === 'object' && typeof l.yaw === 'number');
  if (!manual.length) return 0;
  let sx = 0;
  let sy = 0;
  manual.forEach((l) => {
    const diff = (bearing(node, byId.get(l.to)) - l.yaw) * DEG;
    sx += Math.cos(diff);
    sy += Math.sin(diff);
  });
  return Math.atan2(sy, sx) / DEG;
}

const PAN = new Map(SITE.nodes.map((n) => [n.id, photoPan(n)]));
const EYE = SITE.model?.eyeHeight ?? 1.6;
const floorZ = (n) => n.z ?? SITE.model?.floorZ ?? 0;
const eyeZ = (n) => floorZ(n) + EYE;

/**
 * Navigation rings drawn flat on the floor of the photo, toward each linked
 * viewpoint. Far targets are drawn at most RING_MAX_DIST away (same direction)
 * so they never shrink to a dot on the horizon; stair targets sit on the steps.
 */
const RING_MIN_DIST = 2.6; // never right under the visitor's feet
const RING_MAX_DIST = 6; // far targets: same direction, at a comfortable distance
const RING_SCALE = 280; // marker px ≈ RING_SCALE / distance (m)
function floorRings(n) {
  return n.links.map((l) => {
    const to = byId.get(linkTo(l));
    const real = Math.hypot(to.x - n.x, to.y - n.y);
    const d = Math.min(Math.max(real, RING_MIN_DIST), RING_MAX_DIST);
    // height of the target's floor relative to the eye, scaled with the clamp
    const dz = (floorZ(to) - floorZ(n)) * (d / Math.max(real, 0.01)) - EYE;
    const dist3d = Math.hypot(d, dz);
    const yaw = typeof l === 'object' && typeof l.yaw === 'number' ? l.yaw + PAN.get(n.id) : bearing(n, to);
    return {
      to: to.id,
      name: to.name,
      yaw: wrap(yaw) * DEG,
      pitch: Math.atan2(dz, d),
      // a little smaller when further away, within a calm, readable range
      size: Math.min(92, Math.max(56, Math.round(RING_SCALE / dist3d))),
    };
  });
}

export const NODES = SITE.nodes.map((n) => {
  const pan = PAN.get(n.id);
  return {
    ...n,
    pan,
    // PSV rotates the sphere the opposite way, so a photo facing `pan` needs -pan
    sphereCorrection: { pan: -pan * DEG },
    panoData: autoPanoData,
    panorama: `${PANOS}${n.file || n.id}.jpg`,
    thumbnail: `${PANOS}${n.file || n.id}-thumb.jpg`,
    rings: floorRings(n),
    links: n.links.map((l) => {
      const to = linkTo(l);
      // hand-placed doorway yaw (photos) or the exact direction of the target (renders)
      const world = typeof l === 'object' && typeof l.yaw === 'number' ? l.yaw + pan : bearing(n, byId.get(to));
      return { nodeId: to, position: { yaw: wrap(world) * DEG, pitch: 0 } };
    }),
  };
});

/**
 * Points of interest. With x/y/z they are aimed exactly at that 3D point from the
 * viewpoint's camera; with photo `yaw`/`pitch` they are placed by hand.
 */
export const POIS = SITE.pois.map((p) => {
  const node = byId.get(p.node);
  let heading;
  let pitch;
  let x = p.x;
  let y = p.y;
  if (typeof p.x === 'number') {
    heading = bearing(node, p);
    const dist = Math.hypot(p.x - node.x, p.y - node.y);
    pitch = Math.atan2((p.z ?? eyeZ(node)) - eyeZ(node), dist) / DEG;
  } else {
    heading = wrap(p.yaw + PAN.get(p.node));
    pitch = p.pitch || 0;
    const d = p.mapDistance ?? 3.5;
    x = node.x + Math.sin(heading * DEG) * d;
    y = node.y + Math.cos(heading * DEG) * d;
  }
  return { ...p, x, y, heading, position: { yaw: wrap(heading) * DEG, pitch: pitch * DEG } };
});
