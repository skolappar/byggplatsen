// The parts of the building site: their shape (shared by the editor, the physics and the drawing)
// and how the box shows them. World units: the site is 1000 × 700, y grows downwards.

export const PARTS = {
  'plank-s': { name: 'Kort bräda', kind: 'rect', w: 120, h: 16, mat: 'wood' },
  'plank-l': { name: 'Lång bräda', kind: 'rect', w: 240, h: 16, mat: 'wood' },
  block: { name: 'Kloss', kind: 'rect', w: 50, h: 50, mat: 'block' },
  tri: { name: 'Triangel', kind: 'poly', pts: [[-40, 70 / 3], [40, 70 / 3], [0, -140 / 3]], mat: 'wood' },
  roof: { name: 'Tak', kind: 'poly', pts: [[-100, 70 / 3], [100, 70 / 3], [0, -140 / 3]], mat: 'roof' },
  arch: { name: 'Båge', kind: 'arch', R: 180, r: 140, n: 9, mat: 'stone' },
  wheel: { name: 'Hjul', kind: 'circle', r: 30, mat: 'wheel' },
  rope: { name: 'Rep', kind: 'rope', len: 200 },
  spring: { name: 'Fjäder', kind: 'spring', len: 100 },
  bolt: { name: 'Bult', kind: 'bolt', r: 11 },
  flag: { name: 'Flagga', kind: 'decor', w: 10, h: 80, anchor: [0, 40] },
  window: { name: 'Fönster', kind: 'decor', w: 40, h: 40, anchor: [0, 0] },
  igelkott: { name: 'Igelkotten', kind: 'animal', w: 50, h: 40 },
  kanin: { name: 'Kaninen', kind: 'animal', w: 44, h: 46 },
  ekorre: { name: 'Ekorren', kind: 'animal', w: 44, h: 48 },
};

// The order of the box in free building
export const BOX_ORDER = ['plank-s', 'plank-l', 'block', 'tri', 'arch', 'roof', 'wheel', 'bolt', 'rope', 'spring', 'flag', 'window', 'igelkott', 'kanin', 'ekorre'];

const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

// The arch: n trapezoids along a half ring, centred on the middle of its base
export function archSegments(def) {
  const segs = [];
  for (let i = 0; i < def.n; i++) {
    const t0 = Math.PI - (i * Math.PI) / def.n, t1 = Math.PI - ((i + 1) * Math.PI) / def.n;
    segs.push([
      [def.R * Math.cos(t0), -def.R * Math.sin(t0)], [def.R * Math.cos(t1), -def.R * Math.sin(t1)],
      [def.r * Math.cos(t1), -def.r * Math.sin(t1)], [def.r * Math.cos(t0), -def.r * Math.sin(t0)],
    ]);
  }
  return segs;
}

// Local outline(s) of a part, around its reference point
export function localShapes(type) {
  const d = PARTS[type];
  switch (d.kind) {
    case 'rect': case 'decor': case 'animal':
      return [{ poly: [[-d.w / 2, -d.h / 2], [d.w / 2, -d.h / 2], [d.w / 2, d.h / 2], [-d.w / 2, d.h / 2]] }];
    case 'poly': return [{ poly: d.pts }];
    case 'arch': return archSegments(d).map((poly) => ({ poly }));
    case 'circle': return [{ circle: d.r }];
    case 'bolt': return [{ circle: d.r }];
    case 'rope': return [{ poly: [[-d.len / 2, -7], [d.len / 2, -7], [d.len / 2, 7], [-d.len / 2, 7]] }];
    case 'spring': return [{ poly: [[-d.len / 2, -12], [d.len / 2, -12], [d.len / 2, 12], [-d.len / 2, 12]] }];
  }
  return [];
}

// World outline(s) of a placed part {type, x, y, a}
export function worldShapes(p) {
  return localShapes(p.type).map((s) => s.circle
    ? { circle: s.circle, x: p.x, y: p.y }
    : { poly: s.poly.map(([x, y]) => { const [rx, ry] = rot(x, y, p.a || 0); return [p.x + rx, p.y + ry]; }) });
}

// The two ends of a rope or a spring
export function ends(p) {
  const L = PARTS[p.type].len / 2, c = Math.cos(p.a || 0), s = Math.sin(p.a || 0);
  return [[p.x - c * L, p.y - s * L], [p.x + c * L, p.y + s * L]];
}

function inPoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function segDist(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
// Distance from a point to a polygon's edge, 0 inside
export function polyDist(pts, x, y) {
  if (inPoly(pts, x, y)) return 0;
  let d = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) d = Math.min(d, segDist(x, y, pts[j], pts[i]));
  return d;
}
// Distance from a point to a placed part (0 inside)
export function partDist(p, x, y) {
  let d = Infinity;
  for (const s of worldShapes(p)) d = Math.min(d, s.circle ? Math.max(0, Math.hypot(x - s.x, y - s.y) - s.circle) : polyDist(s.poly, x, y));
  return d;
}
export function bounds(p) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of worldShapes(p)) {
    if (s.circle) { x0 = Math.min(x0, s.x - s.circle); x1 = Math.max(x1, s.x + s.circle); y0 = Math.min(y0, s.y - s.circle); y1 = Math.max(y1, s.y + s.circle); }
    else for (const [x, y] of s.poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  return { x0, y0, x1, y1 };
}
export { rot, inPoly };
