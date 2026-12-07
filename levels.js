// The missions and their levels. Each level teaches one idea; the first of each mission is nearly
// built. `solution` is a build that works (the ghost after two tries, and the checks), `bad` one
// that should not (the checks). `say` and `hints` are recorded lines in ljud/.
const D = Math.PI / 180;
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];


// ---- the bridge: cliffs, water, a truck ----
const cliffs = (L, R, top = 420) => [rect(0, top, L, 700), rect(R, top, 1000, 700)];
const bridgeTest = (R, water = 640) => ({ truck: { x: 70, y: 420 }, goalX: R + 140, waterY: water, maxSeconds: 16 });

// ---- the tower ----
const flat = (y = 560) => [rect(0, y, 1000, 700)];

// ---- the vehicle: a sloping start, a hill, the finish ----
const hill = (extra = [], end = 700) => [
  [[0, 230], [300, 272], [300, 700], [0, 700]],
  [[300, 272], [end, 520], [end, 700], [300, 700]],
  ...extra,
];

const B = (type, x, y, a = 0, more = {}) => ({ type, x, y, a, ...more });
const leg = (x0, y0, x1, y1, type = 'plank-l') => B(type, (x0 + x1) / 2, (y0 + y1) / 2, Math.atan2(y1 - y0, x1 - x0));

export const MISSIONS = [
  {
    id: 'bron', name: 'Bron', mission: 'bridge', pic: 'bilder/uppdrag-bron.svg', color: '#3a8fd6', say: 'bron-intro',
    levels: [
      {
        name: 'Över bäcken', idea: 'En bräda som vilar på båda kanterna bär.',
        ground: cliffs(400, 600), water: { x0: 400, x1: 600, y: 640 }, test: bridgeTest(600),
        parts: [B('plank-l', 255, 412, 0, { movable: true })],
        box: {},
        solution: [B('plank-l', 500, 412)],
        bad: [B('plank-l', 255, 412)],
        say: 'b1-intro', hints: ['b1-hint'],
      },
      {
        name: 'Pelaren', idea: 'En pelare i mitten ger brädorna stöd.',
        ground: [...cliffs(300, 700), rect(470, 520, 530, 700)], water: { x0: 300, x1: 700, y: 640 }, test: bridgeTest(700),
        parts: [], box: { 'plank-l': 2, block: 3 },
        solution: [B('block', 500, 495), B('block', 500, 445), B('plank-l', 377, 412), B('plank-l', 623, 412)],
        bad: [B('plank-l', 377, 412), B('plank-l', 623, 412)],
        say: 'b2-intro', hints: ['b2-hint'],
      },
      {
        name: 'Trianglar', idea: 'En triangel viker sig inte – det är fackverk.',
        ground: cliffs(300, 700), water: { x0: 300, x1: 700, y: 640 }, test: bridgeTest(700),
        parts: [], box: { 'plank-l': 4, 'plank-s': 2, bolt: 6 },
        solution: [
          B('plank-l', 400, 412), B('plank-l', 600, 412),
          B('plank-l', 300 + 120 * Math.cos(30 * D), 532 - 120 * Math.sin(30 * D), -30 * D), B('plank-l', 700 - 120 * Math.cos(30 * D), 532 - 120 * Math.sin(30 * D), 30 * D),
          B('bolt', 500, 412), B('bolt', 300, 532), B('bolt', 700, 532),
        ],
        bad: [B('plank-l', 400, 412), B('plank-l', 600, 412), B('bolt', 500, 412)],
        say: 'b3-intro', hints: ['b3-hint'],
      },
      {
        name: 'Bågen', idea: 'En båge bär tungt.',
        ground: [...cliffs(270, 730), rect(270, 600, 366, 700), rect(634, 600, 730, 700)], water: { x0: 270, x1: 730, y: 650 }, test: bridgeTest(730, 660),
        parts: [], box: { arch: 1, 'plank-l': 2, block: 2, bolt: 2 },
        solution: [B('arch', 500, 600), B('plank-l', 358, 412), B('plank-l', 642, 412)],
        bad: [B('plank-l', 358, 412), B('plank-l', 642, 412), B('arch', 500, 260, 0)].slice(0, 2),
        say: 'b4-intro', hints: ['b4-hint'],
      },
    ],
  },
  {
    id: 'tornet', name: 'Tornet', mission: 'tower', pic: 'bilder/uppdrag-tornet.svg', color: '#e0902a', say: 'tornet-intro',
    levels: [
      {
        name: 'Upp till fågeln', idea: 'Klossar på varandra blir ett torn.',
        ground: flat(), test: { goalY: 372 }, zone: [200, 60, 800, 560],
        parts: [B('block', 500, 535, 0, { fixed: true }), B('block', 500, 485, 0, { fixed: true }), B('block', 500, 435, 0, { fixed: true }), B('block', 300, 535, 0, { movable: true })],
        box: {},
        solution: [B('block', 500, 385)],
        bad: [B('block', 300, 535)],
        say: 't1-intro', hints: ['t1-hint'],
      },
      {
        name: 'Det blåser', idea: 'En bred fot står stadigt.',
        ground: flat(), test: { goalY: 362, wind: 1 }, zone: [200, 60, 800, 560],
        parts: [], box: { block: 7, tri: 1 },
        solution: [B('block', 450, 535), B('block', 500, 535), B('block', 550, 535), B('block', 475, 485), B('block', 525, 485), B('block', 500, 435), B('tri', 500, 410 - 70 / 3)],
        bad: [B('block', 500, 535), B('block', 500, 485), B('block', 500, 435), B('block', 500, 385)],
        say: 't2-intro', hints: ['t2-hint'],
      },
      {
        name: 'Det skakar', idea: 'Bultar gör tornet till ett enda stycke.',
        ground: flat(), test: { goalY: 318, shake: 1 }, zone: [200, 60, 800, 560],
        parts: [], box: { block: 5, bolt: 6 },
        solution: [B('block', 500, 535), B('block', 500, 485), B('block', 500, 435), B('block', 500, 385), B('block', 500, 335),
          B('bolt', 500, 559), B('bolt', 500, 510), B('bolt', 500, 460), B('bolt', 500, 410), B('bolt', 500, 360)],
        bad: [B('block', 500, 535), B('block', 500, 485), B('block', 500, 435), B('block', 500, 385), B('block', 500, 335)],
        say: 't3-intro', hints: ['t3-hint'],
      },
      {
        name: 'Högsta tornet', idea: 'Trianglar av brädor gör ett högt torn starkt.',
        ground: flat(), test: { goalY: 232, wind: 1, shake: 1 }, zone: [200, 40, 800, 560],
        parts: [], box: { 'plank-l': 3, 'plank-s': 2, bolt: 7, block: 2 },
        solution: [
          B('plank-l', 440, 456, -60 * D), B('plank-l', 560, 456, 60 * D), B('plank-l', 500, 340, 90 * D), B('plank-s', 500, 456),
          B('bolt', 500, 353), B('bolt', 448, 456), B('bolt', 552, 456), B('bolt', 500, 456), B('bolt', 382, 557), B('bolt', 618, 557),
        ],
        bad: [B('plank-l', 500, 440, Math.PI / 2), B('bolt', 500, 559)],
        say: 't4-intro', hints: ['t4-hint'],
      },
    ],
  },
  {
    id: 'fordonet', name: 'Fordonet', mission: 'vehicle', pic: 'bilder/uppdrag-fordonet.svg', color: '#4aa35a', say: 'fordonet-intro',
    levels: [
      {
        name: 'Ett hjul till', idea: 'Ett hjul med en bult i mitten snurrar runt bulten.',
        ground: hill([rect(700, 520, 1000, 700)]), test: { finishX: 880, maxSeconds: 12 }, zone: [20, 60, 290, 260],
        parts: [B('plank-s', 150, 196, 0, { fixed: true }), B('wheel', 100, 196, 0, { fixed: true }), B('bolt', 100, 196, 0, { fixed: true }), B('bolt', 200, 196, 0, { fixed: true }), B('wheel', 245, 150, 0, { movable: true })],
        box: {},
        solution: [B('wheel', 200, 196)],
        bad: [B('wheel', 245, 150)],
        say: 'f1-intro', hints: ['f1-hint'],
      },
      {
        name: 'Bygg en bil', idea: 'Bultar håller ihop hjul och bräda.',
        ground: hill([rect(700, 520, 1000, 700)]), test: { finishX: 880, maxSeconds: 12 }, zone: [20, 60, 290, 260],
        parts: [], box: { 'plank-s': 1, 'plank-l': 1, wheel: 2, bolt: 2, block: 1 },
        solution: [B('plank-s', 150, 196), B('wheel', 100, 196), B('wheel', 200, 196), B('bolt', 100, 196), B('bolt', 200, 196)],
        bad: [B('plank-s', 150, 196), B('wheel', 100, 196), B('wheel', 200, 196)],
        say: 'f2-intro', hints: ['f2-hint'],
      },
      {
        name: 'Igelkotten åker med', idea: 'En kant håller kvar lasten.',
        ground: hill([rect(700, 520, 1000, 700), [[760, 520], [800, 494], [840, 520]]]), test: { finishX: 880, maxSeconds: 12 }, zone: [20, 40, 290, 260],
        parts: [B('igelkott', 150, 150, 0, { movable: true })], box: { 'plank-s': 1, 'plank-l': 1, wheel: 2, bolt: 5, block: 2 },
        solution: [B('plank-l', 150, 196), B('wheel', 40, 196), B('wheel', 260, 196), B('bolt', 40, 196), B('bolt', 260, 196),
          B('block', 95, 163), B('block', 205, 163), B('bolt', 95, 188), B('bolt', 205, 188), B('igelkott', 150, 168)],
        bad: [B('plank-s', 150, 196), B('wheel', 100, 196), B('wheel', 200, 196), B('bolt', 100, 196), B('bolt', 200, 196), B('igelkott', 150, 168)],
        say: 'f3-intro', hints: ['f3-hint'],
      },
      {
        name: 'Gropen', idea: 'En lång bil med tre hjul kommer över gropen.',
        ground: hill([rect(620, 520, 850, 700), rect(850, 620, 950, 700), rect(950, 520, 1000, 700)], 620), test: { finishX: 960, maxSeconds: 12 }, zone: [20, 60, 290, 260],
        parts: [], box: { 'plank-s': 1, 'plank-l': 1, wheel: 3, bolt: 4, block: 1 },
        solution: [B('plank-l', 150, 196), B('wheel', 40, 196), B('wheel', 150, 196), B('wheel', 260, 196), B('bolt', 40, 196), B('bolt', 150, 196), B('bolt', 260, 196)],
        bad: [B('plank-s', 150, 196), B('wheel', 100, 196), B('wheel', 200, 196), B('bolt', 100, 196), B('bolt', 200, 196)],
        say: 'f4-intro', hints: ['f4-hint'],
      },
    ],
  },
  {
    id: 'huset', name: 'Huset', mission: 'house', pic: 'bilder/uppdrag-huset.svg', color: '#c9543a', say: 'huset-intro',
    levels: [
      {
        name: 'Ett tak', idea: 'Ett tak håller regnet borta.',
        ground: flat(), test: { rain: { x0: 300, x1: 700 }, limit: 2 }, zone: [150, 60, 850, 560],
        parts: [B('block', 400, 535, 0, { fixed: true }), B('block', 400, 485, 0, { fixed: true }), B('block', 600, 535, 0, { fixed: true }), B('block', 600, 485, 0, { fixed: true }),
          B('igelkott', 470, 540, 0, { fixed: true }), B('kanin', 532, 537, 0, { fixed: true }), B('plank-l', 220, 552, 0, { movable: true })],
        box: {},
        solution: [B('plank-l', 500, 452)],
        bad: [B('plank-l', 220, 552)],
        say: 'h1-intro', hints: ['h1-hint'],
      },
      {
        name: 'Väggar och tak', idea: 'Väggar bär upp taket.',
        ground: flat(), test: { rain: { x0: 280, x1: 720 }, limit: 2 }, zone: [150, 60, 850, 560],
        parts: [B('igelkott', 470, 540, 0, { fixed: true }), B('kanin', 532, 537, 0, { fixed: true })],
        box: { block: 6, 'plank-l': 1, roof: 1 },
        solution: [B('block', 400, 535), B('block', 400, 485), B('block', 600, 535), B('block', 600, 485), B('plank-l', 500, 452), B('roof', 500, 444 - 70 / 3)],
        bad: [B('block', 400, 535), B('block', 600, 535), B('plank-l', 500, 502)].slice(0, 2),
        say: 'h2-intro', hints: ['h2-hint'],
      },
      {
        name: 'Snett regn', idea: 'En vägg stoppar regn som blåser in från sidan.',
        ground: flat(), test: { rain: { x0: 120, x1: 700, vx: 8, rate: 3 }, limit: 2 }, zone: [150, 60, 850, 560],
        parts: [B('plank-s', 620, 500, Math.PI / 2, { fixed: true, static: true }), B('plank-l', 500, 432, 0, { fixed: true, static: true }),
          B('igelkott', 470, 540, 0, { fixed: true }), B('kanin', 532, 537, 0, { fixed: true })],
        box: { block: 4, 'plank-s': 1, 'plank-l': 1 },
        solution: [B('block', 347, 535), B('block', 347, 485), B('block', 347, 435)],
        bad: [B('block', 653, 535), B('block', 653, 485), B('block', 653, 435)],
        say: 'h3-intro', hints: ['h3-hint'],
      },
      {
        name: 'Jordskalv', idea: 'Bultar håller ihop huset när marken skakar.',
        ground: flat(), test: { rain: { x0: 280, x1: 720 }, shake: 1, limit: 2 }, zone: [150, 60, 850, 560],
        parts: [B('igelkott', 470, 540, 0, { fixed: true }), B('kanin', 532, 537, 0, { fixed: true })],
        box: { 'plank-s': 3, 'plank-l': 1, roof: 1, bolt: 6 },
        solution: [B('plank-s', 400, 500, Math.PI / 2), B('plank-s', 600, 500, Math.PI / 2), B('plank-l', 500, 432),
          B('bolt', 400, 559), B('bolt', 600, 559), B('bolt', 400, 440), B('bolt', 600, 440)],
        bad: [B('plank-s', 400, 500, Math.PI / 2), B('plank-s', 600, 500, Math.PI / 2), B('plank-l', 500, 432)],
        say: 'h4-intro', hints: ['h4-hint'],
      },
    ],
  },
];

// The open site: a meadow, a river and a far bank
export const FREE = {
  id: 'fritt', name: 'Fritt bygge', mission: 'free', groundY: 560,
  ground: [rect(0, 560, 600, 700), rect(780, 560, 1000, 700)], water: { x0: 600, x1: 780, y: 630 },
  test: { truck: { x: 60, y: 560 }, goalX: 960, waterY: 640, rain: { x0: 60, x1: 960 } },
  zone: [20, 20, 980, 690],
};

// every level gets its mission's kind, an id and its ground line
MISSIONS.forEach((m, mi) => m.levels.forEach((l, li) => {
  l.mission = m.mission;
  l.id = `${m.id}-${li + 1}`;
  l.index = mi * 4 + li + 1;
  l.seed = 11 + l.index;
  l.groundY ??= 560;
  l.zone ??= [20, 20, 980, 690];
}));
export const LEVELS = MISSIONS.flatMap((m) => m.levels);
