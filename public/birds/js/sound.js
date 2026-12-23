// All sound is synthesised here. Nothing plays until someone presses a button.
let ac, out, an, bins, playing = 0, fake = null;
export const sound = { on: false };

function start() {
  if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); out = ac.createGain(); out.gain.value = .5; an = ac.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = .55; bins = new Uint8Array(an.frequencyBinCount); out.connect(ac.destination); }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}
function noise(sec) { const b = ac.createBuffer(1, ac.sampleRate * sec, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ac.createBufferSource(); s.buffer = b; return s; }

// A wing passing the microphone: filtered noise with a few fast beats in it.
export function whoosh(strength = 1) {
  if (!sound.on || !start()) return;
  const t = ac.currentTime, n = noise(1.3), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null;
  f.type = 'bandpass'; f.Q.value = .8; f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(1900, t + .32); f.frequency.exponentialRampToValueAtTime(220, t + 1.15);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.55 * strength, t + .22);
  for (let i = 0; i < 6; i++) { g.gain.linearRampToValueAtTime(.2 * strength * (1 - i / 7), t + .3 + i * .1); g.gain.linearRampToValueAtTime(.42 * strength * (1 - i / 6.2), t + .35 + i * .1); }
  g.gain.linearRampToValueAtTime(0, t + 1.2); n.connect(f); f.connect(g);
  if (p) { p.pan.setValueAtTime(-.7, t); p.pan.linearRampToValueAtTime(.7, t + 1); g.connect(p); p.connect(out); } else g.connect(out);
  n.start(t); n.stop(t + 1.3);
}
export function flick() {
  if (!sound.on || !start()) return;
  const t = ac.currentTime, n = noise(.12), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'highpass'; f.frequency.value = 2400;
  g.gain.setValueAtTime(.16, t); g.gain.exponentialRampToValueAtTime(.001, t + .11); n.connect(f); f.connect(g); g.connect(out); n.start(t);
}

// [start, length, contour of Hz, loudness]
const COO = [[0, .95, [430, 470, 640, 560, 480], .9], [1.2, .62, [495, 505, 480], .8], [2.05, .62, [495, 505, 478], .75], [2.9, .66, [492, 500, 470], .7]];
const CRY = Array.from({ length: 11 }, (_, i) => [i * .27 + (i % 3) * .03, .15, [2600, 5200, 4300, 2300], .5]);

export function play(kind, done) {
  const notes = kind === 'song' ? COO : CRY, L = Math.max(...notes.map(n => n[0] + n[1])) + .3, id = ++playing; fake = { kind, notes, t0: performance.now() / 1000, L };
  if (start()) {
    const t = ac.currentTime + .05, bus = ac.createGain(); bus.connect(out); bus.connect(an);
    for (const [s, l, hz, v] of notes) {
      const g = ac.createGain(); g.gain.setValueAtTime(0, t + s); g.gain.linearRampToValueAtTime(v * .5, t + s + l * .2); g.gain.linearRampToValueAtTime(v * .42, t + s + l * .7); g.gain.linearRampToValueAtTime(0, t + s + l); g.connect(bus);
      for (const [m, a, type] of kind === 'song' ? [[1, 1, 'sine'], [2, .13, 'sine'], [3, .04, 'sine']] : [[1, .5, 'sawtooth'], [1.013, .35, 'square']]) {
        const o = ac.createOscillator(), ga = ac.createGain(); o.type = type; ga.gain.value = a * (kind === 'song' ? .8 : .22); o.frequency.setValueAtTime(hz[0] * m, t + s); hz.forEach((h, i) => i && o.frequency.linearRampToValueAtTime(h * m, t + s + l * i / (hz.length - 1))); o.connect(ga); ga.connect(g); o.start(t + s); o.stop(t + s + l + .02);
      }
      const n = noise(l), f = ac.createBiquadFilter(), ng = ac.createGain(); f.type = 'bandpass'; f.frequency.value = hz[1]; f.Q.value = kind === 'song' ? 6 : 1.2; ng.gain.value = kind === 'song' ? .1 : .3; n.connect(f); f.connect(ng); ng.connect(g); n.start(t + s);
    }
  }
  setTimeout(() => { if (id === playing) { fake = null; done && done(); } }, L * 1000 + 250);
}
export const hush = () => { playing++; fake = null; if (out && ac) { const g = out.gain; g.cancelScheduledValues(ac.currentTime); } };

// 32 log-spaced bands, 0 to 1. Read from the analyser, or worked out from the notes if audio is blocked.
const B = new Float32Array(32), edge = i => 260 * Math.pow(32, i / 32);
export function bands(now) {
  if (!fake) { for (let i = 0; i < 32; i++) B[i] *= .8; return B; }
  let live = false;
  if (ac && ac.state === 'running') { an.getByteFrequencyData(bins); const w = ac.sampleRate / an.fftSize; for (let i = 0; i < 32; i++) { let m = 0; for (let k = Math.max(1, edge(i) / w | 0); k <= edge(i + 1) / w; k++) m = Math.max(m, bins[k]); m = Math.max(0, m / 255 - .34) * 1.5; if (m > .05) live = true; B[i] = Math.min(1, m); } }
  if (!live && !(ac && ac.state === 'running')) {
    const t = now - fake.t0; for (let i = 0; i < 32; i++) { let m = 0; const c = edge(i + .5); for (const [s, l, hz, v] of fake.notes) { const u = (t - s) / l; if (u < 0 || u > 1) continue; const x = u * (hz.length - 1), j = Math.min(hz.length - 2, x | 0), f = hz[j] + (hz[j + 1] - hz[j]) * (x - j); for (const [h, a] of [[1, 1], [2, .5], [3, .25]]) m = Math.max(m, a * v * Math.sin(Math.PI * u) * Math.exp(-((Math.log2(c / (f * h))) ** 2) * 26)); } B[i] = m; }
  }
  return B;
}
