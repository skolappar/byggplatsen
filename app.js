// Kottens byggplats: the screens, Kotten's voice, progress and saved builds on this device, and
// Skolappar's play events. The site itself (drawing, dragging, the test) is build.js.
import { MISSIONS, LEVELS, FREE } from './levels.js';
import { createSite } from './build.js';
import { sfx, setSound } from './sound.js';

const $ = (id) => document.getElementById(id);
const KEY = 'byggplatsen.v1';
const SAVES = 'byggplatsen.saves';

// ---- on this device only: progress, settings and saved builds ----
function read(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } }
const store = { get: () => read(KEY, {}), set(patch) { write(KEY, { ...this.get(), ...patch }); } };

// ---- Skolappar's snippet (kotten.js), if it is there ----
const report = (name, value) => window.skolappar?.event(name, value);

// ---- a tap is a press at once ----
// Chrome drops the click of a tap that comes soon after a drag on the canvas (a child places a part and
// taps Testa straight away), so a finger lifted on the button it went down on presses it, and the
// browser's own click that may follow is ignored.
(() => {
  let downOn = null, pressed = null, pressedAt = 0;
  const target = (e) => e.target.closest?.('button:not(.part-btn), summary');
  document.addEventListener('pointerdown', (e) => { downOn = e.pointerType === 'mouse' ? null : target(e); }, true);
  document.addEventListener('pointerup', (e) => {
    const el = downOn; downOn = null;
    if (!el || e.pointerType === 'mouse' || el.disabled) return;
    const at = document.elementFromPoint(e.clientX, e.clientY);
    if (!at || !el.contains(at)) return;
    pressed = el; pressedAt = performance.now();
    el.click();
  }, true);
  document.addEventListener('pointercancel', () => { downOn = null; }, true);
  document.addEventListener('click', (e) => {
    if (!e.isTrusted || !pressed) return;
    if (performance.now() - pressedAt < 800 && e.detail > 0) { e.preventDefault(); e.stopImmediatePropagation(); }
    pressed = null;
  }, true);
})();

// ---- the revision on the gate ----
(() => {
  const meta = (n) => document.querySelector(`meta[name="skolappar:${n}"]`)?.content?.trim();
  if (meta('version')) $('version').textContent = `Version ${meta('version')}${meta('updated') ? ` · uppdaterad ${meta('updated')}` : ''}`;
})();

// ---- sound and Kotten's recorded voice (ljud/<id>.mp3; no browser speech) ----
let soundOn = store.get().sound !== false;
setSound(soundOn);
let LINES = {};
fetch('ljud/lines.json').then((r) => r.json()).then((list) => { LINES = Object.fromEntries(list.map((l) => [l.id, l.text])); }).catch(() => {});
let playing = null, queue = [], bubbleTimer = 0, current = null;
const MOODS = { hej: 'hej', vantar: 'vantar', granskar: 'granskar', godkand: 'godkand', jublar: 'jublar', gillar: 'gillar', forsok: 'forsok' };

function showBubble(id, mood) {
  const text = LINES[id];
  if (!text || $('build').hidden) return;
  $('bubble-text').textContent = text;
  $('bubble-img').src = `bilder/kotten-${MOODS[mood] || 'hej'}.svg`;
  $('bubble').hidden = false;
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => { $('bubble').hidden = true; }, Math.max(6000, text.length * 85));
}
function say(id, mood = 'hej', { bubble = true } = {}) {
  queue = [];
  current = { id, mood };
  if (bubble) showBubble(id, mood);
  play(id);
}
function sayThen(ids, mood) {
  if (!ids.length) return;
  say(ids[0], mood);
  queue = ids.slice(1).map((id) => ({ id, mood }));
}
function play(id) {
  if (playing) { playing.onended = null; playing.pause(); playing = null; }
  if (!soundOn) return;
  const a = new Audio(`ljud/${id}.mp3`);
  playing = a;
  a.onended = () => {
    if (playing !== a) return;
    playing = null;
    const next = queue.shift();
    if (next) setTimeout(() => { if (!playing) { current = next; showBubble(next.id, next.mood); play(next.id); } }, 350);
  };
  a.play().catch(() => { if (playing === a) playing = null; });
}
function hush() { queue = []; if (playing) { playing.onended = null; playing.pause(); playing = null; } }

function paintSound() {
  $('sound').textContent = soundOn ? '🔊' : '🔇';
  $('sound').setAttribute('aria-pressed', String(soundOn));
  $('sound').setAttribute('aria-label', soundOn ? 'Ljud på' : 'Ljud av');
}
$('sound').addEventListener('click', () => {
  soundOn = !soundOn;
  setSound(soundOn);
  store.set({ sound: soundOn });
  if (!soundOn) { hush(); report('sound_off'); } else sfx.click();
  paintSound();
});
$('say').addEventListener('click', () => { if (current) { const q = queue; say(current.id, current.mood); queue = q; } else say('hej'); });

// ---- screens ----
const screens = ['hub', 'levels', 'build', 'mine'];
let screen = 'hub';
let backTo = null;
function show(name, title = '') {
  screen = name;
  screens.forEach((s) => { $(s).hidden = s !== name; });
  $(name).scrollTop = 0;
  if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
  document.querySelector('.app').scrollTop = 0;
  $('back').hidden = name === 'hub';
  $('bar-title').textContent = title;
  $('bar-title').hidden = name === 'hub';
  $('dots').replaceChildren();
  $('total').textContent = name === 'hub' ? totalStars() : '';
  if (name !== 'build') { site.close(); $('bubble').hidden = true; }
}
$('back').addEventListener('click', () => {
  sfx.click();
  hush();
  if (screen === 'build' && backTo) backTo(); else if (screen === 'levels' || screen === 'mine' || screen === 'build') openHub();
});

// ---- the site ----
let mission = null, levelIndex = 0, level = null, isFree = false;
let told = new Set(store.get().told || []);
function tell(id) { if (told.has(id)) return; told.add(id); store.set({ told: [...told] }); setTimeout(() => say(id, 'granskar'), 500); }

const site = createSite({
  unlock() {},
  onChange() {},
  onSelect(p) { if (p.type !== 'bolt') tell('hur-vrid'); },
  onPlace(p) { if (p.type === 'bolt') tell('hur-bult'); },
  onTrash() {},
  onRotate() {},
  onTestKey() { if (!$('test').hidden) startTest(); },
  onPhase(name) { const id = { wind: 'vind', shake: 'skak', rain: 'regn' }[name]; if (id) say(id, 'granskar'); hud(name); },
  onTestStart() {},
  onTestDone(result) { showResult(result); },
});
window.__bygg = { site, LEVELS, MISSIONS, FREE, openLevel: (i) => openLevel(MISSIONS[Math.floor(i / 4)], i % 4), openFree: () => openFree() };

function hud(now) {
  const h = $('hud');
  const sim = site.S.sim;
  const want = [];
  if (sim) {
    if (sim.truck) want.push(['truck', '🚚']);
    if (sim.test.wind) want.push(['wind', '🌬️']);
    if (sim.test.shake) want.push(['shake', '〰️']);
    if (sim.test.rain && (level.mission === 'house' || sim.test.rain === FREE.test.rain && site.S.switches.rain)) want.push(['rain', '🌧️']);
  }
  h.replaceChildren(...want.map(([k, icon]) => { const s = document.createElement('span'); s.textContent = icon; if (k === now || (k === 'truck' && !now)) s.className = 'now'; return s; }));
}

function setDots() {
  const d = $('dots');
  d.replaceChildren();
  if (isFree || !mission) return;
  const done = store.get().done || {};
  mission.levels.forEach((l, i) => { const s = document.createElement('span'); if (done[l.id]) s.classList.add('done'); if (i === levelIndex) s.classList.add('now'); d.append(s); });
}

function buildMode(on) {
  $('palette').hidden = !on || !(isFree || Object.keys(level.box || {}).length);
  $('actions').querySelectorAll('.tool').forEach((b) => { b.hidden = !on; });
  $('save').hidden = !on || !isFree;
  $('test').hidden = !on;
  $('stop').hidden = on;
  $('switches').hidden = !on || !isFree;
  if (on) $('hud').replaceChildren();
}

function openLevel(m, i) {
  mission = m; levelIndex = i; level = m.levels[i]; isFree = false;
  backTo = () => openMission(m);
  show('build', `${m.name} ${i + 1} · ${level.name}`);
  $('result').hidden = true;
  site.open(level, { ghost: i === 0 });
  buildMode(true);
  setDots();
  report('round_start');
  report('level', level.index);
  say(level.say, 'hej');
}

function openFree(parts = null) {
  mission = null; level = FREE; isFree = true;
  backTo = null;
  show('build', 'Fritt bygge');
  $('result').hidden = true;
  site.open(FREE, { free: true, parts });
  for (const b of $('switches').querySelectorAll('.switch')) b.setAttribute('aria-pressed', String(!!site.S.switches[b.dataset.sw]));
  buildMode(true);
  say(parts ? 'mina-intro' : 'fritt-intro', 'hej');
  if (!parts) setTimeout(() => tell('hur-dra'), 200);
}
for (const b of $('switches').querySelectorAll('.switch')) {
  b.addEventListener('click', () => {
    const k = b.dataset.sw;
    site.S.switches[k] = !site.S.switches[k];
    b.setAttribute('aria-pressed', String(site.S.switches[k]));
    sfx.click();
  });
}

let freeRound = false;
function startTest() {
  hush();
  $('bubble').hidden = true;
  if (isFree) { report('round_start'); freeRound = true; }
  site.startTest();
  buildMode(false);
  hud(null);
  if (!told.has('testa')) tell('testa');
}
$('test').addEventListener('click', startTest);
$('stop').addEventListener('click', rebuild);

function rebuild() {
  hush();
  site.stopTest();
  $('result').hidden = true;
  buildMode(true);
  if (!isFree && site.S.fails >= 2) site.setGhost(true);
  site.renderPalette();
  if (isFree && freeRound) { report('round_done', 100); freeRound = false; }
  sfx.click();
}

// ---- the result ----
const REASON = {
  splash: ['Plask!', 'plask'], stuck: ['Den fastnade', 'fastnade'], loose: ['Hjulet lossnade', 'lost-hjul'],
  passenger: ['Igelkotten ramlade av', 'passagerare'], wet: ['Djuren blev blöta', 'blot'], short: ['Inte högt nog', 'for-lagt'],
  fell: ['Oj då!', 'oj-1'], timeout: ['Hoppsan!', 'oj-2'],
};
let cheer = 0;
function button(text, cls, fn, label) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = cls; b.innerHTML = text;
  if (label) b.setAttribute('aria-label', label);
  b.addEventListener('click', fn);
  return b;
}
function showResult(result) {
  $('bubble').hidden = true;
  $('stop').hidden = true;
  const box = $('result-buttons');
  box.replaceChildren();
  $('result').hidden = false;
  const mark = $('result-mark');
  if (isFree) {
    $('result-img').src = 'bilder/kotten-gillar.svg';
    mark.className = 'result-mark ok'; mark.textContent = '✓';
    $('result-title').textContent = 'Vilket bygge!';
    $('result-stars').textContent = '';
    $('result-text').textContent = site.S.sim?.truck ? ({ over: 'Lastbilen kom över! 🚚', splash: 'Lastbilen åkte i vattnet – plask!' }[result.reason] || 'Lastbilen kom inte hela vägen.') : 'Bygg mer, eller spara ditt bygge.';
    box.append(button('↺ Bygg om', 'primary secondary', rebuild), button('💾 Spara', 'primary', () => { saveBuild(); rebuild(); }, 'Spara bygget'));
    say('fritt-klart', 'gillar', { bubble: false });
    if (freeRound) { report('round_done', 100); freeRound = false; }
    box.firstChild.focus({ preventScroll: true });
    return;
  }
  if (result.ok) {
    const used = site.childParts().filter((p) => p.fromBox || !p.fixed).length;
    const par = level.solution.length;
    const stars = used <= par ? 3 : 2;
    const done = store.get().done || {};
    const firstAll = !mission.levels.every((l) => done[l.id]);
    done[level.id] = Math.max(done[level.id] || 0, stars);
    store.set({ done });
    const pct = Math.max(40, 100 - 20 * site.S.fails);
    report('round_done', pct);
    $('result-img').src = 'bilder/kotten-jublar.svg';
    mark.className = 'result-mark ok'; mark.textContent = '✓';
    $('result-title').textContent = { over: 'Lastbilen kom över!', stands: 'Tornet står!', finish: 'I mål!', dry: 'Djuren är torra!' }[result.reason] || 'Det höll!';
    $('result-stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    $('result-text').textContent = level.idea;
    const next = levelIndex + 1 < mission.levels.length;
    box.append(
      button('↺ Bygg om', 'primary secondary', rebuild, 'Bygg om'),
      next ? button('Nästa ▶', 'primary', () => openLevel(mission, levelIndex + 1), 'Nästa nivå') : button('Klart ✓', 'primary', () => openMission(mission), 'Tillbaka till uppdraget'),
    );
    const all = mission.levels.every((l) => done[l.id]);
    say(all && firstAll ? 'alla-klara' : `lyckat-${(cheer++ % 3) + 1}`, 'jublar', { bubble: false });
    setDots();
    box.lastChild.focus({ preventScroll: true });
    return;
  }
  site.S.fails++;
  report('hint');
  const [title, line] = REASON[result.reason] || REASON.fell;
  const vehicleStuck = result.reason === 'stuck' && level.mission === 'vehicle';
  $('result-img').src = 'bilder/kotten-forsok.svg';
  mark.className = 'result-mark no'; mark.textContent = '!';
  $('result-title').textContent = vehicleStuck ? 'Bilen stannade' : title;
  $('result-stars').textContent = '';
  const lineId = vehicleStuck ? 'bil-fast' : result.reason === 'fell' && site.S.fails % 2 === 0 ? 'oj-2' : line;
  const help = site.S.fails >= 2 ? 'spoke' : level.hints[0];
  $('result-text').textContent = LINES[help] || '';
  box.append(button('↺ Bygg om!', 'primary', rebuild, 'Bygg om'));
  sayThen([lineId, help], 'forsok');
  box.firstChild.focus({ preventScroll: true });
}

// ---- saved builds ----
function saveBuild() {
  const parts = site.childParts().map(({ type, x, y, a }) => ({ type, x, y, a }));
  if (!parts.length) return;
  const saves = read(SAVES, []);
  saves.unshift({ id: Date.now().toString(36), at: new Date().toISOString(), parts, img: site.snapshotImage() });
  while (saves.length > 24) saves.pop();
  if (!write(SAVES, saves)) { saves.pop(); write(SAVES, saves); }
  sfx.cheer();
  say('sparat', 'gillar');
}
$('save').addEventListener('click', () => { saveBuild(); });

function openMine() {
  show('mine', 'Mina byggen');
  const saves = read(SAVES, []);
  const box = $('saves');
  box.replaceChildren();
  $('mine-empty').hidden = saves.length > 0;
  say(saves.length ? 'mina-intro' : 'mina-tomt', 'hej', { bubble: false });
  for (const s of saves) {
    const el = document.createElement('div');
    el.className = 'save';
    const open = document.createElement('button');
    open.type = 'button'; open.className = 'open';
    const when = new Date(s.at);
    open.setAttribute('aria-label', `Öppna bygget från ${when.toLocaleDateString('sv-SE')}`);
    const img = document.createElement('img'); img.src = s.img; img.alt = '';
    const t = document.createElement('span'); t.className = 'when';
    t.textContent = `${when.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })} ${when.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })} · ${s.parts.length} delar`;
    open.append(img, t);
    open.addEventListener('click', () => { sfx.click(); openFree(s.parts); backTo = openMine; });
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'del'; del.setAttribute('aria-label', 'Ta bort bygget');
    del.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    del.addEventListener('click', () => {
      if (!del.classList.contains('sure')) {
        del.classList.add('sure'); del.setAttribute('aria-label', 'Tryck igen för att ta bort');
        del.innerHTML = '<span aria-hidden="true" style="font-size:1.4em;font-weight:900">✓</span>';
        sfx.click();
        setTimeout(() => { if (del.isConnected && del.classList.contains('sure')) { del.classList.remove('sure'); del.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'; del.setAttribute('aria-label', 'Ta bort bygget'); } }, 3500);
        return;
      }
      write(SAVES, read(SAVES, []).filter((x) => x.id !== s.id));
      sfx.trash();
      say('borta', 'hej', { bubble: false });
      openMine();
    });
    el.append(open, del);
    box.append(el);
  }
}
$('go-free').addEventListener('click', () => openFree());

// ---- the gate and the missions ----
function totalStars() {
  const done = store.get().done || {};
  const n = Object.values(done).reduce((s, v) => s + v, 0);
  return n ? `★ ${n}` : '';
}
function openHub() {
  show('hub');
  const done = store.get().done || {};
  const cards = $('cards');
  cards.replaceChildren();
  for (const m of MISSIONS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'card';
    b.style.color = m.color;
    const n = m.levels.filter((l) => done[l.id]).length;
    b.setAttribute('aria-label', `${m.name}, ${n} av ${m.levels.length} klara`);
    b.innerHTML = `<img src="${m.pic}" alt=""><span class="card-body"><span class="card-name" style="color:var(--ink)">${m.name}</span><span class="pips">${m.levels.map((l) => `<span class="${done[l.id] ? 'done' : ''}"></span>`).join('')}</span></span>`;
    b.addEventListener('click', () => { sfx.click(); openMission(m); });
    cards.append(b);
  }
  const free = document.createElement('button');
  free.type = 'button'; free.className = 'card free';
  free.setAttribute('aria-label', 'Fritt bygge');
  free.innerHTML = '<img src="bilder/uppdrag-fritt.svg" alt=""><span class="card-body"><span class="card-name">Fritt bygge</span></span>';
  free.addEventListener('click', () => { sfx.click(); openFree(); });
  const mine = document.createElement('button');
  mine.type = 'button'; mine.className = 'card free';
  const count = read(SAVES, []).length;
  mine.setAttribute('aria-label', `Mina byggen, ${count} sparade`);
  mine.innerHTML = `<span class="card-pic" aria-hidden="true">${count ? '' : '<img src="bilder/kotten-gillar.svg" alt="" style="width:45%;aspect-ratio:1;object-fit:contain;background:none">'}</span><span class="card-body"><span class="card-name">Mina byggen</span>${count ? `<span class="pips" style="color:var(--brand)">${count}</span>` : ''}</span>`;
  if (count) {
    const first = read(SAVES, [])[0];
    const pic = mine.querySelector('.card-pic');
    pic.style.background = `url(${first.img}) center / cover`;
  }
  mine.addEventListener('click', () => { sfx.click(); openMine(); });
  cards.append(free, mine);
}

function openMission(m) {
  mission = m;
  show('levels', m.name);
  $('mission-pic').src = m.pic;
  $('mission-name').textContent = m.name;
  const done = store.get().done || {};
  const grid = $('level-grid');
  grid.replaceChildren();
  const next = m.levels.findIndex((l) => !done[l.id]);
  m.levels.forEach((l, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = `level${i === next ? ' next' : ''}`;
    b.setAttribute('aria-label', `Nivå ${i + 1}: ${l.name}${done[l.id] ? ', klar' : ''}`);
    const c = site.thumbnail(l, 320, 180);
    const num = document.createElement('span'); num.className = 'num'; num.textContent = String(i + 1);
    const body = document.createElement('span'); body.className = 'lv-body';
    body.innerHTML = `<span class="lv-name">${l.name}</span><span class="lv-stars">${done[l.id] ? '★'.repeat(done[l.id]) + '☆'.repeat(3 - done[l.id]) : ''}</span>`;
    b.append(c, num, body);
    if (done[l.id]) { const ck = document.createElement('span'); ck.className = 'lv-check'; ck.textContent = '✓'; ck.setAttribute('aria-hidden', 'true'); b.append(ck); }
    b.addEventListener('click', () => { sfx.click(); openLevel(m, i); });
    grid.append(b);
  });
  say(m.say, 'hej', { bubble: false });
}

paintSound();
openHub();
