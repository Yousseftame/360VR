/**
 * Small geo helpers.
 * The mini-map works in local meters:  x = east,  z = -north  (three.js style, north = -Z).
 */

const EARTH_RADIUS = 6371e3;
const DEG = Math.PI / 180;

/** GPS [lon, lat] -> local meters { x: east, y: north } relative to `origin` */
export function gpsToMeters(gps, origin) {
  const x = (gps[0] - origin[0]) * DEG * EARTH_RADIUS * Math.cos(origin[1] * DEG);
  const y = (gps[1] - origin[1]) * DEG * EARTH_RADIUS;
  return { x, y };
}

/**
 * Local meters -> GPS. Use this for INDOOR tours: measure where each photo
 * was taken on your floor plan (in meters) and convert it to "fake" GPS so the
 * virtual-tour plugin can compute arrow directions automatically.
 *
 *   const ORIGIN = [0, 0];                  // any reference point
 *   gps: metersToGps(4.5, 12, ORIGIN, 1.6)  // 4.5 m east, 12 m north, camera 1.6 m high
 */
export function metersToGps(east, north, origin = [0, 0], altitude = 0) {
  const lon = origin[0] + east / (EARTH_RADIUS * Math.cos(origin[1] * DEG)) / DEG;
  const lat = origin[1] + north / EARTH_RADIUS / DEG;
  return [lon, lat, altitude];
}

/** 0..2π heading (clockwise from north) -> "NE 42°" */
export function headingLabel(rad) {
  const deg = ((rad / DEG) % 360 + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return `${dirs[Math.round(deg / 45) % 8]} ${Math.round(deg)}°`;
}
