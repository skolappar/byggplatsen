// The test: a build becomes a physics world (matter-js, vendored) and the site tests it – a truck,
// wind, shaking ground, rain. A fixed step of 1/60 s and no chance: the same build always does the
// same thing. Runs in the browser (window.Matter) and in Node (globalThis.Matter) for the level checks.
import { PARTS, archSegments, worldShapes, partDist, polyDist, ends, rot } from './parts.js';

const DT = 1000 / 60;
const STEPS_PER_S = 60;
const DENSITY = { wood: 0.0012, block: 0.0016, stone: 0.0018, roof: 0.001, wheel: 0.0012 };

let patched = false;
function patchDetector(M) {
  // bolted parts that overlap (a wheel on its axle, two crossing planks) must not push each other apart
  if (patched) return;
  patched = true;
  const can = M.Detector.canCollide;
  M.Detector.canCollide = (a, b) => {
    if (a.skip && b.pid !== undefined && a.skip.has(b.pid)) return false;
    return can(a, b);
  };
}

// a small seeded random number generator: rain looks random but falls the same way every time
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSim(level, build, opts = {}) {
  const M = globalThis.Matter;
  patchDetector(M);
  const { Engine, Bodies, Body, Composite, Constraint, Sleeping, Query } = M;
  const engine = Engine.create({ enableSleeping: true, positionIterations: 10, velocityIterations: 8, constraintIterations: 4 });
  engine.gravity.y = 1;
  const world = engine.world;
  const test = { ...(level.test || {}), ...(opts.test || {}) };
  const ground = level.ground.map((pts) => Bodies.fromVertices(0, 0, [pts.map(([x, y]) => ({ x, y }))], { isStatic: true, friction: 0.9, label: 'ground' }));
  // fromVertices recentres: move each piece back to where it was drawn
  ground.forEach((g, i) => {
    const pts = level.ground[i];
    const bx = g.bounds.min.x, by = g.bounds.min.y;
    const px = Math.min(...pts.map((p) => p[0])), py = Math.min(...pts.map((p) => p[1]));
    Body.setPosition(g, { x: g.position.x + (px - bx), y: g.position.y + (py - by) });
  });
  Composite.add(world, ground);

  let nextPid = 1;
  const items = []; // { part, body } for every body made from a part
  const extras = []; // rope links, spring caps: { kind, bodies, part }
  const byId = new Map();

  function bodyOptions(d, p) {
    const o = { friction: 0.8, frictionStatic: 1.2, restitution: 0.02, frictionAir: 0.004, density: DENSITY[d.mat] || 0.001, label: p.type };
    if (d.kind === 'animal') { o.density = 0.0009; o.friction = 1; o.chamfer = { radius: 12 }; }
    if (d.kind === 'decor') o.density = 0.0004;
    if (d.kind === 'circle') { o.friction = 1; o.frictionStatic = 2; o.frictionAir = 0.001; }
    return o;
  }

  function makeBody(p) {
    const d = PARTS[p.type];
    const o = bodyOptions(d, p);
    let body;
    if (d.kind === 'rect' || d.kind === 'decor' || d.kind === 'animal') body = Bodies.rectangle(0, 0, d.w, d.h, { ...o, chamfer: o.chamfer || { radius: Math.min(4, d.h / 4) } });
    else if (d.kind === 'poly') body = Bodies.fromVertices(0, 0, [d.pts.map(([x, y]) => ({ x, y }))], o);
    else if (d.kind === 'circle') body = Bodies.circle(0, 0, d.r, o, 24);
    else if (d.kind === 'arch') {
      const parts = archSegments(d).map((seg) => {
        const cx = seg.reduce((s, q) => s + q[0], 0) / 4, cy = seg.reduce((s, q) => s + q[1], 0) / 4;
        const b = Bodies.fromVertices(cx, cy, [seg.map(([x, y]) => ({ x, y }))], o);
        // fromVertices puts the centroid at (cx, cy); align the true corner
        const minx = Math.min(...seg.map((q) => q[0])), miny = Math.min(...seg.map((q) => q[1]));
        Body.translate(b, { x: minx - b.bounds.min.x, y: miny - b.bounds.min.y });
        return b;
      });
      body = Body.create({ parts, ...o });
    }
    if (d.kind === 'poly') {
      // fromVertices centres on the area centroid, which is (0,0) for our triangles – make sure
      const minx = Math.min(...d.pts.map((q) => q[0])), miny = Math.min(...d.pts.map((q) => q[1]));
      Body.translate(body, { x: minx - body.bounds.min.x, y: miny - body.bounds.min.y });
    }
    const ref = { x: -body.position.x, y: -body.position.y };
    Body.rotate(body, p.a || 0, { x: 0, y: 0 });
    Body.translate(body, { x: p.x, y: p.y });
    body.plugin = { part: p, ref };
    body.collisionFilter.pid = nextPid++;
    body.collisionFilter.skip = new Set();
    return body;
  }

  const noCollide = (a, b) => { a.collisionFilter.skip.add(b.collisionFilter.pid); b.collisionFilter.skip.add(a.collisionFilter.pid); };
  const pin = (A, B, P, stiffness = 1) => Constraint.create({
    bodyA: A, pointA: { x: P[0] - A.position.x, y: P[1] - A.position.y },
    ...(B ? { bodyB: B, pointB: { x: P[0] - B.position.x, y: P[1] - B.position.y } } : { pointB: { x: P[0], y: P[1] } }),
    length: 0, stiffness, damping: 0.05,
  });
  const overlapping = (A, B) => {
    for (const pa of A.parts.length > 1 ? A.parts.slice(1) : [A]) for (const pb of B.parts.length > 1 ? B.parts.slice(1) : [B]) {
      const c = M.Collision.collides(pa, pb);
      if (c && c.depth > 6) return true;
    }
    return false;
  };
  const onGround = (x, y, tol = 7) => level.ground.some((pts) => polyDist(pts, x, y) <= tol);

  const solid = build.filter((p) => !['bolt', 'rope', 'spring', 'flag', 'window'].includes(p.type));
  for (const p of solid) {
    const body = makeBody(p);
    if (p.static) Body.setStatic(body, true);
    items.push({ part: p, body });
    byId.set(p.id, body);
  }
  Composite.add(world, items.map((i) => i.body));
  const bodiesAt = (x, y, tol = 2.5, kinds = null) => items.filter(({ part }) => (!kinds || kinds.includes(PARTS[part.type].kind)) && partDist(part, x, y) <= tol).map((i) => i.body);

  // bolts: everything under a bolt is pinned together at that point (and to the ground under it)
  const links = []; // [bodyA, bodyB] pairs joined, for the clusters
  const bolts = [];
  for (const p of build.filter((q) => q.type === 'bolt')) {
    const under = bodiesAt(p.x, p.y, 3).slice(0, 4);
    const g = onGround(p.x, p.y);
    const holds = under.length + (g ? 1 : 0) >= 2;
    bolts.push({ part: p, holds, bodies: under, ground: g, cons: [] });
    if (!holds) continue;
    const b = bolts[bolts.length - 1];
    for (let i = 1; i < under.length; i++) {
      const c = pin(under[0], under[i], [p.x, p.y]);
      b.cons.push(c);
      links.push([under[0], under[i]]);
      if (overlapping(under[0], under[i])) noCollide(under[0], under[i]);
      for (let j = 1; j < i; j++) if (overlapping(under[j], under[i])) noCollide(under[j], under[i]);
    }
    if (g && under.length) b.cons.push(pin(under[0], null, [p.x, p.y]));
    Composite.add(world, b.cons);
  }

  // decorations: fixed to the part under them (or loose when nothing is there)
  for (const p of build.filter((q) => q.type === 'flag' || q.type === 'window')) {
    const body = makeBody(p);
    items.push({ part: p, body });
    Composite.add(world, body);
    const d = PARTS[p.type];
    const [ax, ay] = rot(d.anchor[0], d.anchor[1], p.a || 0);
    const host = items.find((it) => it.body !== body && !['decor'].includes(PARTS[it.part.type].kind) && partDist(it.part, p.x + ax, p.y + ay) <= 3);
    if (host) {
      const [ux, uy] = rot(0, -15, p.a || 0);
      Composite.add(world, [pin(host.body, body, [p.x + ax, p.y + ay]), pin(host.body, body, [p.x + ax + ux, p.y + ay + uy], 0.9)]);
      noCollide(host.body, body);
      links.push([host.body, body]);
    }
  }

  // ropes and springs: their ends hold on to what is under them
  let ropeGroup = -10;
  for (const p of build.filter((q) => q.type === 'rope' || q.type === 'spring')) {
    const [e0, e1] = ends(p);
    const attach = (body, e) => {
      const host = items.find((it) => it.body !== body && PARTS[it.part.type].kind !== 'decor' && partDist(it.part, e[0], e[1]) <= 4);
      if (host) { Composite.add(world, pin(host.body, body, e)); noCollide(host.body, body); return host.body; }
      if (onGround(e[0], e[1], 8)) Composite.add(world, pin(body, null, e));
      return null;
    };
    if (p.type === 'rope') {
      const n = 10, L = PARTS.rope.len / n, grp = ropeGroup--;
      const segs = [];
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const b = Bodies.rectangle(e0[0] + (e1[0] - e0[0]) * t, e0[1] + (e1[1] - e0[1]) * t, L + 2, 6, { angle: p.a || 0, density: 0.002, friction: 0.9, frictionAir: 0.03, collisionFilter: { group: grp }, chamfer: { radius: 3 } });
        b.collisionFilter.pid = nextPid++;
        b.collisionFilter.skip = new Set();
        segs.push(b);
      }
      Composite.add(world, segs);
      for (let i = 1; i < n; i++) {
        const t = i / n, P = [e0[0] + (e1[0] - e0[0]) * t, e0[1] + (e1[1] - e0[1]) * t];
        Composite.add(world, pin(segs[i - 1], segs[i], P, 0.9));
      }
      const h0 = attach(segs[0], e0), h1 = attach(segs[n - 1], e1);
      if (h0 && h1) links.push([h0, h1]);
      extras.push({ kind: 'rope', part: p, bodies: segs });
    } else {
      const caps = [e0, e1].map((e) => {
        const b = Bodies.rectangle(e[0], e[1], 12, 26, { angle: p.a || 0, density: 0.002, friction: 0.9 });
        b.collisionFilter.pid = nextPid++;
        b.collisionFilter.skip = new Set();
        return b;
      });
      Composite.add(world, caps);
      noCollide(caps[0], caps[1]);
      const len = PARTS.spring.len;
      Composite.add(world, Constraint.create({ bodyA: caps[0], bodyB: caps[1], length: len, stiffness: 0.04, damping: 0.08 }));
      const h0 = attach(caps[0], e0), h1 = attach(caps[1], e1);
      if (h0 && h1) links.push([h0, h1]);
      extras.push({ kind: 'spring', part: p, bodies: caps });
    }
  }

  // clusters: parts that are bolted into one piece
  const parent = new Map(items.map((i) => [i.body, i.body]));
  const find = (b) => { while (parent.get(b) !== b) b = parent.get(b); return b; };
  for (const [a, b] of links) if (parent.has(a) && parent.has(b)) parent.set(find(a), find(b));
  const clusters = new Map();
  for (const { body } of items) { const r = find(body); if (!clusters.has(r)) clusters.set(r, []); clusters.get(r).push(body); }
  // one bolted piece does not fight itself: overlapping parts of the same piece pass through each other
  for (const c of clusters.values()) for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) if (overlapping(c[i], c[j])) noCollide(c[i], c[j]);

  // the truck
  let truck = null;
  if (test.truck) {
    const t = test.truck;
    const chassis = Bodies.rectangle(0, 0, 104, 20, { chamfer: { radius: 5 } });
    const cab = Bodies.rectangle(30, -24, 40, 30, { chamfer: { radius: 6 } });
    const box = Bodies.rectangle(-22, -22, 56, 26, { chamfer: { radius: 3 } });
    const body = Body.create({ parts: [chassis, cab, box], density: 0.0032, friction: 0.6, frictionAir: 0.01 });
    const ref = { x: -body.position.x, y: -body.position.y };
    Body.translate(body, { x: t.x, y: t.y - 31 });
    body.plugin = { ref };
    body.collisionFilter.group = -999;
    body.collisionFilter.pid = nextPid++;
    body.collisionFilter.skip = new Set();
    const wheels = [-34, 34].map((dx) => {
      const w = Bodies.circle(t.x + dx, t.y - 17, 17, { density: 0.003, friction: 1.2, frictionStatic: 3, collisionFilter: { group: -999 } }, 20);
      w.collisionFilter.pid = nextPid++;
      w.collisionFilter.skip = new Set();
      return w;
    });
    Composite.add(world, [body, ...wheels]);
    Composite.add(world, wheels.map((w) => Constraint.create({ bodyA: body, pointA: { x: w.position.x - body.position.x, y: w.position.y - body.position.y }, bodyB: w, length: 0, stiffness: 1 })));
    truck = { body, wheels, startX: t.x, lastX: t.x, still: 0, state: 'wait' };
  }

  // rain
  const rand = rng(level.seed || 7);
  const drops = [];
  const splashes = [];
  const animals = items.filter((i) => PARTS[i.part.type].kind === 'animal').map((i) => ({ body: i.body, part: i.part, hits: 0, wetAt: -99 }));

  // the timeline of the test
  const phases = [];
  const kind = level.mission;
  phases.push({ name: 'settle', steps: test.settle ?? 45 });
  if (kind === 'free') {
    if (test.wind) phases.push({ name: 'wind', steps: 200 });
    if (test.shake) phases.push({ name: 'shake', steps: 200 });
    if (test.rain) phases.push({ name: 'rain', steps: 300 });
    if (!test.wind && !test.shake && !test.rain) phases.push({ name: 'watch', steps: test.truck ? 60 : 150 });
    phases.push({ name: 'hold', steps: 60 });
  } else if (kind === 'tower') {
    if (test.wind) phases.push({ name: 'wind', steps: 220 });
    if (test.shake) phases.push({ name: 'shake', steps: 220 });
    phases.push({ name: 'hold', steps: test.wind || test.shake ? 60 : 150 });
  } else if (kind === 'house') {
    if (test.shake) phases.push({ name: 'shake', steps: 200 });
    phases.push({ name: 'rain', steps: 330 });
    phases.push({ name: 'hold', steps: 40 });
  } else {
    phases.push({ name: 'run', steps: (test.maxSeconds || 15) * STEPS_PER_S });
  }
  let phaseIndex = 0, phaseStep = 0;

  const startPos = new Map(items.map(({ body }) => [body, { x: body.position.x, y: body.position.y, a: body.angle, top: body.bounds.min.y }]));
  const sim = {
    engine, items, extras, bolts, truck, drops, splashes, animals, clusters, level, test,
    n: 0, phase: phases[0].name, shakeX: 0, windNow: 0, done: false, result: null, events: [], decidedAt: null,
    top: Infinity, reached: false,
  };

  const playerBodies = () => items.filter((i) => !['animal'].includes(PARTS[i.part.type].kind)).map((i) => i.body);
  const allDynamic = () => Composite.allBodies(world).filter((b) => !b.isStatic);
  const solidTop = () => {
    let top = Infinity;
    for (const { body, part } of items) {
      if (PARTS[part.type].kind === 'animal' || body.speed > 6) continue;
      top = Math.min(top, body.bounds.min.y);
    }
    return top;
  };

  function finish(ok, reason, extra = {}) {
    if (sim.result) return;
    sim.result = { ok, reason, step: sim.n, ...extra };
    sim.decidedAt = sim.n;
    sim.events.push({ t: ok ? 'win' : 'fail', reason });
  }

  // which parts broke: the ones that moved, turned or fell the most
  function blame(near) {
    let best = [], score = 25;
    for (const { body, part } of items) {
      if (part.fixed || PARTS[part.type].kind === 'animal') continue;
      const s = startPos.get(body);
      const moved = Math.hypot(body.position.x - s.x, body.position.y - s.y) + Math.abs(body.angle - s.a) * 80;
      const dist = near ? Math.abs(body.position.x - near) : 0;
      const sc = moved - dist * 0.25;
      if (sc > score + 30) { best = [part.id]; score = sc; } else if (sc > score - 30 && sc > 25) best.push(part.id);
    }
    return best.slice(0, 3);
  }

  function windForce(n) { return 0.75 + 0.25 * Math.sin(n * 0.045) + 0.15 * Math.sin(n * 0.13); }

  function rainStep() {
    const r = test.rain || {};
    const per = r.rate ?? 2;
    for (let k = 0; k < per; k++) {
      drops.push({ x: (r.x0 ?? 100) + rand() * ((r.x1 ?? 900) - (r.x0 ?? 100)) - (r.vx || 0) * 30, y: -10 - rand() * 40, vx: r.vx || 0, vy: 11 + rand() * 2 });
    }
    const targets = items.filter((i) => PARTS[i.part.type].kind !== 'animal').map((i) => i.body);
    const extraBodies = extras.flatMap((e) => e.bodies);
    if (truck) extraBodies.push(truck.body);
    const solids = targets.concat(extraBodies);
    const animalBodies = animals.map((a) => a.body);
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      let gone = false;
      for (let s = 1; s <= 2 && !gone; s++) {
        const x = d.x + (d.vx * s) / 2, y = d.y + (d.vy * s) / 2;
        if (y < 0) continue;
        const hitA = Query.point(animalBodies, { x, y });
        if (hitA.length) {
          const a = animals.find((q) => q.body === hitA[0]);
          a.hits++; a.wetAt = sim.n;
          splashes.push({ x, y, n: sim.n, wet: true });
          sim.events.push({ t: 'drip', x, y });
          gone = true; break;
        }
        const hit = Query.point(solids, { x, y });
        if (hit.length) { splashes.push({ x, y, n: sim.n }); if (rand() < 0.04) sim.events.push({ t: 'patter' }); gone = true; break; }
        if (onGround(x, y, 0) || y > 700) { splashes.push({ x, y, n: sim.n, soft: true }); gone = true; break; }
      }
      if (gone) drops.splice(i, 1); else { d.x += d.vx; d.y += d.vy; }
    }
    while (splashes.length && sim.n - splashes[0].n > 12) splashes.shift();
  }

  sim.step = function step() {
    if (sim.done) return;
    const ph = phases[phaseIndex];
    sim.phase = ph.name;
    const n = sim.n;
    const dyn = (ph.name === 'wind' || ph.name === 'shake' || (ph.name === 'rain' && test.wind)) ? allDynamic() : null;
    if (dyn) for (const b of dyn) if (b.isSleeping) Sleeping.set(b, false);

    // wind: a push from the left, stronger high up and on tall things
    sim.windNow = 0;
    if (ph.name === 'wind' || (ph.name === 'rain' && test.wind)) {
      const strength = (test.wind === true ? 1 : test.wind || 1) * windForce(n) * Math.min(1, phaseStep / 40);
      sim.windNow = strength;
      const gy = level.groundY || 560;
      for (const b of dyn) {
        const h = b.bounds.max.y - b.bounds.min.y;
        const high = 1 + Math.max(0, gy - b.position.y) / 250;
        Body.applyForce(b, b.position, { x: 0.0000105 * h * high * strength * 50 / 50 * (b === truck?.body ? 0 : 1), y: 0 });
      }
    }
    // shaking ground: everything feels the ground's acceleration
    sim.shakeX = 0;
    if (ph.name === 'shake') {
      const A = 9 * (test.shake === true ? 1 : test.shake || 1) * Math.min(1, phaseStep / 30) * Math.min(1, (ph.steps - phaseStep) / 30);
      const w = (2 * Math.PI) / 34;
      sim.shakeX = A * Math.sin(w * phaseStep);
      const acc = A * w * w * Math.sin(w * phaseStep);
      for (const b of dyn) Body.applyForce(b, b.position, { x: (b.mass * acc) / (DT * DT), y: 0 });
      if (phaseStep % 17 === 0) sim.events.push({ t: 'rumble' });
    }
    if (ph.name === 'rain' || drops.length) {
      if (ph.name === 'rain') rainStep();
      else { // the last drops fall when the rain stops
        const keep = test.rain; test.rain = { ...(keep || {}), rate: 0 }; rainStep(); test.rain = keep;
      }
    }

    // the truck drives once the build has settled
    if (truck && truck.state === 'wait' && (phaseIndex > 0 || kind === 'free' && n > 45)) { truck.state = 'drive'; sim.events.push({ t: 'honk' }); }
    if (truck && truck.state === 'drive') for (const w of truck.wheels) { if (w.isSleeping) Sleeping.set(w, false); Body.setAngularVelocity(w, 0.2); }

    Engine.update(engine, DT);
    sim.n++;
    phaseStep++;
    if (phaseStep >= ph.steps && phaseIndex < phases.length - 1) { phaseIndex++; phaseStep = 0; sim.events.push({ t: 'phase', name: phases[phaseIndex].name }); }

    // ---- the mission decides ----
    if (truck && truck.state === 'drive') {
      const tb = truck.body;
      if (tb.position.x > (test.goalX ?? 1080)) { truck.state = 'over'; sim.events.push({ t: 'honk' }); if (kind === 'bridge') finish(true, 'over'); }
      else if (tb.position.y > (test.waterY ?? 640) || tb.position.y > 720) {
        truck.state = 'splash'; sim.events.push({ t: 'splash', x: tb.position.x, y: test.waterY ?? 640 });
        if (kind === 'bridge') finish(false, 'splash', { glow: blame(tb.position.x), at: { x: tb.position.x, y: tb.position.y } });
      } else {
        if (n % 60 === 0) { truck.still = Math.abs(tb.position.x - truck.lastX) < 8 ? truck.still + 1 : 0; truck.lastX = tb.position.x; }
        if (truck.still >= 3 && truck.state === 'drive') { truck.state = 'stuck'; if (kind === 'bridge') finish(false, 'stuck', { glow: blame(tb.position.x), at: { x: tb.position.x, y: tb.position.y } }); }
        if (Math.abs(tb.angle) > 2.2) { truck.state = 'flip'; sim.events.push({ t: 'crash', x: tb.position.x, y: tb.position.y }); if (kind === 'bridge') finish(false, 'stuck', { glow: blame(tb.position.x) }); }
      }
    }

    if (kind === 'tower' && !sim.result) {
      const top = solidTop();
      sim.top = top;
      const goal = test.goalY;
      if (top <= goal) sim.reached = true;
      if (phaseIndex === 0 && phaseStep === ph.steps - 1 && top > goal) finish(false, 'short', { glow: [] });
      if (phaseIndex > 0) {
        sim.lowFor = top > goal + 6 ? (sim.lowFor || 0) + 1 : 0;
        if (sim.lowFor === 1) sim.firstLow = sim.n;
        if (sim.lowFor > 40) {
          let best = null, drop = 40;
          for (const { body, part } of items) { const s = startPos.get(body); const d = body.position.y - s.y + Math.abs(body.angle - s.a) * 60; if (!part.fixed && d > drop) { drop = d; best = part.id; } }
          finish(false, 'fell', { glow: best ? [best] : blame() });
        }
      }
      if (phaseIndex === phases.length - 1 && phaseStep === ph.steps - 1 && !sim.result) finish(top <= goal, top <= goal ? 'stands' : 'fell', { glow: top <= goal ? [] : blame() });
    }

    if (kind === 'vehicle' && !sim.result) {
      const finishX = test.finishX;
      let crossed = false;
      for (const bodies of clusters.values()) {
        if (bodies.length < 2 || !bodies.some((b) => PARTS[b.plugin.part.type].kind === 'circle')) continue;
        if (bodies.some((b) => b.position.x > finishX && b.position.y < 700)) crossed = true;
      }
      if (crossed) {
        const left = animals.filter((a) => a.body.position.x < finishX - 170 || a.body.position.y > 700);
        if (left.length) finish(false, 'passenger', { glow: left.map((a) => a.part.id) });
        else { finish(true, 'finish'); sim.events.push({ t: 'honk' }); }
      } else if (n > (test.maxSeconds || 12) * STEPS_PER_S) {
        const loose = items.filter(({ body, part }) => PARTS[part.type].kind === 'circle' && [...clusters.values()].find((c) => c.includes(body)).length < 2).map((i) => i.part.id);
        finish(false, loose.length ? 'loose' : 'stuck', { glow: loose.length ? loose : blame() });
      } else {
        // a passenger that falls off the track ends the run
        const fallen = animals.find((a) => a.body.position.y > 700);
        if (fallen) finish(false, 'passenger', { glow: [fallen.part.id] });
      }
    }

    if (kind === 'house' && !sim.result && phaseIndex === phases.length - 1 && phaseStep === ph.steps - 1) {
      const hits = animals.reduce((s, a) => s + a.hits, 0);
      const ok = hits <= (test.limit ?? 2);
      finish(ok, ok ? 'dry' : 'wet', { glow: ok ? [] : animals.filter((a) => a.hits > (test.limit ?? 2) / animals.length).map((a) => a.part.id), hits });
    }

    if (kind === 'free' && !sim.result && phaseIndex === phases.length - 1 && phaseStep === ph.steps - 1) {
      if (!truck || truck.state !== 'drive') finish(true, truck ? truck.state : 'done');
    }
    if (kind === 'free' && !sim.result && sim.n > 20 * STEPS_PER_S) finish(true, truck ? truck.state : 'done');

    // a decided test runs on a little, so the crash or the cheer can be seen
    if (sim.result && sim.n - sim.decidedAt > (sim.result.ok ? 70 : 110)) sim.done = true;
  };

  sim.run = function run(max = 3000) { while (!sim.done && sim.n < max) sim.step(); if (!sim.result) finish(false, 'timeout'); return sim.result; };
  sim.playerBodies = playerBodies;
  sim.startPos = startPos;
  return sim;
}

export const STEP_MS = DT;
