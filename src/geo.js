/** Small direction helpers. */

const DEG = Math.PI / 180;

/** 0..2π heading (clockwise from north) -> "NE 42°" */
export function headingLabel(rad) {
  const deg = ((rad / DEG) % 360 + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return `${dirs[Math.round(deg / 45) % 8]} ${Math.round(deg)}°`;
}
