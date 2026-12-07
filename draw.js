// Drawing the building site on a canvas: sky, ground, water, the parts, the truck and the effects.
// Parts are drawn in code (crisp at any size, the same shape the physics uses); animals and the bird
// are Shipholm illustrations.
import { PARTS, archSegments, localShapes, ends } from './parts.js';

export const IMG = {};
for (const id of ['igelkott', 'kanin', 'ekorre', 'fagel', 'fagelbo']) {
  if (typeof Image === 'undefined') break;
  const im = new Image();
  im.src = `bilder/${id}.svg`;
  IMG[id] = im;
}

const C = {
  ink: '#3a2a1c', wood: '#dca15a', woodDark: '#b97c3b', woodLight: '#f0c27f',
  crate: '#e8b866', crateDark: '#b07a35', stone: '#bdb5a7', stoneDark: '#8c8476',
  roof: '#d4543f', roofDark: '#a63a2a', tire: '#33343d', rim: '#d9dde2', bolt: '#ffcc33',
  earth: '#9a6a43', earthDark: '#7d5435', grass: '#7cc45a', grassDark: '#5aa23c', water: '#4ea7e0', waterDark: '#2f86c4',
};

function path(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
}

// ---- one part, drawn around its reference point (the caller has translated and rotated) ----
export function drawPartLocal(ctx, type, o = {}) {
  const d = PARTS[type];
  const lw = o.lw || 2.6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = lw;
  ctx.strokeStyle = C.ink;
  if (o.ghost) {
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (const s of localShapes(type)) {
      if (s.circle) { ctx.beginPath(); ctx.arc(0, 0, s.circle, 0, Math.PI * 2); } else path(ctx, s.poly);
      ctx.fill(); ctx.stroke();
    }
    ctx.setLineDash([]);
    return;
  }
  switch (type) {
    case 'plank-s': case 'plank-l': {
      const w = d.w, h = d.h;
      roundRect(ctx, -w / 2, -h / 2, w, h, 4);
      ctx.fillStyle = C.wood; ctx.fill();
      ctx.save(); ctx.clip();
      ctx.strokeStyle = C.woodDark; ctx.lineWidth = 1.4;
      for (const [y, x0, x1] of [[-3, -w / 2 + 10, w / 2 - 30], [3, -w / 2 + 34, w / 2 - 8]]) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); }
      ctx.fillStyle = C.woodLight; ctx.fillRect(-w / 2, -h / 2, w, 3);
      ctx.restore();
      roundRect(ctx, -w / 2, -h / 2, w, h, 4); ctx.lineWidth = lw; ctx.strokeStyle = C.ink; ctx.stroke();
      ctx.fillStyle = C.ink;
      for (const x of [-w / 2 + 7, w / 2 - 7]) { ctx.beginPath(); ctx.arc(x, 0, 1.8, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'block': {
      const s = d.w;
      roundRect(ctx, -s / 2, -s / 2, s, s, 5);
      ctx.fillStyle = C.crate; ctx.fill();
      ctx.save(); ctx.clip();
      ctx.strokeStyle = C.crateDark; ctx.lineWidth = 2.2;
      ctx.strokeRect(-s / 2 + 6, -s / 2 + 6, s - 12, s - 12);
      ctx.beginPath(); ctx.moveTo(-s / 2 + 6, s / 2 - 6); ctx.lineTo(s / 2 - 6, -s / 2 + 6); ctx.stroke();
      ctx.restore();
      roundRect(ctx, -s / 2, -s / 2, s, s, 5); ctx.lineWidth = lw; ctx.strokeStyle = C.ink; ctx.stroke();
      break;
    }
    case 'tri': case 'roof': {
      path(ctx, d.pts);
      ctx.fillStyle = type === 'roof' ? C.roof : C.woodLight; ctx.fill();
      ctx.save(); ctx.clip();
      ctx.strokeStyle = type === 'roof' ? C.roofDark : C.woodDark; ctx.lineWidth = 1.6;
      if (type === 'roof') for (let y = -30; y < 24; y += 12) { ctx.beginPath(); ctx.moveTo(-110, y); ctx.lineTo(110, y); ctx.stroke(); }
      else { ctx.beginPath(); ctx.moveTo(-24, 14); ctx.lineTo(0, -26); ctx.lineTo(24, 14); ctx.closePath(); ctx.stroke(); }
      ctx.restore();
      path(ctx, d.pts); ctx.lineWidth = lw; ctx.strokeStyle = C.ink; ctx.stroke();
      break;
    }
    case 'arch': {
      for (const seg of archSegments(d)) {
        path(ctx, seg); ctx.fillStyle = C.stone; ctx.fill();
        ctx.strokeStyle = C.stoneDark; ctx.lineWidth = 1.6; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(0, 0, d.R, Math.PI, 0); ctx.arc(0, 0, d.r, 0, Math.PI, true); ctx.closePath();
      ctx.lineWidth = lw; ctx.strokeStyle = C.ink; ctx.stroke();
      break;
    }
    case 'wheel': {
      ctx.beginPath(); ctx.arc(0, 0, d.r, 0, Math.PI * 2); ctx.fillStyle = C.tire; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, d.r * 0.62, 0, Math.PI * 2); ctx.fillStyle = C.rim; ctx.fill();
      ctx.strokeStyle = '#8b9098'; ctx.lineWidth = 2.4;
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * d.r * 0.6, Math.sin(a) * d.r * 0.6); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fillStyle = '#6b7079'; ctx.fill();
      break;
    }
    case 'bolt': drawBolt(ctx, 0, 0, o.state || 'holds'); break;
    case 'rope': drawRope(ctx, [[-d.len / 2, 0], [-d.len / 4, 8], [0, 10], [d.len / 4, 8], [d.len / 2, 0]]); drawRopeEnds(ctx, [-d.len / 2, 0], [d.len / 2, 0]); break;
    case 'spring': drawSpring(ctx, -d.len / 2, d.len / 2); break;
    case 'flag': {
      ctx.fillStyle = '#7b5b3a'; roundRect(ctx, -3, -40, 6, 80, 3); ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
      const wave = Math.sin((o.t || 0) * 5) * 3;
      ctx.beginPath(); ctx.moveTo(3, -38); ctx.quadraticCurveTo(20, -36 + wave, 36, -28); ctx.quadraticCurveTo(20, -22 - wave, 3, -16); ctx.closePath();
      ctx.fillStyle = '#e8463a'; ctx.fill(); ctx.lineWidth = 2.2; ctx.strokeStyle = C.ink; ctx.stroke();
      break;
    }
    case 'window': {
      roundRect(ctx, -20, -20, 40, 40, 4); ctx.fillStyle = '#a9dcf7'; ctx.fill(); ctx.lineWidth = 3.5; ctx.strokeStyle = '#7b5b3a'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(0, 20); ctx.moveTo(-20, 0); ctx.lineTo(20, 0); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(-15, -15, 8, 4);
      break;
    }
    case 'igelkott': case 'kanin': case 'ekorre': {
      const im = IMG[type];
      const s = Math.max(d.w, d.h) * 1.45;
      if (o.wet) { ctx.fillStyle = 'rgba(78,167,224,0.35)'; ctx.beginPath(); ctx.ellipse(0, 0, d.w * 0.7, d.h * 0.7, 0, 0, Math.PI * 2); ctx.fill(); }
      if (im && im.complete && im.naturalWidth) ctx.drawImage(im, -s / 2, d.h / 2 - s * 0.88, s, s);
      else { ctx.fillStyle = '#9b7b5b'; ctx.beginPath(); ctx.ellipse(0, 0, d.w / 2, d.h / 2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      break;
    }
  }
}

export function drawBolt(ctx, x, y, state = 'holds', r = 11) {
  ctx.save();
  ctx.translate(x, y);
  if (state === 'holds') { ctx.beginPath(); ctx.arc(0, 0, r + 5, 0, Math.PI * 2); ctx.fillStyle = 'rgba(70,200,90,0.45)'; ctx.fill(); }
  ctx.beginPath();
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  ctx.closePath();
  ctx.fillStyle = state === 'loose' ? '#d8d2c0' : C.bolt; ctx.fill();
  ctx.lineWidth = 2.4; ctx.strokeStyle = C.ink; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-r * 0.5, 0); ctx.lineTo(r * 0.5, 0); ctx.moveTo(0, -r * 0.5); ctx.lineTo(0, r * 0.5); ctx.lineWidth = 2.4; ctx.stroke();
  ctx.restore();
}

export function drawRope(ctx, pts) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.lineWidth = 7; ctx.strokeStyle = C.ink; ctx.stroke();
  ctx.lineWidth = 4; ctx.strokeStyle = '#c9a36a'; ctx.stroke();
  ctx.setLineDash([3, 4]); ctx.lineWidth = 4; ctx.strokeStyle = '#a07a45'; ctx.stroke(); ctx.setLineDash([]);
}
function drawRopeEnds(ctx, a, b) {
  for (const [x, y] of [a, b]) { ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fillStyle = '#c9a36a'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = C.ink; ctx.stroke(); }
}
export function drawSpring(ctx, x0, x1) {
  const n = 9, len = x1 - x0;
  ctx.beginPath(); ctx.moveTo(x0, 0);
  for (let i = 1; i < n; i++) ctx.lineTo(x0 + (len * i) / n, i % 2 ? -10 : 10);
  ctx.lineTo(x1, 0);
  ctx.lineWidth = 6; ctx.strokeStyle = C.ink; ctx.stroke();
  ctx.lineWidth = 3; ctx.strokeStyle = '#9fb3c4'; ctx.stroke();
  for (const x of [x0, x1]) { roundRect(ctx, x - 5, -13, 10, 26, 3); ctx.fillStyle = '#7a8a99'; ctx.fill(); ctx.lineWidth = 2.2; ctx.strokeStyle = C.ink; ctx.stroke(); }
}

// highlight around a part: selected (blue), broken (orange, pulsing)
export function drawOutline(ctx, type, color, width) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color; ctx.lineWidth = width;
  for (const s of localShapes(type)) {
    if (s.circle) { ctx.beginPath(); ctx.arc(0, 0, s.circle + 2, 0, Math.PI * 2); } else path(ctx, s.poly);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPart(ctx, p, o = {}) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.a || 0);
  if (o.glow) drawOutline(ctx, p.type, `rgba(255,140,30,${0.55 + 0.45 * Math.sin((o.t || 0) * 8)})`, 12);
  if (o.selected) drawOutline(ctx, p.type, 'rgba(40,120,255,0.55)', 10);
  if (p.type === 'bolt') { ctx.rotate(-(p.a || 0)); drawBolt(ctx, 0, 0, o.state); }
  else drawPartLocal(ctx, p.type, o);
  if (o.locked) { ctx.rotate(-(p.a || 0)); }
  ctx.restore();
}

// ---- the truck ----
export function drawTruck(ctx, x, y, a, wheelA = 0, wheels = null) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(a);
  // cargo box
  roundRect(ctx, -50, -35, 56, 28, 4); ctx.fillStyle = '#f2b632'; ctx.fill(); ctx.lineWidth = 2.6; ctx.strokeStyle = C.ink; ctx.stroke();
  ctx.strokeStyle = '#c98d12'; ctx.lineWidth = 2; for (const lx of [-36, -22, -8]) { ctx.beginPath(); ctx.moveTo(lx, -31); ctx.lineTo(lx, -11); ctx.stroke(); }
  // cab
  ctx.beginPath(); ctx.moveTo(10, -8); ctx.lineTo(10, -38); ctx.lineTo(36, -38); ctx.lineTo(50, -20); ctx.lineTo(50, -8); ctx.closePath();
  ctx.fillStyle = '#f7d046'; ctx.fill(); ctx.lineWidth = 2.6; ctx.strokeStyle = C.ink; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(17, -33); ctx.lineTo(34, -33); ctx.lineTo(44, -21); ctx.lineTo(17, -21); ctx.closePath(); ctx.fillStyle = '#a9dcf7'; ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
  // chassis
  roundRect(ctx, -52, -10, 104, 20, 6); ctx.fillStyle = '#e8892b'; ctx.fill(); ctx.lineWidth = 2.6; ctx.stroke();
  ctx.fillStyle = '#fff4b0'; ctx.beginPath(); ctx.arc(48, -2, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  const ws = wheels || [-34, 34].map((dx) => { const [rx, ry] = [Math.cos(a) * dx - Math.sin(a) * 14, Math.sin(a) * dx + Math.cos(a) * 14]; return [x + rx, y + ry, wheelA]; });
  for (const [wx, wy, wa] of ws) {
    ctx.save(); ctx.translate(wx, wy); ctx.rotate(wa);
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fillStyle = C.tire; ctx.fill(); ctx.lineWidth = 2.4; ctx.strokeStyle = C.ink; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fillStyle = C.rim; ctx.fill();
    ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.strokeStyle = '#8b9098'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }
}

// ---- the site: sky, hills, ground, water and what the mission needs ----
function cloud(ctx, x, y, s, color = '#ffffff') {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 22 * s, 0, Math.PI * 2); ctx.arc(x + 26 * s, y - 10 * s, 26 * s, 0, Math.PI * 2);
  ctx.arc(x + 54 * s, y, 20 * s, 0, Math.PI * 2); ctx.rect(x, y - 4 * s, 54 * s, 24 * s);
  ctx.fill();
}

export function drawSky(ctx, view, t, rainy) {
  const { w, h } = view;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, rainy ? '#9fb3c8' : '#8fd0f5'); g.addColorStop(1, rainy ? '#d6dee6' : '#e5f6ff');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

const big = (pts) => pts.map(([x, y]) => [x <= 0 ? -4000 : x >= 1000 ? 5000 : x, y >= 700 ? 4000 : y]);

export function drawBackdrop(ctx, level, t, rainy) {
  // sun and drifting clouds (world space, behind everything)
  if (!rainy) {
    ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(860, 90, 42, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + t * 0.2; ctx.beginPath(); ctx.moveTo(860 + Math.cos(a) * 54, 90 + Math.sin(a) * 54); ctx.lineTo(860 + Math.cos(a) * 68, 90 + Math.sin(a) * 68); ctx.stroke(); }
  }
  const drift = (t * 8) % 1400;
  for (const [x, y, s] of [[120, 110, 1], [520, 70, 0.8], [980, 150, 0.9]]) cloud(ctx, ((x + drift) % 1400) - 200, y, s, rainy ? '#eef1f4' : '#ffffff');
  // far hills
  const hg = ctx.createLinearGradient(0, 430, 0, 720);
  hg.addColorStop(0, rainy ? '#a9c2a0' : '#b6e0a0'); hg.addColorStop(1, rainy ? '#cfdbd0' : '#dcefd2');
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.moveTo(-4000, 520);
  for (let x = -400; x <= 1400; x += 100) ctx.lineTo(x, 470 + Math.sin(x * 0.011) * 40);
  ctx.lineTo(5000, 520); ctx.lineTo(5000, 4000); ctx.lineTo(-4000, 4000); ctx.closePath(); ctx.fill();
  void level;
}

export function drawGround(ctx, level, t) {
  const water = level.water;
  if (water) {
    ctx.fillStyle = C.water;
    ctx.beginPath();
    ctx.moveTo(water.x0 - 2, water.y);
    for (let x = water.x0; x <= water.x1; x += 10) ctx.lineTo(x, water.y + Math.sin(x * 0.05 + t * 2.4) * 3);
    ctx.lineTo(water.x1 + 2, water.y); ctx.lineTo(water.x1 + 2, 4000); ctx.lineTo(water.x0 - 2, 4000); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const x = water.x0 + 20 + (((i * 97 + t * 30) % (water.x1 - water.x0 - 40)));
      ctx.beginPath(); ctx.moveTo(x, water.y + 22 + i * 14); ctx.lineTo(x + 22, water.y + 22 + i * 14); ctx.stroke();
    }
  }
  for (const pts of level.ground) {
    const P = big(pts);
    path(ctx, P); ctx.fillStyle = C.earth; ctx.fill();
    ctx.save(); path(ctx, P); ctx.clip();
    ctx.fillStyle = C.earthDark;
    for (let i = 0; i < 40; i++) { const x = (i * 137) % 1100 - 50, y = 600 + ((i * 71) % 300); ctx.beginPath(); ctx.ellipse(x, y, 7, 4, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    // grass on the edges that face up
    ctx.lineCap = 'round';
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      if (b[0] <= a[0]) continue; // top edges run left to right
      if (Math.abs(b[1] - a[1]) > (b[0] - a[0]) * 1.2) continue;
      ctx.beginPath(); ctx.moveTo(a[0], a[1] + 4); ctx.lineTo(b[0], b[1] + 4); ctx.lineWidth = 14; ctx.strokeStyle = C.grassDark; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(a[0], a[1] + 1); ctx.lineTo(b[0], b[1] + 1); ctx.lineWidth = 9; ctx.strokeStyle = C.grass; ctx.stroke();
    }
    path(ctx, P); ctx.lineWidth = 2.6; ctx.strokeStyle = C.ink; ctx.stroke();
  }
}

export function drawCheckFlag(ctx, x, y, t) {
  ctx.fillStyle = '#6b5236'; roundRect(ctx, x - 3, y - 96, 6, 96, 3); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = C.ink; ctx.stroke();
  const wave = Math.sin(t * 4) * 3;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    ctx.fillStyle = (r + c) % 2 ? '#222' : '#fff';
    ctx.fillRect(x + 3 + c * 11, y - 94 + r * 11 + (c % 2 ? wave * 0.3 : 0), 11, 11);
  }
  ctx.strokeRect(x + 3, y - 94, 44, 33);
}

// what the mission shows before the test: the goal line, the flag, the cloud of rain, the zone
export function drawMissionMarks(ctx, level, t, state = {}) {
  const tst = level.test || {};
  if (level.mission === 'tower') {
    const y = tst.goalY;
    ctx.save();
    ctx.setLineDash([14, 10]); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.moveTo(150, y); ctx.lineTo(850, y); ctx.stroke(); ctx.setLineDash([]);
    cloud(ctx, 720, y - 18, 1.15);
    const nest = IMG.fagelbo, bird = IMG.fagel;
    if (!state.won) {
      if (nest?.complete && nest.naturalWidth) ctx.drawImage(nest, 728, y - 56, 66, 44);
      if (bird?.complete && bird.naturalWidth) ctx.drawImage(bird, 790 + Math.sin(t * 2) * 10, y - 120 + Math.sin(t * 3) * 8, 56, 56);
    }
    ctx.restore();
  }
  if (level.mission === 'vehicle') {
    const fx = tst.finishX;
    const gy = groundAt(level, fx);
    drawCheckFlag(ctx, fx, gy, t);
  }
  if (level.mission === 'bridge') {
    const gx = tst.goalX - 20;
    drawCheckFlag(ctx, gx, groundAt(level, gx), t);
  }
  if (level.mission === 'house' && !state.testing) {
    const r = tst.rain;
    for (let x = r.x0 + 20; x < r.x1 - 40; x += 120) cloud(ctx, x, 70 + Math.sin(x) * 10, 1, '#c9d3dc');
    ctx.strokeStyle = 'rgba(70,140,210,0.7)'; ctx.lineWidth = 3;
    for (let i = 0; i < 10; i++) { const x = r.x0 + 30 + i * ((r.x1 - r.x0 - 60) / 9), y = 110 + ((t * 60 + i * 23) % 50); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r.vx || 0) * 0.8, y + 12); ctx.stroke(); }
  }
}

export function drawZone(ctx, zone) {
  if (!zone) return;
  ctx.save();
  ctx.setLineDash([10, 8]); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  roundRect(ctx, zone[0], zone[1], zone[2] - zone[0], zone[3] - zone[1], 14); ctx.stroke();
  ctx.restore();
}

export function groundAt(level, x) {
  let best = 4000;
  for (const pts of level.ground) {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if (b[0] <= a[0] || x < a[0] || x > b[0]) continue;
      const y = a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
      best = Math.min(best, y);
    }
  }
  return best;
}

// a part's world drawing from a physics body
export function bodyPose(body) {
  const r = body.plugin.ref, c = Math.cos(body.angle), s = Math.sin(body.angle);
  return { x: body.position.x + r.x * c - r.y * s, y: body.position.y + r.x * s + r.y * c, a: body.angle };
}

export { C, cloud, ends };
