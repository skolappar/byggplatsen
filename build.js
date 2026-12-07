// The building screen: a canvas with the site, the box of parts, dragging, turning, bolting, undo,
// the bin – and the test, where the physics takes over and the site tests the build.
import { PARTS, BOX_ORDER, worldShapes, partDist, polyDist, bounds, ends, rot } from './parts.js';
import { createSim, STEP_MS } from './sim.js';
import {
  drawSky, drawBackdrop, drawGround, drawMissionMarks, drawZone, drawPart, drawPartLocal, drawTruck,
  drawRope, drawSpring, drawBolt, bodyPose, groundAt, cloud, IMG,
} from './draw.js';
import { sfx, startRain, stopRain } from './sound.js';

const $ = (id) => document.getElementById(id);
const SNAP = 5;
const MAX_PARTS = 40;
const ANGLE_STEP = Math.PI / 12; // 15°
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function createSite(hooks) {
  const cv = $('cv');
  const ctx = cv.getContext('2d');
  const S = {
    level: null, free: false, parts: [], nextId: 1, sel: null, undo: [], fails: 0, tests: 0,
    glow: new Set(), ghost: false, mode: 'build', sim: null, switches: { wind: false, shake: false, rain: false, truck: true },
    view: { w: 1, h: 1, dpr: 1, s: 1, z: 1, px: 0, py: 0, rect: [0, 0, 1000, 700] },
    fx: [], confetti: [], drag: null, pointers: new Map(), t0: performance.now(), running: false, speed: 1,
    frameTimes: [],
  };

  // ---------- view ----------
  function viewRect(level) {
    const narrow = S.view.w < 560;
    switch (level.mission) {
      case 'bridge': return narrow ? [30, 300, 970, 680] : [10, 230, 990, 690];
      case 'tower': return [150, Math.min(level.test.goalY - 110, 260), 850, 600];
      case 'vehicle': return narrow ? [0, 80, 1000, 620] : [0, 60, 1000, 640];
      case 'house': return [160, 40, 840, 600];
      default: return narrow ? [0, 160, 1000, 680] : [0, 40, 1000, 690];
    }
  }
  function resize() {
    const r = cv.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    S.view.w = Math.max(1, r.width); S.view.h = Math.max(1, r.height); S.view.dpr = dpr;
    cv.width = Math.round(S.view.w * dpr); cv.height = Math.round(S.view.h * dpr);
    cv.style.width = `${S.view.w}px`; cv.style.height = `${S.view.h}px`;
    if (S.level) S.view.rect = viewRect(S.level);
    fit();
  }
  function fit() {
    const [x0, y0, x1, y1] = S.view.rect;
    S.view.s0 = Math.min(S.view.w / (x1 - x0), S.view.h / (y1 - y0));
    S.view.s = S.view.s0 * S.view.z;
    S.view.cx = (x0 + x1) / 2; S.view.cy = (y0 + y1) / 2;
  }
  const toScreen = (x, y) => [(x - S.view.cx) * S.view.s + S.view.w / 2 + S.view.px, (y - S.view.cy) * S.view.s + S.view.h / 2 + S.view.py];
  const toWorld = (sx, sy) => [(sx - S.view.w / 2 - S.view.px) / S.view.s + S.view.cx, (sy - S.view.h / 2 - S.view.py) / S.view.s + S.view.cy];
  function clientToWorld(e) { const r = cv.getBoundingClientRect(); return toWorld(e.clientX - r.left, e.clientY - r.top); }

  // ---------- parts and the box ----------
  const childParts = () => S.parts.filter((p) => !p.fixed);
  function boxLeft(type) {
    if (S.free) return childParts().length >= MAX_PARTS ? 0 : Infinity;
    const have = S.level.box?.[type] || 0;
    const used = S.parts.filter((p) => p.type === type && p.fromBox).length;
    return have - used;
  }
  function paletteTypes() { return S.free ? BOX_ORDER : Object.keys(S.level.box || {}); }

  function renderPalette() {
    const pal = $('palette');
    pal.replaceChildren();
    const types = paletteTypes();
    pal.hidden = !types.length;
    for (const type of types) {
      const left = boxLeft(type);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'part-btn';
      b.dataset.type = type;
      b.disabled = left <= 0;
      b.setAttribute('aria-label', `${PARTS[type].name}${Number.isFinite(left) ? `, ${left} kvar` : ''}`);
      const c = document.createElement('canvas');
      c.width = 112; c.height = 112;
      const g = c.getContext('2d');
      g.translate(56, 56);
      const bb = bounds({ type, x: 0, y: 0, a: 0 });
      const size = Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0, 40);
      const k = type.startsWith('plank') ? 0.4 : Math.min(2.2, 96 / size);
      g.scale(k, k);
      g.translate(-(bb.x0 + bb.x1) / 2, -(bb.y0 + bb.y1) / 2);
      drawPartLocal(g, type, { lw: 2.6 / Math.max(k, 0.6) * 1.2, state: 'plain' });
      b.append(c);
      if (Number.isFinite(left)) { const n = document.createElement('span'); n.className = 'count'; n.textContent = String(Math.max(0, left)); b.append(n); }
      b.addEventListener('pointerdown', (e) => paletteDown(e, type));
      b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); addPartAt(type, null); } });
      pal.append(b);
    }
  }

  function snapshot() { return JSON.stringify({ parts: S.parts, nextId: S.nextId }); }
  function pushUndo() { S.undo.push(snapshot()); if (S.undo.length > 60) S.undo.shift(); $('undo').disabled = false; }
  function undo() {
    if (S.mode !== 'build' || !S.undo.length) return;
    const st = JSON.parse(S.undo.pop());
    S.parts = st.parts; S.nextId = st.nextId; S.sel = null;
    $('undo').disabled = !S.undo.length;
    sfx.click();
    changed();
  }
  function changed() { renderPalette(); hooks.onChange?.(); }

  // where a bolt holds: everything under it, and the ground
  function boltState(b) {
    let n = 0;
    for (const p of S.parts) if (p !== b && !['bolt', 'flag', 'window', 'rope', 'spring'].includes(p.type) && partDist(p, b.x, b.y) <= 3) n++;
    if (S.level.ground.some((g) => polyDist(g, b.x, b.y) <= 7)) n++;
    return n >= 2 ? 'holds' : 'loose';
  }

  // bolts find their place: the middle of a wheel, the end of a plank, a corner or the edge of a block
  function boltTargets() {
    const out = [];
    for (const p of S.parts) {
      const d = PARTS[p.type];
      if (p.type === 'wheel') out.push([p.x, p.y, 3]);
      else if (d.kind === 'rect' && p.type !== 'block') { for (const f of [-1, 0, 1]) { const [rx, ry] = rot(f * (d.w / 2 - 8), 0, p.a); out.push([p.x + rx, p.y + ry, 2]); } }
      else if (p.type === 'block') {
        for (const [lx, ly] of [[0, 25], [0, -25], [25, 0], [-25, 0], [0, 0]]) { const [rx, ry] = rot(lx, ly, p.a); out.push([p.x + rx, p.y + ry, 1]); }
      } else if (d.kind === 'poly') for (const [lx, ly] of d.pts) { const [rx, ry] = rot(lx * 0.8, ly * 0.8, p.a); out.push([p.x + rx, p.y + ry, 1]); }
    }
    return out;
  }
  function snapBolt(p) {
    p.x = Math.round(p.x); p.y = Math.round(p.y);
    // where it holds already, it stays; otherwise it looks for the nearest place where it holds
    const near = boltTargets().map(([x, y, w]) => [x, y, Math.hypot(x - p.x, y - p.y) - w]).filter((t) => t[2] < 20).sort((a, b) => a[2] - b[2]);
    if (near.length && near[0][2] < 3) { p.x = near[0][0]; p.y = near[0][1]; return; }
    if (boltState(p) === 'holds') return;
    const x0 = p.x, y0 = p.y;
    for (const [x, y] of near) { p.x = x; p.y = y; if (boltState(p) === 'holds') return; }
    p.x = x0; p.y = y0;
  }

  // polygons overlap? (separating axes, both convex)
  function polysOverlap(A, B) {
    for (const P of [A, B]) for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], nx = b[1] - a[1], ny = a[0] - b[0];
      let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
      for (const [x, y] of A) { const v = x * nx + y * ny; amin = Math.min(amin, v); amax = Math.max(amax, v); }
      for (const [x, y] of B) { const v = x * nx + y * ny; bmin = Math.min(bmin, v); bmax = Math.max(bmax, v); }
      const len = Math.hypot(nx, ny) || 1;
      if (amax <= bmin + 0.8 * len || bmax <= amin + 0.8 * len) return false;
    }
    return true;
  }
  const circlePoly = (x, y, r) => Array.from({ length: 12 }, (_, i) => [x + Math.cos((i / 12) * Math.PI * 2) * r, y + Math.sin((i / 12) * Math.PI * 2) * r]);
  const polysOf = (p) => worldShapes(p).map((s) => (s.circle ? circlePoly(s.x, s.y, s.circle) : s.poly));
  function hitsAnything(p) {
    const mine = polysOf(p);
    const others = S.level.ground.concat(S.parts.filter((q) => q !== p && !['bolt', 'rope', 'spring', 'flag', 'window'].includes(q.type)).flatMap(polysOf));
    return mine.some((a) => others.some((b) => polysOverlap(a, b)));
  }
  // a straight part let go just above something settles onto it, and lines up with a block under it
  function settle(p) {
    const d = PARTS[p.type];
    if (!['rect', 'poly', 'arch', 'animal'].includes(d.kind)) return;
    if (S.level.mission === 'vehicle' && !['animal'].includes(d.kind) && p.type !== 'block') return; // a vehicle's frame is built in the air, on its wheels
    const flat = Math.abs(Math.sin(p.a * 2)) < 0.01;
    if (!flat) return;
    if (hitsAnything(p)) {
      // put down a little into something: lift it out, so it rests on it instead
      const y0 = p.y;
      for (let k = 1; k <= 12; k++) { p.y = y0 - k; if (!hitsAnything(p)) return; }
      p.y = y0;
      return;
    }
    const y0 = p.y;
    for (let k = 0; k < 36; k++) {
      p.y += 1;
      if (hitsAnything(p)) { p.y -= 1; break; }
      if (k === 35) p.y = y0; // nothing close below: leave it where it was put
    }
    if (p.type === 'block') {
      const below = S.parts.find((q) => q !== p && q.type === 'block' && Math.abs(q.y - (p.y + 50)) < 2 && Math.abs(q.x - p.x) < 9);
      if (below) { const x = p.x; p.x = below.x; if (hitsAnything(p)) p.x = x; }
    }
  }

  function clampToZone(p) {
    const z = S.level.zone || [0, 0, 1000, 700];
    p.x = Math.max(z[0], Math.min(z[2], p.x));
    p.y = Math.max(z[1], Math.min(z[3], p.y));
  }

  function addPartAt(type, at) {
    if (S.mode !== 'build' || boxLeft(type) <= 0) return null;
    pushUndo();
    const p = { id: `c${S.nextId++}`, type, x: 0, y: 0, a: 0, fromBox: true };
    if (at) { p.x = at[0]; p.y = at[1]; } else {
      const z = S.level.zone || [0, 0, 1000, 700];
      p.x = (z[0] + z[2]) / 2 + ((S.nextId * 23) % 60) - 30;
      p.y = z[1] + (z[3] - z[1]) * 0.35;
      if (type === 'bolt' && S.sel) { const s = S.parts.find((q) => q.id === S.sel); if (s) { p.x = s.x; p.y = s.y; } }
    }
    p.x = Math.round(p.x / SNAP) * SNAP; p.y = Math.round(p.y / SNAP) * SNAP;
    clampToZone(p);
    if (type === 'bolt') snapBolt(p); else settle(p);
    S.parts.push(p);
    S.sel = p.id;
    type === 'bolt' ? sfx.bolt() : sfx.hammer();
    puff(p.x, p.y);
    changed();
    hooks.onPlace?.(p);
    return p;
  }

  function removePart(id) {
    const p = S.parts.find((q) => q.id === id);
    if (!p || p.fixed) return;
    pushUndo();
    S.parts = S.parts.filter((q) => q !== p);
    if (S.sel === id) S.sel = null;
    sfx.trash();
    changed();
  }

  function rotateSel(delta) {
    const p = S.parts.find((q) => q.id === S.sel);
    if (!p || p.type === 'bolt' || S.mode !== 'build') return;
    pushUndo();
    p.a = Math.round(((p.a || 0) + delta) / ANGLE_STEP) * ANGLE_STEP;
    p.a = Math.atan2(Math.sin(p.a), Math.cos(p.a));
    if (Math.abs(p.a) < 1e-6) p.a = 0;
    sfx.creak();
    changed();
  }

  // the part under a finger: bolts first, then the smallest part close enough
  function pick(wx, wy) {
    const tol = Math.max(6, 18 / S.view.s);
    let best = null, bd = Infinity;
    for (let i = S.parts.length - 1; i >= 0; i--) {
      const p = S.parts[i];
      if (p.fixed) continue;
      let d = partDist(p, wx, wy);
      if (p.type === 'bolt') d = Math.max(0, Math.hypot(wx - p.x, wy - p.y) - 12) - 6;
      if (d <= tol && d < bd) { bd = d; best = p; }
    }
    return best;
  }

  function handlePos(p) {
    const b = bounds(p);
    const [sx, sy] = toScreen(p.x, p.y);
    const r = Math.max(b.x1 - b.x0, b.y1 - b.y0) / 2 * S.view.s;
    const [, topY] = toScreen(p.x, b.y0);
    const up = Math.max(sy - topY, Math.min(r, 30));
    return [sx, sy - up - 42];
  }

  // ---------- input ----------
  function overBin(e) {
    const r = $('bin').getBoundingClientRect();
    return e.clientX >= r.left - 6 && e.clientX <= r.right + 6 && e.clientY >= r.top - 6 && e.clientY <= r.bottom + 6;
  }
  function overCanvas(e) {
    const r = cv.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  }

  function paletteDown(e, type) {
    if (S.mode !== 'build' || boxLeft(type) <= 0) return;
    e.preventDefault();
    hooks.unlock?.();
    const touch = e.pointerType !== 'mouse';
    S.drag = { kind: 'new', type, id: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false, touch, part: null };
    sfx.pick();
  }

  function onCanvasDown(e) {
    hooks.unlock?.();
    if (S.mode !== 'build') return;
    cv.setPointerCapture?.(e.pointerId);
    const r = cv.getBoundingClientRect();
    const sx = e.clientX - r.left, sy = e.clientY - r.top;
    S.pointers.set(e.pointerId, { sx, sy });
    if (S.pointers.size === 2) {
      const [a, b] = [...S.pointers.values()];
      const sel = S.parts.find((q) => q.id === S.sel);
      if (sel && sel.type !== 'bolt' && (!S.drag || S.drag.kind === 'move')) {
        if (S.drag?.moved === false && S.drag.undoPushed === false) { /* nothing yet */ }
        S.drag = { kind: 'twist', part: sel, ang0: Math.atan2(b.sy - a.sy, b.sx - a.sx), a0: sel.a || 0, pushed: false };
      } else {
        S.drag = { kind: 'pinch', d0: Math.hypot(b.sx - a.sx, b.sy - a.sy), z0: S.view.z, mx: (a.sx + b.sx) / 2, my: (a.sy + b.sy) / 2, px0: S.view.px, py0: S.view.py };
      }
      return;
    }
    const [wx, wy] = toWorld(sx, sy);
    const sel = S.parts.find((q) => q.id === S.sel);
    if (sel && sel.type !== 'bolt') {
      const [hx, hy] = handlePos(sel);
      if (Math.hypot(sx - hx, sy - hy) < 32) { S.drag = { kind: 'rotate', part: sel, id: e.pointerId, pushed: false }; return; }
    }
    const p = pick(wx, wy);
    if (p) {
      S.sel = p.id;
      S.drag = { kind: 'move', part: p, id: e.pointerId, ox: p.x - wx, oy: p.y - wy, sx: e.clientX, sy: e.clientY, moved: false, before: snapshot() };
      sfx.click();
      hooks.onSelect?.(p);
    } else {
      S.sel = null;
      S.drag = { kind: 'pan', id: e.pointerId, sx, sy, px0: S.view.px, py0: S.view.py };
    }
  }

  function onMove(e) {
    const d = S.drag;
    if (!d) return;
    if (S.pointers.has(e.pointerId)) { const r = cv.getBoundingClientRect(); S.pointers.set(e.pointerId, { sx: e.clientX - r.left, sy: e.clientY - r.top }); }
    if (d.kind === 'new') {
      if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 8) d.moved = true;
      if (d.moved && overCanvas(e)) {
        let [wx, wy] = clientToWorld(e);
        if (d.touch) wy -= 34 / S.view.s;
        d.part = { id: 'drag', type: d.type, x: wx, y: wy, a: 0 };
      } else if (d.moved) d.part = null;
      $('bin').classList.toggle('hot', false);
      return;
    }
    if (d.kind === 'move') {
      if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 5) d.moved = true;
      if (!d.moved) return;
      const [wx, wy] = clientToWorld(e);
      d.part.x = wx + d.ox; d.part.y = wy + d.oy;
      $('bin').classList.toggle('hot', overBin(e));
      return;
    }
    if (d.kind === 'rotate') {
      const [cx, cy] = toScreen(d.part.x, d.part.y);
      const r = cv.getBoundingClientRect();
      const ang = Math.atan2(e.clientY - r.top - cy, e.clientX - r.left - cx) + Math.PI / 2;
      const snapped = Math.atan2(Math.sin(Math.round(ang / ANGLE_STEP) * ANGLE_STEP), Math.cos(Math.round(ang / ANGLE_STEP) * ANGLE_STEP));
      if (Math.abs(snapped - (d.part.a || 0)) > 1e-3) {
        if (!d.pushed) { pushUndo(); d.pushed = true; }
        d.part.a = Math.abs(snapped) < 1e-6 ? 0 : snapped;
        sfx.creak();
      }
      return;
    }
    if (d.kind === 'twist' && S.pointers.size >= 2) {
      const [a, b] = [...S.pointers.values()];
      const ang = d.a0 + Math.atan2(b.sy - a.sy, b.sx - a.sx) - d.ang0;
      const snapped = Math.round(ang / ANGLE_STEP) * ANGLE_STEP;
      if (Math.abs(snapped - (d.part.a || 0)) > 1e-3) {
        if (!d.pushed) { pushUndo(); d.pushed = true; }
        d.part.a = Math.atan2(Math.sin(snapped), Math.cos(snapped));
        sfx.creak();
      }
      return;
    }
    if (d.kind === 'pinch' && S.pointers.size >= 2) {
      const [a, b] = [...S.pointers.values()];
      const dist = Math.hypot(b.sx - a.sx, b.sy - a.sy);
      S.view.z = Math.max(0.7, Math.min(3, d.z0 * dist / Math.max(1, d.d0)));
      fit();
      S.view.px = d.px0 + ((a.sx + b.sx) / 2 - d.mx);
      S.view.py = d.py0 + ((a.sy + b.sy) / 2 - d.my);
      return;
    }
    if (d.kind === 'pan' && S.view.z > 1.01) {
      const r = cv.getBoundingClientRect();
      S.view.px = d.px0 + (e.clientX - r.left - d.sx);
      S.view.py = d.py0 + (e.clientY - r.top - d.sy);
      clampPan();
    }
  }
  function clampPan() {
    const lim = (S.view.z - 1) * Math.max(S.view.w, S.view.h) * 0.6 + 40;
    S.view.px = Math.max(-lim, Math.min(lim, S.view.px));
    S.view.py = Math.max(-lim, Math.min(lim, S.view.py));
  }

  function onUp(e) {
    S.pointers.delete(e.pointerId);
    const d = S.drag;
    $('bin').classList.remove('hot');
    if (!d) return;
    if (d.kind === 'twist' || d.kind === 'pinch') { if (S.pointers.size === 0) { S.drag = null; if (d.kind === 'twist') changed(); } return; }
    S.drag = null;
    if (d.kind === 'new') {
      if (d.moved && d.part && overCanvas(e) && !overBin(e)) {
        const p = addPartAt(d.type, [d.part.x, d.part.y]);
        if (p) hooks.onDragPlace?.(p);
      } else if (!d.moved) addPartAt(d.type, null);
      return;
    }
    if (d.kind === 'move') {
      if (!d.moved) return;
      if (overBin(e)) { S.undo.push(d.before); S.parts = S.parts.filter((q) => q !== d.part); S.sel = null; sfx.trash(); S.glow.delete(d.part.id); changed(); hooks.onTrash?.(); return; }
      S.undo.push(d.before); $('undo').disabled = false;
      const p = d.part;
      p.x = Math.round(p.x / SNAP) * SNAP; p.y = Math.round(p.y / SNAP) * SNAP;
      clampToZone(p);
      if (p.type === 'bolt') { snapBolt(p); sfx.bolt(); } else { settle(p); sfx.hammer(); }
      S.glow.delete(p.id);
      puff(p.x, p.y);
      changed();
      hooks.onPlace?.(p);
      return;
    }
    if (d.kind === 'rotate') { changed(); hooks.onRotate?.(); }
  }

  cv.addEventListener('pointerdown', onCanvasDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (S.mode !== 'build') return;
    const r = cv.getBoundingClientRect();
    const [wx, wy] = toWorld(e.clientX - r.left, e.clientY - r.top);
    S.view.z = Math.max(0.7, Math.min(3, S.view.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
    fit();
    const [sx2, sy2] = toScreen(wx, wy);
    S.view.px += e.clientX - r.left - sx2; S.view.py += e.clientY - r.top - sy2;
    if (S.view.z <= 1.001) { S.view.px = 0; S.view.py = 0; }
  }, { passive: false });
  window.addEventListener('keydown', (e) => {
    if (!S.running || S.mode !== 'build' || $('build').hidden) return;
    const tag = document.activeElement?.tagName;
    if (e.key === 'r' || e.key === 'R' || e.key === 'ArrowRight') { rotateSel(ANGLE_STEP); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' || e.key === 'q' || e.key === 'Q') { rotateSel(-ANGLE_STEP); e.preventDefault(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && S.sel) { removePart(S.sel); e.preventDefault(); }
    else if ((e.ctrlKey || e.metaKey) && e.key === 'z') { undo(); e.preventDefault(); }
    else if (e.key === 'Escape') S.sel = null;
    else if (e.key === 'Enter' && tag !== 'BUTTON' && tag !== 'SUMMARY') { hooks.onTestKey?.(); e.preventDefault(); }
    else if (e.key === 'Tab' && document.activeElement === document.body) { /* let the browser move focus */ }
  });
  $('undo').addEventListener('click', undo);
  $('bin').addEventListener('click', () => { if (S.sel) { removePart(S.sel); hooks.onTrash?.(); } });
  $('rotate').addEventListener('click', () => { if (S.sel) { rotateSel(ANGLE_STEP); hooks.onRotate?.(); } });

  // ---------- small effects ----------
  function puff(x, y) {
    if (reduced()) return;
    for (let i = 0; i < 6; i++) S.fx.push({ kind: 'puff', x: x + (i - 3) * 6, y: y + 10, vx: (i - 2.5) * 0.6, vy: -0.6 - (i % 3) * 0.3, life: 30, max: 30 });
  }
  function splash(x, y) {
    for (let i = 0; i < 26; i++) {
      const a = -Math.PI / 2 + (i / 26 - 0.5) * 2.2;
      S.fx.push({ kind: 'drop', x, y, vx: Math.cos(a) * (2 + (i % 5)), vy: Math.sin(a) * (4 + (i % 7)), life: 60, max: 60 });
    }
  }
  function confetti() {
    if (reduced()) return;
    const colors = ['#ff5a5f', '#ffcc33', '#4ac26b', '#4ea7e0', '#b46bff', '#ff8c1a'];
    for (let i = 0; i < 90; i++) S.confetti.push({ x: Math.random() * S.view.w, y: -20 - Math.random() * S.view.h * 0.5, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3, r: Math.random() * 6, c: colors[i % colors.length], spin: Math.random() * 0.3 });
  }

  // ---------- the test ----------
  function startTest() {
    if (S.mode !== 'build') return;
    S.sel = null;
    S.mode = 'test';
    S.tests++;
    S.glow.clear();
    const build = S.parts.map((p) => ({ ...p }));
    const level = S.free ? { ...S.level, test: { ...S.level.test } } : S.level;
    const test = S.free ? { truck: S.switches.truck ? S.level.test.truck : null, wind: S.switches.wind ? 1 : 0, shake: S.switches.shake ? 1 : 0, rain: S.switches.rain ? S.level.test.rain : null } : {};
    S.sim = createSim(level, build, { test });
    S.acc = 0; S.speed = 1; S.lastT = performance.now(); S.windFx = []; S.shown = false;
    S.view.z = 1; S.view.px = 0; S.view.py = 0; fit();
    hooks.onTestStart?.(S.sim);
  }
  function stopTest() {
    stopRain();
    S.mode = 'build';
    S.sim = null;
    S.fx = []; S.confetti = [];
  }

  function handleEvents() {
    const sim = S.sim;
    while (sim.events.length) {
      const ev = sim.events.shift();
      switch (ev.t) {
        case 'honk': sfx.honk(); break;
        case 'splash': sfx.splash(); splash(ev.x, ev.y); break;
        case 'crash': sfx.crash(); break;
        case 'rumble': sfx.rumble(); break;
        case 'drip': if (!S.lastDrip || performance.now() - S.lastDrip > 140) { sfx.drip(); S.lastDrip = performance.now(); } break;
        case 'patter': sfx.patter(); break;
        case 'phase':
          if (ev.name === 'wind') { sfx.wind(); hooks.onPhase?.('wind'); }
          if (ev.name === 'shake') hooks.onPhase?.('shake');
          if (ev.name === 'rain') { startRain(); hooks.onPhase?.('rain'); }
          if (ev.name === 'hold') stopRain();
          break;
        case 'win': sfx.cheer(); confetti(); S.speed = 1; break;
        case 'fail': if (ev.reason !== 'splash') sfx.crash(); S.speed = reduced() ? 1 : 0.35; for (const id of sim.result.glow || []) S.glow.add(id); break;
      }
    }
  }

  // ---------- drawing ----------
  function drawWorld(g, now) {
    const t = (now - S.t0) / 1000;
    const level = S.level;
    const testing = S.mode !== 'build' && S.sim;
    const rainy = level.mission === 'house' || (testing && S.sim.phase === 'rain');
    drawSky(g, { w: S.view.w, h: S.view.h }, t, rainy);
    g.save();
    g.translate(S.view.w / 2 + S.view.px, S.view.h / 2 + S.view.py);
    g.scale(S.view.s, S.view.s);
    g.translate(-S.view.cx, -S.view.cy);
    drawBackdrop(g, level, t, rainy);
    if (testing && S.sim.shakeX) g.translate(S.sim.shakeX, 0);
    drawMissionMarks(g, level, t, { testing, won: testing && S.sim.result?.ok });
    drawGround(g, level, t);
    if (!testing) {
      if (level.zone && !S.free && level.mission !== 'bridge') drawZone(g, level.zone);
      if (level.mission === 'bridge' || (S.free && S.switches.truck)) drawTruck(g, level.test.truck.x, level.test.truck.y - 31, 0);
      if (S.ghost && level.solution) for (const p of level.solution) drawPart(g, p, { ghost: true });
      const order = (p) => (p.type === 'bolt' ? 3 : ['flag', 'window'].includes(p.type) ? 2 : PARTS[p.type].kind === 'animal' ? 1.5 : 1);
      const list = [...S.parts].sort((a, b) => order(a) - order(b));
      for (const p of list) {
        if (S.drag?.kind === 'move' && S.drag.part === p && S.drag.moved) continue;
        drawPart(g, p, { selected: p.id === S.sel, glow: S.glow.has(p.id), t, state: p.type === 'bolt' ? boltState(p) : undefined });
      }
      const dp = S.drag?.kind === 'move' && S.drag.moved ? S.drag.part : S.drag?.kind === 'new' ? S.drag.part : null;
      if (dp) { g.globalAlpha = 0.85; drawPart(g, dp, { selected: true, t, state: dp.type === 'bolt' ? 'loose' : undefined }); g.globalAlpha = 1; }
    } else drawSim(g, t);
    // effects in world space
    for (let i = S.fx.length - 1; i >= 0; i--) {
      const f = S.fx[i];
      f.x += f.vx; f.y += f.vy; f.life--;
      if (f.kind === 'drop') f.vy += 0.35;
      const k = f.life / f.max;
      if (f.kind === 'puff') { g.fillStyle = `rgba(240,230,210,${0.7 * k})`; g.beginPath(); g.arc(f.x, f.y, 5 + (1 - k) * 8, 0, Math.PI * 2); g.fill(); }
      else { g.fillStyle = `rgba(120,190,240,${k})`; g.beginPath(); g.arc(f.x, f.y, 4, 0, Math.PI * 2); g.fill(); }
      if (f.life <= 0) S.fx.splice(i, 1);
    }
    g.restore();
  }

  function drawSim(g, t) {
    const sim = S.sim;
    for (const { part, body } of sim.items) {
      const pose = bodyPose(body);
      const animal = sim.animals.find((a) => a.body === body);
      drawPart(g, { type: part.type, ...pose }, { glow: S.glow.has(part.id) && sim.result, t, wet: animal && animal.hits > 0 });
      if (animal && sim.n - animal.wetAt < 20) { g.fillStyle = '#4ea7e0'; g.beginPath(); g.arc(pose.x + 18, pose.y - 30, 5, 0, Math.PI * 2); g.fill(); }
    }
    for (const ex of sim.extras) {
      if (ex.kind === 'rope') {
        const pts = [];
        ex.bodies.forEach((b, i) => {
          const L = (b.bounds.max.x - b.bounds.min.x) > 0 ? 11 : 11;
          const c = Math.cos(b.angle), s = Math.sin(b.angle);
          if (i === 0) pts.push([b.position.x - c * L, b.position.y - s * L]);
          pts.push([b.position.x + c * L, b.position.y + s * L]);
        });
        drawRope(g, pts);
      } else {
        const [a, b] = ex.bodies;
        g.save(); g.translate(a.position.x, a.position.y);
        g.rotate(Math.atan2(b.position.y - a.position.y, b.position.x - a.position.x));
        drawSpring(g, 0, Math.hypot(b.position.x - a.position.x, b.position.y - a.position.y));
        g.restore();
      }
    }
    for (const b of sim.bolts) {
      if (!b.holds || !b.cons.length) continue;
      const c = b.cons[0];
      const A = c.bodyA;
      drawBolt(g, A.position.x + c.pointA.x, A.position.y + c.pointA.y, 'plain');
    }
    if (sim.truck) {
      const tb = sim.truck.body;
      const pose = bodyPose(tb);
      drawTruck(g, pose.x, pose.y, pose.a, 0, sim.truck.wheels.map((w) => [w.position.x, w.position.y, w.angle]));
    }
    // rain
    g.strokeStyle = 'rgba(60,130,210,0.75)'; g.lineWidth = 2.5; g.lineCap = 'round';
    g.beginPath();
    for (const d of sim.drops) { g.moveTo(d.x, d.y); g.lineTo(d.x - d.vx * 1.1, d.y - d.vy * 1.1); }
    g.stroke();
    g.fillStyle = 'rgba(120,180,235,0.8)';
    for (const s of sim.splashes) { const k = (sim.n - s.n) / 12; g.beginPath(); g.arc(s.x - 4 - k * 4, s.y - k * 6, 2, 0, Math.PI * 2); g.arc(s.x + 4 + k * 4, s.y - k * 6, 2, 0, Math.PI * 2); g.fill(); }
    // wind streaks
    if (sim.windNow > 0 && !reduced()) {
      if (S.windFx.length < 26) S.windFx.push({ x: -60 - Math.random() * 300, y: 60 + Math.random() * 500, l: 40 + Math.random() * 60 });
      g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3;
      for (const w of S.windFx) {
        w.x += 14 * sim.windNow;
        g.beginPath(); g.moveTo(w.x, w.y); g.quadraticCurveTo(w.x + w.l / 2, w.y - 6, w.x + w.l, w.y); g.stroke();
      }
      S.windFx = S.windFx.filter((w) => w.x < 1100);
    }
    // the tower's bird comes home
    if (S.level.mission === 'tower' && sim.result?.ok) {
      const k = Math.min(1, (sim.n - sim.result.step) / 50);
      const top = sim.top;
      let tx = 500;
      for (const { body } of sim.items) if (Math.abs(body.bounds.min.y - top) < 2) tx = (body.bounds.min.x + body.bounds.max.x) / 2;
      const nest = IMG.fagelbo, bird = IMG.fagel;
      if (nest?.complete && nest.naturalWidth) g.drawImage(nest, tx - 33, top - 40, 66, 44);
      if (bird?.complete && bird.naturalWidth) g.drawImage(bird, 790 + (tx - 815) * k, (S.level.test.goalY - 120) + (top - 80 - S.level.test.goalY + 120) * k, 56, 56);
    }
    void cloud; void groundAt;
  }

  function drawHandle(g) {
    if (S.mode !== 'build' || !S.sel || (S.drag && S.drag.kind === 'move' && S.drag.moved)) return;
    const p = S.parts.find((q) => q.id === S.sel);
    if (!p || p.type === 'bolt') return;
    const [sx, sy] = toScreen(p.x, p.y);
    const [hx, hy] = handlePos(p);
    g.save();
    g.strokeStyle = 'rgba(40,140,70,0.9)'; g.lineWidth = 4; g.setLineDash([6, 5]);
    g.beginPath(); g.moveTo(sx, sy); g.lineTo(hx, hy + 24); g.stroke(); g.setLineDash([]);
    g.beginPath(); g.arc(hx, hy, 24, 0, Math.PI * 2); g.fillStyle = '#3fb65f'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#1d5c2f'; g.stroke();
    g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.arc(hx, hy, 11, -Math.PI * 0.85, Math.PI * 0.45); g.stroke();
    const ex = hx + Math.cos(Math.PI * 0.45) * 11, ey = hy + Math.sin(Math.PI * 0.45) * 11;
    g.beginPath(); g.moveTo(ex - 7, ey + 1); g.lineTo(ex, ey); g.lineTo(ex + 1, ey - 7); g.stroke();
    g.restore();
  }

  function drawConfetti(g) {
    for (const c of S.confetti) {
      c.x += c.vx; c.y += c.vy; c.r += c.spin;
      g.save(); g.translate(c.x, c.y); g.rotate(c.r); g.fillStyle = c.c; g.fillRect(-5, -3, 10, 6); g.restore();
    }
    S.confetti = S.confetti.filter((c) => c.y < S.view.h + 20);
  }

  function frame(now) {
    if (!S.running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(100, now - (S.lastFrame || now));
    S.lastFrame = now;
    if (S.mode === 'test' && S.sim) {
      const t0 = performance.now();
      S.acc += dt * S.speed;
      let k = 0;
      const fast = window.__bygg?.fast || 1;
      S.acc += dt * S.speed * (fast - 1);
      while (S.acc >= STEP_MS && k < 4 * fast && !S.sim.done) { S.sim.step(); S.acc -= STEP_MS; k++; handleEvents(); }
      if (S.acc > STEP_MS * 4 * fast) S.acc = 0;
      S.stepMs = performance.now() - t0;
      if (S.sim.done && !S.shown) { S.shown = true; stopRain(); setTimeout(() => hooks.onTestDone?.(S.sim.result, S.sim), 150); }
    }
    const t1 = performance.now();
    const g = ctx;
    g.setTransform(S.view.dpr, 0, 0, S.view.dpr, 0, 0);
    drawWorld(g, now);
    drawHandle(g);
    drawConfetti(g);
    S.frameTimes.push(performance.now() - t1 + (S.mode === 'test' ? S.stepMs || 0 : 0));
    if (S.frameTimes.length > 600) S.frameTimes.shift();
  }

  // ---------- open a level ----------
  function open(level, { free = false, parts = null, ghost = false } = {}) {
    S.level = level; S.free = free; S.sel = null; S.undo = []; S.fails = 0; S.tests = 0; S.glow.clear(); S.mode = 'build'; S.sim = null; S.shown = false;
    S.ghost = ghost; S.fx = []; S.confetti = [];
    S.nextId = 1;
    const base = (level.parts || []).map((p, i) => ({ ...p, id: `f${i}`, fixed: !p.movable, fromBox: false }));
    S.parts = parts ? base.filter((p) => p.fixed).concat(parts.map((p) => ({ ...p, id: `c${S.nextId++}`, fromBox: true }))) : base;
    $('undo').disabled = true;
    S.view.z = 1; S.view.px = 0; S.view.py = 0;
    resize();
    renderPalette();
    if (!S.running) { S.running = true; requestAnimationFrame(frame); }
  }
  function close() { S.running = false; stopTest(); }

  function snapshotImage(w = 360, h = 252) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const keep = { ...S.view }, sel = S.sel, mode = S.mode, sim = S.sim;
    S.view.w = w; S.view.h = h; S.view.z = 1; S.view.px = 0; S.view.py = 0; S.view.rect = [0, 60, 1000, 700];
    S.sel = null; S.mode = 'build'; S.sim = null;
    fit();
    drawWorld(g, performance.now());
    Object.assign(S.view, keep); S.sel = sel; S.mode = mode; S.sim = sim;
    fit();
    return c.toDataURL('image/jpeg', 0.72);
  }

  // a level's picture for the level list: its start, drawn small
  function thumbnail(level, w, h) {
    const keepLevel = S.level, keepParts = S.parts, keepView = { ...S.view }, keepRun = S.running, keepGhost = S.ghost, keepFree = S.free, keepMode = S.mode, keepSim = S.sim;
    S.level = level; S.free = false; S.ghost = false; S.mode = 'build'; S.sim = null;
    S.parts = (level.parts || []).map((p, i) => ({ ...p, id: `t${i}` }));
    const c = document.createElement('canvas');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = w * dpr; c.height = h * dpr;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    S.view.w = w; S.view.h = h; S.view.z = 1; S.view.px = 0; S.view.py = 0;
    S.view.rect = viewRect(level);
    fit();
    drawWorld(g, S.t0);
    S.level = keepLevel; S.parts = keepParts; Object.assign(S.view, keepView); S.running = keepRun; S.ghost = keepGhost; S.free = keepFree; S.mode = keepMode; S.sim = keepSim;
    return c;
  }

  window.addEventListener('resize', () => { if (S.running) resize(); });
  // the stage changes size without the window (the box or the buttons below appear or go)
  if (window.ResizeObserver) new ResizeObserver(() => { if (S.running) resize(); }).observe(cv.parentElement);

  return {
    S, open, close, startTest, stopTest, resize, undo, toScreen, toWorld, snapshotImage, thumbnail, renderPalette,
    childParts, removePart, rotateSel, addPartAt,
    setGhost(v) { S.ghost = v; },
    handleAt() { const p = S.parts.find((q) => q.id === S.sel); if (!p || p.type === 'bolt') return null; const [x, y] = handlePos(p); const r = cv.getBoundingClientRect(); return [x + r.left, y + r.top]; },
    clientOf(x, y) { const [sx, sy] = toScreen(x, y); const r = cv.getBoundingClientRect(); return [sx + r.left, sy + r.top]; },
    boltStates() { return S.parts.filter((p) => p.type === 'bolt').map((p) => boltState(p)); },
    frameStats() { const a = [...S.frameTimes].sort((x, y) => x - y); return { n: a.length, median: a[a.length >> 1] || 0, p95: a[Math.floor(a.length * 0.95)] || 0 }; },
    ends,
  };
}
