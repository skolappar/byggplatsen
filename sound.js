// Sounds made in the browser with Web Audio: no files, no licence, works offline. They start only
// after a tap (the first call creates the audio context) and are silent when sound is off.
let ctx = null;
let on = true;
let master = null;
let noiseBuf = null;
let rainNode = null;

export function setSound(v) { on = v; if (!v) stopRain(); }
export function soundOn() { return on; }

function ac() {
  if (!on) return null;
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.7; master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch { return null; }
}
function noise() {
  if (noiseBuf) return noiseBuf;
  const len = ctx.sampleRate * 1.5;
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  let seed = 3;
  for (let i = 0; i < len; i++) { seed = (seed * 16807) % 2147483647; d[i] = (seed / 2147483647) * 2 - 1; }
  return noiseBuf;
}
function env(g, at, peak, attack, decay) {
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
}
function tone(type, f0, f1, at, dur, peak = 0.2) {
  const a = ctx, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, at);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, at + dur);
  env(g, at, peak, 0.01, dur);
  o.connect(g).connect(master); o.start(at); o.stop(at + dur + 0.05);
}
function burst(at, dur, freq, q = 1, peak = 0.3, type = 'bandpass') {
  const a = ctx, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = noise(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  env(g, at, peak, 0.005, dur);
  s.connect(f).connect(g).connect(master); s.start(at, Math.random() * 0.5); s.stop(at + dur + 0.05);
}

export const sfx = {
  // a part is put down: a knock on wood
  hammer() { if (!ac()) return; const t = ctx.currentTime; tone('triangle', 180, 90, t, 0.09, 0.35); burst(t, 0.05, 1800, 2, 0.18); },
  click() { if (!ac()) return; const t = ctx.currentTime; tone('square', 900, 700, t, 0.04, 0.06); },
  pick() { if (!ac()) return; const t = ctx.currentTime; tone('sine', 500, 760, t, 0.08, 0.12); },
  bolt() { if (!ac()) return; const t = ctx.currentTime; for (let i = 0; i < 3; i++) tone('square', 1300 - i * 120, 900, t + i * 0.05, 0.03, 0.05); tone('triangle', 240, 120, t + 0.16, 0.08, 0.25); },
  creak() { if (!ac()) return; const t = ctx.currentTime; tone('sawtooth', 140, 210, t, 0.12, 0.05); },
  trash() { if (!ac()) return; const t = ctx.currentTime; tone('triangle', 400, 120, t, 0.2, 0.2); burst(t + 0.05, 0.15, 600, 1, 0.2); },
  splash() { if (!ac()) return; const t = ctx.currentTime; burst(t, 0.6, 900, 0.6, 0.5); burst(t + 0.05, 0.9, 2500, 0.8, 0.25); tone('sine', 300, 80, t, 0.3, 0.2); },
  honk() { if (!ac()) return; const t = ctx.currentTime; for (const [d, f] of [[0, 392], [0.2, 392]]) { tone('square', f, null, t + d, 0.14, 0.09); tone('square', f * 1.26, null, t + d, 0.14, 0.07); } },
  crash() { if (!ac()) return; const t = ctx.currentTime; burst(t, 0.5, 300, 0.7, 0.5, 'lowpass'); tone('triangle', 120, 40, t, 0.4, 0.35); for (let i = 0; i < 4; i++) tone('triangle', 260 - i * 30, 120, t + 0.08 * i + 0.05, 0.07, 0.18); },
  thud() { if (!ac()) return; const t = ctx.currentTime; tone('sine', 110, 50, t, 0.15, 0.25); },
  cheer() {
    if (!ac()) return; const t = ctx.currentTime;
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, null, t + i * 0.09, 0.25, 0.18));
    for (let i = 0; i < 8; i++) tone('sine', 1800 + i * 220, 2600, t + 0.45 + i * 0.05, 0.08, 0.05);
  },
  oops() { if (!ac()) return; const t = ctx.currentTime; tone('sine', 520, 300, t, 0.25, 0.18); tone('sine', 390, 200, t + 0.25, 0.35, 0.16); },
  wind() { if (!ac()) return; const t = ctx.currentTime; burst(t, 2.5, 500, 0.4, 0.18); burst(t + 0.8, 2.2, 800, 0.5, 0.12); },
  rumble() { if (!ac()) return; const t = ctx.currentTime; burst(t, 0.35, 120, 0.8, 0.45, 'lowpass'); },
  patter() { if (!ac()) return; const t = ctx.currentTime; burst(t, 0.03, 3000, 3, 0.08); },
  drip() { if (!ac()) return; const t = ctx.currentTime; tone('sine', 1200, 500, t, 0.08, 0.06); },
};

export function startRain() {
  if (!ac() || rainNode) return;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise(); s.loop = true; f.type = 'highpass'; f.frequency.value = 2500; g.gain.value = 0.0001;
  g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.6);
  s.connect(f).connect(g).connect(master); s.start();
  rainNode = { s, g };
}
export function stopRain() {
  if (!rainNode || !ctx) return;
  const { s, g } = rainNode; rainNode = null;
  try { g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.4); s.stop(ctx.currentTime + 0.5); } catch { /* already stopped */ }
}
