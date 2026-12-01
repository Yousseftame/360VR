/**
 * TOUR DATA — Birla Industrial & Technological Museum (13 real-life 360° galleries)
 */
import { SITE } from './site.js';
import { metersToGps } from './geo.js';

const PANOS = '/panos/';

export const TOUR = {
  title: SITE.title,
  subtitle: SITE.subtitle,
  startNodeId: SITE.startNodeId,
  origin: SITE.origin,
};

const toGps = (x, y, z = 0) => metersToGps(x, y, SITE.origin, z);

/**
 * Automatically handles both full 2:1 (360x180) and slightly cropped vertical
 * panoramas so there is zero vertical stretching or black polar caps.
 */
function autoPanoData(img) {
  const fullWidth = img.width;
  const fullHeight = Math.round(img.width / 2);
  if (img.height >= fullHeight - 6) {
    return {
      fullWidth,
      fullHeight,
      croppedWidth: img.width,
      croppedHeight: img.height,
      croppedX: 0,
      croppedY: 0,
    };
  }
  return {
    fullWidth,
    fullHeight,
    croppedWidth: img.width,
    croppedHeight: img.height,
    croppedX: 0,
    croppedY: Math.round((fullHeight - img.height) / 2),
  };
}

export const NODES = SITE.nodes.map((n) => ({
  ...n,
  gps: n.gps || toGps(n.x, n.y, SITE.cameraHeight),
  sphereCorrection: { pan: n.pan || 0 },
  panoData: autoPanoData,
  panorama: `${PANOS}${n.file}.jpg`,
  thumbnail: `${PANOS}${n.file}-thumb.jpg`,
}));

export const POIS = SITE.pois.map((p) => ({
  ...p,
  gps: p.gps || toGps(p.x, p.y, p.z),
  groundGps: p.groundGps || toGps(p.x, p.y, 0),
}));
