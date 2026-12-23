import { clamp, mix, smooth, basis, add, mul, dot, hex } from './gl.js';
import { createRenderer } from './render.js';
import { createFlight } from './flight.js';
import * as forms from './forms.js';
import * as snd from './sound.js';
import { LIFE, GROUPS } from './life.js';
import { PHOTOS } from './photos.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], root = document.documentElement;
const params = new URLSearchParams(location.search), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const small = Math.min(innerWidth, innerHeight) < 620 || (navigator.hardwareConcurrency || 8) <= 4 && matchMedia('(pointer:coarse)').matches;
const N = +params.get('n') || (small ? 5200 : 9000);

/* ---------- scenes ---------- */
const L = (o) => ({ fogK: .1, ...o, keyC: mul(hex(o.keyC), o.kp), rimC: mul(hex(o.rimC), o.rp), sky: mul(hex(o.sky), o.sp), ground: mul(hex(o.ground), o.gp), fog: hex(o.fog) });
const SCENES = [
  { id: 'home', nav: 'Home', word: 'Saksham', form: 'bird', wears: 'Dressed as an Anna’s hummingbird', label: 'A hummingbird built from thousands of feathers',
    cam: { d: 4.9, yaw: .1, pitch: .17, at: [.08, .1, 0] }, blur: 9, extent: 1.75, look: L({ key: [-.35, .75, .6], keyC: '#fff3dc', kp: 1.55, rim: [.75, .35, -.55], rimC: '#fffbe8', rp: 1.2, sky: '#d5e6cf', sp: .8, ground: '#5d7a5e', gp: .55, fog: '#b7caae' }) },
  { id: 'show', nav: 'Photos', word: '', form: 'show', wears: 'Dressed as a satin bowerbird, the collector', label: 'A full-screen photo surrounded by feathers. Click for the next one',
    cam: { d: 5, yaw: 0, pitch: 0, at: [0, 0, 0] }, blur: 5, extent: 2.7, look: L({ fogK: 0, key: [-.32, .5, .8], keyC: '#fffaf2', kp: .62, rim: [.6, .5, -.4], rimC: '#cfe6ff', rp: .5, sky: '#ffffff', sp: .4, ground: '#ffffff', gp: .28, fog: '#101820' }) },
  { id: 'smn2', nav: 'SMN2', word: 'SMN2', form: 'helix', wears: 'Dressed as a scarlet macaw', label: 'A double helix built from blue, gold and scarlet feathers',
    cam: { d: 4.7, yaw: .2, pitch: -.04, at: [.1, 0, 0] }, blur: 15, extent: 3, look: L({ key: [-.6, .5, .62], keyC: '#fff6da', kp: 1.7, rim: [.8, .1, -.5], rimC: '#fff0b0', rp: 1.4, sky: '#ffe9a8', sp: .75, ground: '#c77a10', gp: .55, fog: '#f7b920', fogK: .22 }) },
  { id: 'h5n1', nav: 'H5N1', word: 'H5N1', form: 'virion', wears: 'Dressed as a red-crowned crane', label: 'A flu virus built from white feathers with scarlet spikes',
    cam: { d: 5.5, yaw: 0, pitch: .12, at: [0, 0, 0] }, blur: 13, extent: 1.6, look: L({ key: [-.55, .65, .52], keyC: '#fff1e6', kp: 1.6, rim: [.85, -.1, -.4], rimC: '#ff6a5a', rp: 1.5, sky: '#d98a86', sp: .5, ground: '#5a0a18', gp: .7, fog: '#7a101e' }) },
  { id: 'hark', nav: 'Hark', word: 'Hark', form: 'dish', wears: 'Dressed as a mourning dove', label: 'A dish of feathers that rises with sound',
    cam: { d: 5.2, yaw: 0, pitch: .24, at: [0, -.05, 0] }, blur: 13, extent: 2.1, look: L({ key: [-.5, .5, .3], keyC: '#ffe6cf', kp: 1.35, rim: [.6, .35, -.7], rimC: '#ffc9d6', rp: 1.1, sky: '#e8c9c4', sp: .6, ground: '#6d4a5a', gp: .6, fog: '#cf9d94', fogK: .16 }) },
  { id: 'north', nav: 'Magnetism', word: 'North', form: 'compass', wears: 'Dressed as a European robin', label: 'Feathers streaming along the lines of a magnetic field',
    cam: { d: 5.6, yaw: 0, pitch: .1, at: [0, 0, 0] }, blur: 12, extent: 2.7, look: L({ key: [-.6, .55, .58], keyC: '#fff0dc', kp: 1.7, rim: [.7, .3, -.62], rimC: '#7fa8ff', rp: 2, sky: '#5a7fd6', sp: .5, ground: '#0a1440', gp: .9, fog: '#132a6b', fogK: .22 }) },
  { id: 'list', nav: 'Life list', word: '', form: 'flock', wears: 'Dressed as starlings', label: 'A flock of starlings',
    cam: { d: 4.4, yaw: 0, pitch: .02, at: [0, 0, 0] }, blur: 6, extent: 2.5, look: L({ key: [-.4, .5, .75], keyC: '#ffd9a8', kp: 1.2, rim: [.5, .1, -.85], rimC: '#ffb27a', rp: 1.5, sky: '#e08a6a', sp: .35, ground: '#5a2a4a', gp: .5, fog: '#f58a5c', fogK: .2 }) },
  { id: 'hello', nav: 'Say hello', word: 'Hi', form: 'egg', wears: 'Dressed as an American robin’s egg', label: 'An egg covered in blue feathers',
    cam: { d: 5, yaw: 0, pitch: .12, at: [0, 0, 0] }, blur: 12, extent: 1.5, look: L({ key: [-.55, .7, .5], keyC: '#fff0d6', kp: 1.6, rim: [.8, .1, -.5], rimC: '#ffc890', rp: 1.4, sky: '#d9b48a', sp: .55, ground: '#4a2a18', gp: .7, fog: '#6d4429' }) },
];
const byId = Object.fromEntries(SCENES.map((s, i) => [s.id, i])); Object.defineProperty(byId, 'album', { value: byId.show }); // an older link

/* ---------- boot ---------- */
const canvas = $('#feathers'), stage = $('#stage'), wordEl = $('#word');
$('#count').textContent = N.toLocaleString('en-US');
let R = null; try { R = createRenderer(canvas, N, small ? { plume: 512, shadow: 1024 } : { plume: 1024, shadow: 2048 }); } catch (e) { console.error(e); }
// Without WebGL the site becomes an ordinary page with all the same writing
function plain() {
  root.classList.add('plain'); $('#items').replaceChildren(...LIFE.map(x => { const li = document.createElement('li'); for (const [tag, v] of [['b', x.t + ' '], ['em', x.y], ['span', x.d]]) { const e = document.createElement(tag); e.textContent = v; li.append(e); } return li; }));
  $('#grid').replaceChildren(...PHOTOS.map(p => { const f = document.createElement('figure'), i = new Image(p.w, p.h), c = document.createElement('figcaption'); i.loading = 'lazy'; i.alt = p.t; i.src = `photos/${p.id}.jpg`; c.textContent = p.t + '. ' + p.d; f.append(i, c); return f; }));
}
if (!R) plain(); else run();

function run() {
  const flight = createFlight(N, R.data), made = {};
  const formOf = i => made[i] || (made[i] = Object.assign(forms[SCENES[i].form](N), { presence: 0 }));
  let cur = -1, t = 0, last = 0, dpr = Math.min(devicePixelRatio || 1, small ? 1.6 : 1.5), slow = 0, paused = false;
  // camera: everything is a spring, so a new destination never cuts
  const cam = { d: 5, yaw: .5, pitch: 0, at: [0, 0, 0], sx: 0, sy: 0, oy: 0, op: 0, vy: 0, vp: 0, roll: 0, rv: 0, fov: 0, fv: 0, blur: 9, extent: 2, whip: 0 };
  const mask = { to: [0, 0, 0, 0], at: null, nav: .1, head: .07 }, ruler = document.createElement('span'); ruler.className = 'ruler'; ruler.setAttribute('aria-hidden', 'true'); document.body.append(ruler);
  let look = null, center = [.5, .5];
  const ptr = { x: .3, y: .1, lx: .3, ly: .1, down: false, moved: 0, inside: false, wind: 0, wv: [0, 0, 0], sx: 0, sy: 0 };
  const ctx = { px: 0, py: 0, startle: 0, bands: null, world: [0, 0, 0], over: false, ro: [0, 0, 5], rd: [0, 0, -1], eye: [0, 0, 5], fwd: [0, 0, -1], from: [0, 0, 0], wind: 0, windV: [0, 0, 0], windR: .05 };

  const show = { at: 0, swap: 0, clock: 0, rect: null, playing: !calm, busy: 0, active: 0 };
  const layout = () => {
    const w = innerWidth, h = innerHeight, tall = w <= 700 || w / h < .8; R.resize(Math.round(w * dpr), Math.round(h * dpr));
    cam.tall = tall;
    const taken = tall ? 0 : $('.panel:not([hidden])').getBoundingClientRect().right / w; cam.tx = tall ? 0 : clamp(taken * .95, .18, .5); // centre of the space beside the writing
     cam.ty = tall ? .36 : .08; cam.k = tall ? clamp(1.02 / (w / h) * .92, 1, 2.1) : clamp(1.17 / (w / h * (1 - taken)), 1, 1.5); fit(); if (calm) cam.snap = 1;
    if (SCENES[cur]?.id === 'show') { const old = show.key; frameShot(); if (show.key !== old && !show.fresh) { setShot([0, 0, 0], true); const im = $('#shots div:last-child img'); if (!show.swap && im) { show.next = im; show.swap = t + .05; } $('#shots').replaceChildren(); } }
  };
  // How big can this photo go? The whole screen if that doesn't crop too much of it, otherwise the
  // full height (or the full width of a phone), with plumage filling whatever is left.
  function frameShot() {
    const w = innerWidth, h = innerHeight, p = PHOTOS[show.at], a = p.w / p.h, s = w / h, least = p.f[2] || .6; let x = 0, y = 0, W = w, H = h;
    if (Math.min(a / s, s / a) < least) {
      const trim = Math.max(least, .86); // how far a photo may be cropped to grow
      if (a < s) { W = Math.min(h * a / trim, w * .64); H = Math.min(h, W / (a * trim)); x = w - W - Math.min((w - W) * .16, 130); y = (h - H) / 2; }
      else { H = Math.min(h * .62, w / (a * Math.max(least, .62))); y = Math.max(0, h * .34 - H / 2); }
    }
    show.full = W === w && H === h; cam.tx = cam.ty = 0; cam.k = 1; show.rect = { x, y, W, H, u: 2 * 5 * Math.tan(.26) / h };
    document.body.classList.toggle('beside', W < w); show.key = [show.at, w, h].join();
  }
  function fit() {
    // measure a resting copy, since the live letters may be mid-animation
    ruler.textContent = wordEl.textContent || 'x'; const p = $('.panel:not([hidden])'), r = p.getBoundingClientRect(), w = innerWidth, h = innerHeight, edge = r.left;
    // the word fills the space above the writing, and never runs behind it
    const size = Math.min(200 * (w - edge * 2) / ruler.offsetWidth, Math.max(60, (cam.tall ? h * .3 : r.top - 74)) / .82); wordEl.style.fontSize = size + 'px'; wordEl.style.left = edge - size * .02 + 'px'; wordEl.style.top = (cam.tall ? 58 : 64 + Math.max(0, r.top - 84 - size * .82) * .5) - size * .12 + 'px';
    mask.to = p.scrollHeight ? [r.left / w - .01, 1 - r.bottom / h, r.right / w, 1 - r.top / h] : [0, 0, 0, 0]; mask.nav = (h - $('#nav').getBoundingClientRect().top) / h; mask.head = /smn2|north|h5n1/.test(SCENES[cur]?.id) || cam.tall ? 58 / h : .001;
    if (SCENES[cur]?.id === 'show') { mask.to = [-9, -9, -8, -8]; mask.at = null; mask.nav = mask.head = .001; } // the veil keeps words readable here
  }

  /* ---------- going somewhere: the swoosh ---------- */
  let wordAnims = [];
  function setWord(text, dir) {
    wordAnims.forEach(a => a.cancel()); const old = [...wordEl.children]; wordEl.replaceChildren(...[...text].map(ch => { const s = document.createElement('span'); s.textContent = ch === ' ' ? '\u00a0' : ch; return s; })); fit();
    if (calm) return; const n = wordEl.children.length;
    // letters open like primaries: hinged at the base, staggered from the middle, flares growing as they land
    wordAnims = [...wordEl.children].map((s, i) => s.animate([
      { transform: `translate(${dir * 40}vw,12vh) rotate(${dir * 38}deg) scale(.7,1.2)`, opacity: 0, fontVariationSettings: "'FLAR' 0,'VOLM' 0", fontWeight: 150 },
      { opacity: 1, offset: .35 },
      { transform: 'none', opacity: 1, fontVariationSettings: "'FLAR' 100,'VOLM' 100", fontWeight: 850 }],
      { duration: 1250, delay: 260 + Math.abs(i - (n - 1) / 2) * 60, easing: 'cubic-bezier(.16,1.18,.3,1)', fill: 'backwards' }));
  }
  function showPanel(id, dir) {
    for (const p of $$('.panel')) {
      const on = p.id === 'p-' + id; if (on === !p.hidden) continue; p.getAnimations({ subtree: true }).forEach(a => a.id === 'swoosh' && a.cancel()); p.hidden = !on;
      if (!on) p.querySelectorAll('details').forEach(d => { d.open = false; }); if (on) { p.scrollTop = 0; if (!calm) [...p.children].forEach((c, i) => { const a = c.animate([{ transform: `translateX(${dir * 90}px) rotate(${dir * 2.5}deg)`, opacity: 0, clipPath: 'polygon(0 0,0 0,-20% 100%,0 100%)' }, { transform: 'none', opacity: 1, clipPath: 'polygon(-5% -20%,130% -20%,110% 120%,-5% 120%)' }], { duration: 720, delay: 330 + i * 75, easing: 'cubic-bezier(.2,1.1,.3,1)', fill: 'backwards' }); a.id = 'swoosh'; }); }
    }
  }
  function go(i, from) {
    i = (i + SCENES.length) % SCENES.length; if (i === cur) return pulse(from || [0, 0, 0], 1);
    const s = SCENES[i], first = cur < 0, dir = first || i > cur ? 1 : -1; cur = i;
    document.body.dataset.scene = s.id; stage.setAttribute('aria-label', s.label); $('#plumage').textContent = s.wears;
    $$('nav button').forEach((b, k) => k === i ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    const f = formOf(i); ctx.from = from || [0, 0, 0]; flight.morph(f, t, ctx.from, 2.7); if (calm) flight.settle();
    if (!first && !calm) { cam.whip = 1; cam.rv += dir * 1.5; cam.fv += 3.1; cam.vy += s.id === 'show' ? 0 : dir * 2.6; }
    cam.op = cam.op % (Math.PI * 2); cam.vp *= .3; snd.hush(); snd.whoosh(1);
    showPanel(s.id, dir); setWord(s.word, dir); show.fresh = true; layout(); show.fresh = false;
    if (!first) { $('#live').textContent = s.nav; try { history.replaceState(null, '', '#' + s.id); } catch { location.hash = s.id; } }
    if (s.id === 'smn2') { f.amt = f.goal = 0; f.keep = f.keepAt = 1; setSplice(false); setKeep(1); }
    if (s.id === 'h5n1') setAudit(false);
    show.swap = 0; $('#shots').replaceChildren(); $('#shots').hidden = s.id !== 'show'; wake();
    if (s.id === 'show') openShot(show.at, ctx.from, first ? 2.2 : 1.9); else for (const v of ['--a', '--b', '--c', '--pop']) document.body.style.removeProperty(v);
    if (s.id === 'list') pick(null);
    if (s.id === 'north') { f.goal = f.amt = 1; note('#flipnote', magnet); }
  }
  const pulse = (p, amp = 1) => { if (!calm) flight.wave(p, t, amp); snd.flick(); };
  const note = (sel, text) => { const e = $(sel); if (e.textContent === text) return; e.textContent = text; calm || e.animate([{ opacity: 0, transform: 'translateX(26px)' }, { opacity: 1, transform: 'none' }], { duration: 500, easing: 'cubic-bezier(.2,1.3,.3,1)' }); };
  const magnet = matchMedia('(pointer:coarse)').matches ? 'Your finger is a magnet. Drag it across the feathers: each one is a compass needle.' : 'Your cursor is a magnet. Every feather is a compass needle.';
  const F = id => formOf(byId[id]);

  /* ---------- controls inside each scene ---------- */
  function setSplice(on) { F('smn2').goal = on ? 1 : 0; const b = $('#splice'); b.setAttribute('aria-pressed', on); b.textContent = on ? 'Skip exon 7 again' : 'Splice exon 7 back in'; }
  function setKeep(k) { F('smn2').keep = k; $$('.funnel button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.keep === k)); }
  function setAudit(on) { F('h5n1').goal = on ? 1 : 0; const b = $('#audit'); b.setAttribute('aria-pressed', on); b.textContent = on ? 'Hide it' : 'Show what it had already seen'; note('#auditnote', on ? 'The gold spikes stand for test cases that overlapped the target. Which spikes light up is illustrative.' : 'Click the virus anywhere to hit it.'); }
  function flip() { const f = F('north'); f.goal = f.goal > 0 ? -1 : 1; note('#flipnote', f.goal < 0 ? 'Every needle turned. A robin wouldn’t notice: its compass reads the tilt of the field, not which end is north.' : 'Back again. ' + magnet); pulse([0, 0, 0], .7); }
  function sing(kind) { const f = F('hark'); f.alarm = kind === 'cry' ? 1 : 0; note('#harknote', kind === 'cry' ? 'High, harsh and repeated. This is the pattern Hark flags as possible distress.' : 'Low, smooth and evenly spaced. Hark leaves this one alone.'); snd.play(kind, () => { f.alarm = 0; }); pulse([0, 0, 0], .5); }
  $('#splice').onclick = () => { setSplice($('#splice').getAttribute('aria-pressed') !== 'true'); pulse([0, 0, 0], .8); };
  $$('.funnel button').forEach(b => b.onclick = () => { setKeep(+b.dataset.keep); pulse([0, 1.4, 0], .8); });
  $('#audit').onclick = () => { setAudit($('#audit').getAttribute('aria-pressed') !== 'true'); pulse([0, 0, 0], .9); };
  $('#flip').onclick = flip; $$('[data-play]').forEach(b => b.onclick = () => sing(b.dataset.play));
  $('#hatch').onclick = hatch; $$('[data-go]').forEach(b => b.onclick = () => go(byId[b.dataset.go]));
  function hatch() { const f = F('hello'); f.rock = 1.3; pulse([0, 0, 0], .6); setTimeout(() => SCENES[cur].id === 'hello' && go(0, [0, -.2, 0]), calm ? 0 : 620); }
  $('#sound').onclick = e => { snd.sound.on = !snd.sound.on; e.target.setAttribute('aria-pressed', snd.sound.on); e.target.textContent = snd.sound.on ? 'Turn sound off' : 'Turn sound on'; snd.whoosh(.7); pulse([1, 1, 0], .5); };
  $$('details').forEach(d => d.addEventListener('toggle', () => { wordEl.classList.toggle('away', d.open && !d.closest('[hidden]')); setTimeout(fit, 30); if (!d.open || d.closest('[hidden]')) return; pulse([-1, -.6, 0], .7); calm || [...d.querySelectorAll('p')].forEach((p, i) => p.animate([{ opacity: 0, transform: 'translateX(-40px)' }, { opacity: 1, transform: 'none' }], { duration: 550, delay: i * 80, easing: 'cubic-bezier(.2,1.2,.3,1)', fill: 'backwards' })); setTimeout(() => d.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }), 60); }));

  // life list
  let group = 'Wins';
  $('#tabs').replaceChildren(...GROUPS.map(g => { const b = document.createElement('button'); b.textContent = g; b.onclick = () => { group = g; drawList(true); pick(null); pulse([-1, .4, 0], .9); }; return b; }));
  function drawList(anim) {
    [...$('#tabs').children].forEach(b => b.setAttribute('aria-pressed', b.textContent === group));
    $('#items').replaceChildren(...LIFE.filter(x => x.g === group).map((x, i) => {
      const li = document.createElement('li'), b = document.createElement('button'); for (const [tag, v] of [['b', x.t], ['em', x.y], ['span', x.d]]) { const e = document.createElement(tag); e.textContent = v; b.append(e); }
      b.setAttribute('aria-pressed', false); b.onclick = () => pick(b.getAttribute('aria-pressed') === 'true' ? null : x, b); li.append(b);
      if (anim && !calm) li.animate([{ opacity: 0, transform: 'translateX(60px)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: i * 45, easing: 'cubic-bezier(.2,1.2,.3,1)', fill: 'backwards' }); return li;
    })); $('#items').scrollTop = 0;
  }
  function pick(x, b) { $$('#items button').forEach(e => e.setAttribute('aria-pressed', e === b && !!x)); const f = F('list'); f.wide = 2 * SCENES[cur].cam.d * cam.k * Math.tan(.26) * innerWidth / innerHeight * (cam.tall ? .9 : (1 - $('#p-list').getBoundingClientRect().right / innerWidth) * .92); f.spell(x ? x.s : ''); if (x) pulse([0, 0, 0], .5); }
  drawList();

  /* ---------- the photo show ---------- */
  const DWELL = 5.4, tiny = {}; // decoded once each: the few thousand pixels the feathers copy
  function pixels(p) { return tiny[p.id] || (tiny[p.id] = new Promise((ok, no) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); ok(x.getImageData(0, 0, c.width, c.height)); }; i.onerror = no; i.src = 'data:image/jpeg;base64,' + p.m; })); }
  async function setShot(from, instant) {
    const p = PHOTOS[show.at], id = show.at, px = await pixels(p).catch(() => null); if (!px || id !== show.at || !show.rect) return;
    const { x, y, W, H, u } = show.rect, w = innerWidth, h = innerHeight, z = 1.02; dye(px);
    F('show').show(px, { w: w * u, h: h * u }, show.full ? { x: 0, y: 0, w: w * u * z, h: h * u * z } : { x: (x + W / 2 - w / 2) * u, y: (h / 2 - y - H / 2) * u, w: W * u, h: H * u }, p.f, from, instant || calm);
  }
  // The room takes its colours from the picture: its average for the dark ground, its most vivid part for the button
  function dye(px) {
    let R = 0, G = 0, B = 0, best = 0, hue = 40, n = px.data.length / 4; const bins = new Float32Array(24);
    const hsl = (r, g, b) => { const M = Math.max(r, g, b), m = Math.min(r, g, b), c = M - m; return [c ? ((M === r ? (g - b) / c + 6 : M === g ? (b - r) / c + 2 : (r - g) / c + 4) % 6) * 60 : 0, c]; };
    for (let i = 0; i < n * 4; i += 4) { const r = px.data[i], g = px.data[i + 1], b = px.data[i + 2]; R += r; G += g; B += b; const [h, c] = hsl(r, g, b); if (c > 50) bins[h / 15 | 0] += c * c; }
    bins.forEach((v, i) => { if (v > best) { best = v; hue = i * 15 + 7; } }); const [h, c] = hsl(R / n, G / n, B / n), sat = Math.min(46, 14 + c * .7), st = document.body.style;
    st.setProperty('--a', `hsl(${h} ${sat}% 20%)`); st.setProperty('--b', `hsl(${h} ${sat}% 11%)`); st.setProperty('--c', `hsl(${h} ${sat}% 5%)`); st.setProperty('--pop', `hsl(${hue} 88% 76%)`);
  }
  // Feathers close over the old picture, take the new colours, and part once the new file has arrived
  function openShot(i, from, wait = 1.5) {
    const p = PHOTOS[i], img = new Image(); show.at = i; show.from = from || [0, 0, 0]; show.swap = t + (calm ? 0 : wait); show.clock = 0; show.next = null; img.alt = p.t; img.src = `photos/${p.id}.jpg`;
    (img.decode ? img.decode() : Promise.resolve()).catch(() => { }).then(() => { if (show.at === i) show.next = img; });
    frameShot(); setShot(show.from); $('#h-show').textContent = p.t; $('#shottext').textContent = p.d;
    const g = p.go && SCENES[byId[p.go]], a = $('#about'); a.hidden = !g; if (g) { a.textContent = `Go to ${g.nav}`; a.onclick = () => go(byId[p.go]); }
    if (!show.playing) $('#live').textContent = p.t + '. ' + p.d;
    if (!calm) for (const [e, d] of [['#h-show', 420], ['#shottext', 520]]) $(e).animate([{ opacity: 0, transform: 'translateX(70px) rotate(1.5deg)' }, { opacity: 1, transform: 'none' }], { duration: 760, delay: d, easing: 'cubic-bezier(.2,1.2,.3,1)', fill: 'backwards' });
    [...$('#acts').children].forEach(b => b.setAttribute('aria-pressed', b.textContent === p.g));
    setTimeout(() => { new Image().src = `photos/${PHOTOS[(i + 1) % PHOTOS.length].id}.jpg`; }, 900);
  }
  // Slides the real photo in under the feathers, in step with them parting, and lets it drift slowly closer
  function reveal() {
    const { x, y, W, H } = show.rect, p = PHOTOS[show.at], box = document.createElement('div'), img = show.next, tuck = .02 / show.rect.u, rimmed = [y > 1, x + W < innerWidth - 1, y + H < innerHeight - 1, x > 1].map(v => v ? tuck + 'px' : 0).join(' '), old = [...$('#shots').children]; show.swap = 0; show.next = null;
    img.style.objectPosition = `${p.f[0] * 100}% ${p.f[1] * 100}%`; img.style.transformOrigin = `${p.f[0] * 100}% ${p.f[1] * 100}%`; box.style.cssText = `left:${x}px;top:${y}px;width:${W}px;height:${H}px;clip-path:inset(${rimmed})`; box.append(img); $('#shots').append(box);
    if (calm) old.forEach(e => e.remove()); else { box.animate([{ opacity: 0 }, { opacity: 1 }], 420).onfinish = () => old.forEach(e => e.remove()); show.drift = img.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.09)' }], { duration: 11000, easing: 'cubic-bezier(.3,.2,.6,1)', fill: 'forwards' }); if (!show.playing) show.drift.pause(); }
    F('show').part(show.from);
  }
  // The wave starts somewhere new each time: a side, the middle, a corner
  const STARTS = [[-1, 0], [0, 0], [1, .8], [0, -1], [1, 0], [-1, .9]]; let turns = 0;
  function turn(d, from) { const s = STARTS[turns++ % STARTS.length], u = show.rect.u; openShot((show.at + d + PHOTOS.length) % PHOTOS.length, from || [s[0] * innerWidth * u / 2, s[1] * innerHeight * u / 2, 0]); snd.whoosh(.5); }
  // Scrolling and swiping run through the photos, then carry on to the next screen
  function along(d, from) { const i = show.at + d; if (SCENES[cur].id !== 'show' || i < 0 || i >= PHOTOS.length) { if (SCENES[cur].id === 'show' && d > 0) show.at = 0; return go(cur + d, from); } turn(d, from); }
  function play(on) { show.playing = on; $('#hold').textContent = on ? 'Pause' : 'Play'; if (show.drift) on ? show.drift.play() : show.drift.pause(); }
  function visit(id) { show.at = PHOTOS.findIndex(p => p.id === id); go(byId.show); }
  // Leave the picture alone on screen when nobody is reaching for the controls
  function wake() { show.active = t; document.body.classList.remove('quiet'); }
  $('#nextshot').onclick = () => turn(1); $('#prevshot').onclick = () => turn(-1); $('#hold').onclick = () => play(!show.playing); play(show.playing);
  $('#acts').replaceChildren(...[...new Set(PHOTOS.map(p => p.g))].map(g => { const b = document.createElement('button'); b.textContent = g; b.onclick = () => { openShot(PHOTOS.findIndex(p => p.g === g), [-1.6, -.8, 0]); snd.whoosh(.6); }; return b; }));
  $$('[data-shot]').forEach(b => b.onclick = () => visit(b.dataset.shot));
  for (const e of ['pointermove', 'pointerdown', 'keydown', 'focusin']) addEventListener(e, wake, { passive: true });

  $('#nav').replaceChildren(...SCENES.map((s, i) => { const b = document.createElement('button'), e = document.createElement('b'); e.textContent = s.nav; b.append(e); b.onclick = () => go(i, ndcPoint((b.getBoundingClientRect().left + 30) / innerWidth * 2 - 1, -.95)); return b; }));

  /* ---------- pointer, wheel, keys ---------- */
  // Where a screen point meets the plane through the middle of the form
  function ray(x, y) { const B = basis(ctx.eye, camAt(), 0), h = Math.tan(fov() / 2), a = innerWidth / innerHeight; const d = add(add(mul(B.x, (x - cam.sx) * h * a), B.y, (y - cam.sy) * h), B.z, -1), l = Math.hypot(...d); return [ctx.eye, mul(d, 1 / l), B]; }
  function ndcPoint(x, y) { const [o, d, B] = ray(x, y), k = dot(add(camAt(), o, -1), B.z) / dot(d, B.z); return add(o, d, k); }
  const camAt = () => cam.at, fov = () => .52 + cam.fov;
  const place = e => { ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = 1 - e.clientY / innerHeight * 2; };
  addEventListener('pointermove', e => { place(e); ptr.inside = e.pointerType !== 'touch' || ptr.down; if (ptr.down) { const dx = e.clientX - ptr.cx, dy = e.clientY - ptr.cy; ptr.cx = e.clientX; ptr.cy = e.clientY; ptr.moved += Math.abs(dx) + Math.abs(dy); if (ptr.moved > 6 && SCENES[cur].id !== 'show') { cam.vy = mix(cam.vy, -dx * .32, .5); cam.vp = mix(cam.vp, ptr.touch ? 0 : dy * .18, .5); } } }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { ptr.inside = false; });
  stage.addEventListener('pointerdown', e => { place(e); Object.assign(ptr, { down: true, moved: 0, cx: e.clientX, cy: e.clientY, y0: e.clientY, x0: e.clientX, touch: e.pointerType === 'touch' }); try { stage.setPointerCapture(e.pointerId); } catch { } });
  addEventListener('pointercancel', () => { ptr.down = false; });
  addEventListener('pointerup', e => {
    if (!ptr.down) return; ptr.down = false; if (ptr.touch) ptr.inside = false;
    const dy = e.clientY - ptr.y0, dx = e.clientX - ptr.x0;
    if (ptr.touch && Math.abs(dy) > 70 && Math.abs(dy) > Math.abs(dx) * 1.4) return along(dy < 0 ? 1 : -1, ndcPoint(ptr.x, ptr.y));
    if (SCENES[cur].id === 'show' && Math.abs(dx) > 40) return turn(dx < 0 ? 1 : -1, ndcPoint(ptr.x, ptr.y));
    if (ptr.moved > 8) return;
    const p = ndcPoint(ptr.x, ptr.y), id = SCENES[cur].id; pulse(p, 1.5); center = [ptr.x * .5 + .5, ptr.y * .5 + .5];
    if (id === 'home') ctx.startle = 1; else if (id === 'smn2') $('#splice').click(); else if (id === 'hello') hatch(); else if (id === 'north') flip(); else if (id === 'show') turn(1, p); else if (id === 'list') pick(null); else if (id === 'hark') sing('song');
  });
  let acc = 0, wt = 0, seen = 0;
  addEventListener('wheel', e => {
    const box = e.target.closest?.('.panel,#items'), sc = box && [box.querySelector?.('#items'), box, box.closest('.panel')].find(b => b && b.scrollHeight > b.clientHeight + 2 && getComputedStyle(b).overflowY === 'auto'); if (sc) return;
    const now = performance.now(); if (now < wt) return; if (now - seen > 250) acc = 0; seen = now; acc += e.deltaY + e.deltaX;
    if (Math.abs(acc) > 60) { along(Math.sign(acc), ndcPoint(ptr.x, ptr.y)); acc = 0; wt = now + (SCENES[cur].id === 'show' ? 1500 : 1100); }
  }, { passive: true });
  addEventListener('keydown', e => { if (e.altKey || e.metaKey || e.ctrlKey) return; const d = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key]; if (!d) return; e.preventDefault(); if (e.key.startsWith('Arrow')) along(d); else go(cur + d); });
  addEventListener('resize', layout); addEventListener('hashchange', () => { const i = byId[location.hash.slice(1)]; if (i !== undefined && i !== cur) go(i); });
  document.addEventListener('visibilitychange', () => { last = 0; });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); paused = true; setTimeout(plain, 1500); });

  /* ---------- the frame ---------- */
  function step(dt) {
    t += dt; const s = SCENES[cur], c = s.cam, snap = cam.snap, k = (r) => snap ? 1 : 1 - Math.exp(-dt * r), slowK = k(3.1);
    cam.snap = 0;
    cam.d = mix(cam.d, c.d * cam.k, slowK); cam.yaw = mix(cam.yaw, c.yaw, slowK); cam.pitch = mix(cam.pitch, c.pitch, slowK); cam.at = cam.at.map((v, i) => mix(v, c.at[i], slowK)); cam.blur = mix(cam.blur, s.blur, slowK); cam.extent = mix(cam.extent, s.extent, k(6));
    cam.sx = mix(cam.sx, cam.tx, k(2.6)); cam.sy = mix(cam.sy, cam.ty, k(2.6));
    // thrown spin coasts to a stop; pitch eases back to level
    cam.oy += cam.vy * dt; cam.op = clamp(cam.op + cam.vp * dt, -1.1, 1.1); if (!ptr.down) { cam.vy *= Math.exp(-dt * 2.6); cam.vp += (-cam.op * 9 - cam.vp * 5) * dt; if (Math.abs(cam.vy) < .3) { const home = Math.round(cam.oy / (Math.PI * 2)) * Math.PI * 2; cam.oy += (home - cam.oy) * k(s.id === 'show' ? 6 : .9); } } else { cam.vy *= Math.exp(-dt * 9); cam.vp *= Math.exp(-dt * 9); }
    cam.rv += (-cam.roll * 26 - cam.rv * 7) * dt; cam.roll += cam.rv * dt; cam.fv += (-cam.fov * 34 - cam.fv * 9) * dt; cam.fov += cam.fv * dt; cam.whip *= Math.exp(-dt * 3.4); if (cam.whip < .01) cam.whip = 0;
    if (!look) look = { ...s.look }; else for (const q in s.look) look[q] = Array.isArray(s.look[q]) ? look[q].map((v, i) => mix(v, s.look[q][i], k(3.4))) : mix(look[q], s.look[q], k(3.4));
    for (const i in made) { const f = made[i]; f.presence += ((+i === cur ? (flight.busy ? .0 : 1) : 0) - f.presence) * k(+i === cur ? 2.4 : 14); }

    if (s.id === 'show') {
      if (show.swap && t > show.swap && show.next) reveal();
      else if (!show.swap && show.playing) { show.clock += dt; if (show.clock > DWELL) turn(1); }
      $('#nextshot').style.setProperty('--go', show.playing ? Math.min(1, show.clock / DWELL) : 0);
      if (show.playing && t - show.active > 2.6 && !document.querySelector('header :focus-visible,nav :focus-visible,#p-show :focus-visible')) document.body.classList.add('quiet');
    }
    mask.at = mask.at ? mask.at.map((v, i) => mix(v, mask.to[i], k(6))) : [...mask.to];
    const yaw = cam.yaw + cam.oy, pit = clamp(cam.pitch + cam.op, -1.35, 1.35);
    ctx.eye = add(cam.at, [Math.sin(yaw) * Math.cos(pit) * cam.d, Math.sin(pit) * cam.d, Math.cos(yaw) * Math.cos(pit) * cam.d]);
    const [ro, rd, B] = ray(ptr.x, ptr.y); ctx.ro = ro; ctx.rd = rd; ctx.fwd = mul(B.z, -1); ctx.world = ndcPoint(ptr.x, ptr.y); ctx.over = ptr.inside && !calm;
    const vx = (ptr.x - ptr.lx) / dt, vy = (ptr.y - ptr.ly) / dt; ptr.lx = ptr.x; ptr.ly = ptr.y; const sp = Math.hypot(vx, vy); ptr.wind = mix(ptr.wind, ptr.down || calm ? 0 : Math.min(1.7, sp * .42), k(10)); ctx.wind = ptr.wind; ctx.windV = add(mul(B.x, clamp(vx, -4, 4)), B.y, clamp(vy, -4, 4));
    ctx.px = ptr.inside || ptr.touch ? ptr.x - cam.sx : .35 + Math.sin(t * .4) * .5; ctx.py = ptr.inside ? ptr.y - cam.sy : .1 + Math.sin(t * .57) * .2;
    // face the pointer as seen from where the camera is now
    ctx.startle *= Math.exp(-dt * 1.7); ctx.bands = s.id === 'hark' ? snd.bands(performance.now() / 1000) : null;
    flight.step(dt, t, ctx); if (calm && flight.busy) flight.settle();
  }
  function paint() {
    const f = flight.form, solids = []; for (const i in made) if (made[i].presence > .02) solids.push(...made[i].solids);
    R.draw({ eye: ctx.eye, at: cam.at, roll: cam.roll, fov: fov(), sx: cam.sx, sy: cam.sy, look, focus: Math.max(1, cam.d - .28), blur: cam.blur, whip: cam.whip * cam.whip * .34, center, time: t, solids, extent: cam.extent, panel: mask.at || mask.to, navH: mask.nav, headH: mask.head });
  }
  function frame(now) {
    requestAnimationFrame(frame); if (paused || !last) { last = now; return; }
    const raw = (now - last) / 1000; last = now; step(Math.min(raw, 1 / 24)); paint();
    // if this machine can't hold 40 frames a second, trade a little sharpness for smoothness
    slow = raw > 1 / 40 && raw < .5 ? slow + 1 : Math.max(0, slow - .4); if (slow > 45 && dpr > .75) { dpr = Math.max(.75, dpr * .82); slow = -60; layout(); }
  }
  const startAt = byId[location.hash.slice(1)] ?? 0;
  go(startAt); (document.fonts?.load('850 200px Commissioner') || Promise.resolve()).then(() => fit());
  if (params.has('manual')) window.site = { step: (s, d = 1 / 60) => { for (let i = 0; i < s / d; i++) step(d); }, paint, go: id => go(byId[id]), ptr, cam, flight, F, gl: R.gl };
  else requestAnimationFrame(frame);
  // sculpt the other forms while nothing is happening, so the first click is instant
  window.site && (window.site.show = show); const idle = window.requestIdleCallback || (f => setTimeout(f, 300)); let n = 0; const next = () => { if (n >= SCENES.length) return; formOf(n++); idle(next, { timeout: 1500 }); }; setTimeout(() => idle(next), 1800);
}
