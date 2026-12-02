// Checks which pairs of camera spots can "see / walk" to each other without
// crossing a wall, glass pane, bench or the pool. Prints candidate links.
import fs from 'node:fs';
const nodes = JSON.parse(fs.readFileSync(new URL('./nodes.json', import.meta.url)));
const walls = JSON.parse(fs.readFileSync(new URL('./walls.json', import.meta.url)));
const rect = (x1, y1, x2, y2, name) => ({ name, pts: [[x1, y1], [x2, y1], [x2, y2], [x1, y2]] });
const obstacles = [
  ...walls,
  rect(-25.2, -10.9, -4.5, -1.6, 'big pool'),
  rect(-18.1, 2.8, -2.2, 3.5, 'bench'),
];
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const segX = (p1, p2, q1, q2) => {
  const d1 = cross(q1, q2, p1), d2 = cross(q1, q2, p2), d3 = cross(p1, p2, q1), d4 = cross(p1, p2, q2);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
};
const inside = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c; } return c; };
const blocked = (a, b) => {
  for (const o of obstacles) {
    const P = o.pts;
    for (let i = 0; i < P.length; i++) if (segX(a, b, P[i], P[(i + 1) % P.length])) return o.name;
    if (inside(a, P) || inside(b, P)) return o.name + ' (inside)';
  }
  return null;
};
for (const n of nodes) { const hit = obstacles.find((o) => inside([n.x, n.y], o.pts)); if (hit) console.log('NODE INSIDE', n.id, hit.name); }
const want = process.argv[2] ? JSON.parse(process.argv[2]) : null;
if (want) {
  for (const [a, b] of want) {
    const A = nodes.find((n) => n.id === a), B = nodes.find((n) => n.id === b);
    const d = Math.hypot(A.x - B.x, A.y - B.y).toFixed(1);
    console.log(`${a}-${b} ${d}m ${blocked([A.x, A.y], [B.x, B.y]) || 'OK'}`);
  }
} else {
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const A = nodes[i], B = nodes[j]; const d = Math.hypot(A.x - B.x, A.y - B.y);
    if (d < 16 && !blocked([A.x, A.y], [B.x, B.y])) console.log(`clear ${A.id}-${B.id} ${d.toFixed(1)}m`);
  }
}
