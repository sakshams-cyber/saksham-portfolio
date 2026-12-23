// The eight things the feathers become. Each form says where every feather belongs right now.
import { TAU, clamp, mix, smooth, rng, add, mul, dot, cross, norm, qmul, qaxis, qrot, qlook, aim, hex } from './gl.js';
import { CONTOUR, FLIGHT, SCALE } from './plume.js';

const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], ID = [0, 0, 0, 1], GOLD = Math.PI * (3 - Math.sqrt(5));
const ink = (a, irid, b, film = 1) => ({ a: [...hex(a), irid], b: [...hex(b), film] });
const jitter = (c, r, k = .16) => { const m = 1 + (r() - .5) * 2 * k; return { a: [c.a[0] * m, c.a[1] * m, c.a[2] * m, c.a[3] * (1 + (r() - .5) * .5)], b: [c.b[0], c.b[1], c.b[2], c.b[3] * (.8 + r() * .4)] }; };

const blend = (x, y, k) => ({ a: x.a.map((v, i) => mix(v, y.a[i], k)), b: x.b.map((v, i) => mix(v, y.b[i], k)) });

// A form bakes a list of slots into flat arrays. Slots are ordered top to bottom so that
// the bird's crown becomes the top of the helix, and so on: matching parts travel together.
function bake(N, slots, seed, extra = {}) {
  const r = rng(seed);
  if (slots.length > N) slots.length = N;
  const real = slots.length;
  while (slots.length < N) { const s = slots[(r() * real) | 0]; slots.push({ ...s, len: 0, wid: 0, spare: true }); }
  for (const s of slots) s.key = s.p[1] + (r() - .5) * .35;
  slots.sort((a, b) => b.key - a.key);
  const f = { N, slots, lp: new Float32Array(N * 3), lq: new Float32Array(N * 4), part: new Uint8Array(N), tp: new Float32Array(N * 3), tq: new Float32Array(N * 4), ts: new Float32Array(N * 4), ta: new Float32Array(N * 4), tb: new Float32Array(N * 4), amt: 0, goal: 0, spin: 0, ...extra };
  for (let i = 0; i < N; i++) {
    const s = slots[i]; f.lp.set(s.p, i * 3); f.lq.set(s.q, i * 4); f.part[i] = s.part || 0;
    f.ts.set([s.len, s.wid, s.bend || 0, (s.type || 0) + clamp(s.ao ?? 1, 0, 1) * .98], i * 4); f.ta.set(s.c.a, i * 4); f.tb.set(s.c.b, i * 4);
  }
  return f;
}
// Rigid parts: each feather rides the part it grows from.
function ride(f, parts) {
  const { lp, lq, tp, tq, part, N } = f;
  for (let i = 0; i < N; i++) {
    const P = parts[part[i]], q = P.q, p = P.p, a = i * 3, b = i * 4, k = P.k ?? 1;
    const vx = lp[a] * k, vy = lp[a + 1] * k, vz = lp[a + 2] * k, x = q[0], y = q[1], z = q[2], w = q[3];
    const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
    tp[a] = p[0] + vx + w * tx + y * tz - z * ty; tp[a + 1] = p[1] + vy + w * ty + z * tx - x * tz; tp[a + 2] = p[2] + vz + w * tz + x * ty - y * tx;
    const X = lq[b], Y = lq[b + 1], Z = lq[b + 2], W = lq[b + 3];
    tq[b] = w * X + x * W + y * Z - z * Y; tq[b + 1] = w * Y - x * Z + y * W + z * X; tq[b + 2] = w * Z + x * Y - y * X + z * W; tq[b + 3] = w * W - x * X - y * Y - z * Z;
  }
}
const lift = (d, n, a) => norm(add(mul(d, Math.cos(a)), n, Math.sin(a)));

/* ---------- 1. Anna's hummingbird ---------- */
export function bird(N) {
  const r = rng(3), S = [], q = Math.sqrt(N / 9000);
  const green = ink('#16351f', 1.05, '#1fc06a', 1), bronze = ink('#24361f', .9, '#7fbf3a', 1), rose = ink('#4a0420', 1.75, '#ff1a6e', .42), grey = ink('#c9c6b8', .1, '#9fd0b0', .6), dusk = ink('#221d22', .22, '#6d7fae', 1), white = ink('#f4f0e6', .05, '#ffffff', .3), tailC = ink('#1b2420', .7, '#2aa07a', 1.2);
  // body, lofted from tail to neck
  const C = [[-.64, -.70, .07], [-.52, -.52, .145], [-.375, -.29, .225], [-.215, -.04, .285], [-.06, .19, .3], [.075, .4, .262], [.19, .57, .212], [.27, .68, .17]];
  const at = s => { const f = clamp(s, 0, .9999) * (C.length - 1), i = f | 0, t = f - i, g = k => C[clamp(k, 0, C.length - 1)], cr = j => { const a = g(i - 1)[j], b = g(i)[j], c = g(i + 1)[j], d = g(i + 2)[j]; return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); }; return [cr(0), cr(1), cr(2)]; };
  const rows = Math.round(74 * q);
  for (let j = 0; j < rows; j++) {
    const s = (j + .5) / rows, c = at(s), e = at(s + .01), g = at(s - .01), T = norm([e[0] - g[0], e[1] - g[1], 0]), dl = Math.hypot(e[0] - g[0], e[1] - g[1]), slope = (e[2] - g[2]) / dl, U = cross(Z, T), n = Math.round(TAU * c[2] / (.0265 / q));
    for (let i = 0; i < n; i++) {
      const ph = (i + (j % 2) * .5 + (r() - .5) * .4) / n * TAU, co = Math.cos(ph), si = Math.sin(ph), rad = add(mul(U, co), Z, si);
      const deep = 1 + .06 * smooth(-co, .2, 1), p = add([c[0], c[1], 0], rad, c[2] * deep), nn = norm(add(rad, T, -slope)), d = norm(add(mul(T, -1), rad, -slope));
      const back = smooth(co + (r() - .5) * .3, -.32, -.02), throat = smooth(s + (r() - .5) * .05 - .04 * co, .75, .8) * (1 - smooth(co + (r() - .5) * .2, .05, .3));
      const wash = clamp(smooth(co, -.8, .02) * 1.15 + (r() - .5) * .34 * smooth(co, -1, -.5)), c0 = throat > .5 ? rose : blend(grey, r() < .25 ? bronze : green, wash * wash), belly = c0 === rose ? 0 : 1 - wash;
      const L = mix(.175, .085, smooth(s, .1, .9)) * (.88 + r() * .24);
      S.push({ p, q: qlook(lift(d, nn, .1 + r() * .07), nn), len: L * (1 + belly * .45), wid: L * (c0 === rose ? .88 : .62), bend: .35 + r() * .25, type: c0 === rose ? SCALE : CONTOUR, ao: .8 + r() * .2, c: jitter(c0, r), part: 0 });
    }
  }
  // head, in its own space so it can turn
  const F = norm([1, .1, 0]), Hu = cross(Z, F), H0 = [.27, .68, 0], eye = norm(add(add(mul(F, .36), Hu, .14), Z, .92)), hRows = Math.round(52 * q);
  const surf = (th, ph) => { const s = Math.sin(th), c = Math.cos(th), fr = .262 * (c > 0 ? 1 - .02 * c : 1), nar = 1 - .16 * smooth(c, .2, 1); return add(add(add([0, 0, 0], F, c * fr), Hu, Math.cos(ph) * s * .212 * nar), Z, Math.sin(ph) * s * .2 * nar); };
  for (let j = 0; j < hRows; j++) {
    const th = mix(.13, 2.75, (j + .5) / hRows), n = Math.max(6, Math.round(TAU * Math.sin(th) * .21 / (.0195 / q)));
    for (let i = 0; i < n; i++) {
      const ph = (i + (j % 2) * .5) / n * TAU + (r() - .5) * .05, p = surf(th, ph), p2 = surf(th + .02, ph), p3 = surf(th, ph + .02), d = norm(add(p2, p, -1)), nn = norm(cross(add(p3, p, -1), d)), out = dot(nn, p) > 0 ? nn : mul(nn, -1);
      const u = norm(p), eL = Math.hypot(...add(u, [eye[0], eye[1], eye[2]], -1)), eR = Math.hypot(...add(u, [eye[0], eye[1], -eye[2]], -1)), e = Math.min(eL, eR);
      const L = mix(.05, .098, smooth(th, .3, 2)) * (.9 + r() * .2), tp = norm(add(p, d, L * .92)), md = norm(add(p, d, L * .5)); if (e < .2 || [tp, md].some(q => Math.min(Math.hypot(q[0] - eye[0], q[1] - eye[1], Math.abs(q[2]) - eye[2])) < .2)) continue;
      const up = Math.cos(ph), behind = smooth(th + (r() - .5) * .15, 1.4, 1.7) * (1 - smooth(Math.abs(up - .15) + (r() - .5) * .1, .24, .36));
      const spot = e < .33 && th > 1.32 && up < .32 && up > .02;
      const c0 = spot ? white : e < .29 ? dusk : behind > .5 ? (r() < .5 ? dusk : green) : th > 2.1 + (r() - .5) * .2 && up > .0 ? green : rose;
      S.push({ p, q: qlook(lift(d, out, .1 + r() * .05), out), len: L, wid: L * .9, bend: .3, type: c0 === rose ? SCALE : CONTOUR, ao: .84 + r() * .16, c: jitter(c0, r, .1), part: 1 });
    }
  }
  // tail fan
  for (let i = 0; i < 10; i++) {
    const k = (i - 4.5) / 4.5, d = norm([-.6, -.8, k * .62]), n = norm([-.8, .6, k * .1]);
    S.push({ p: [0, 0, k * .035], q: qlook(d, add(n, Z, -k * .25)), len: .58 - Math.abs(k) * .05, wid: .17, bend: -.12, type: FLIGHT, ao: 1, c: jitter(i > 1 && i < 8 ? tailC : dusk, r), part: 2 });
  }
  for (let i = 0; i < 46; i++) { const k = r() * 2 - 1, up = i % 2 ? 1 : -1; S.push({ p: [up * -.05 + .03, .05, k * .06], q: qlook([-.62, -.78, k * .4], [-.78 * up, .62 * up, k * .3]), len: .2 + r() * .1, wid: .1, bend: .2, type: CONTOUR, ao: .8, c: jitter(up > 0 ? green : grey, r), part: 2 }); }
  // wings, in wing space: x forward, y up, z outward
  for (const side of [1, -1]) {
    const base = side > 0 ? 3 : 8, m = v => [v[0], v[1], v[2] * side];
    const put = (p, d, n, o) => S.push({ p: m(p), q: qlook(m(d), m(n)), ao: 1, ...o, part: base + clamp(Math.floor((p[2] + d[2] * o.len * .5) * 5.2), 0, 4) });
    for (let i = 0; i < 16; i++) {                            // 10 primaries, 6 secondaries
      const k = i / 15, hand = i < 10, a = hand ? mix(.03, .82, Math.pow(i / 9, 1.15)) : mix(.92, 1.5, (i - 10) / 5), L = hand ? mix(1.04, .56, Math.pow(i / 9, .8)) : mix(.52, .36, (i - 10) / 5);
      put([mix(.0, -.05, k), -.001 * i, mix(.31, .05, k)], [-Math.sin(a), 0, Math.cos(a)], [0, 1, 0], { len: L, wid: mix(.19, .2, k) * (i === 0 ? .8 : 1), bend: .16 - .1 * k, type: FLIGHT, c: jitter(ink('#3a313c', .3, '#8f8ad0', .9), r, .08) });
    }
    for (const face of [1, -1]) for (let row = 0; row < 4; row++) { const n = Math.round(26 - row * 3); for (let i = 0; i < n; i++) {   // coverts, above and below
      const k = i / (n - 1), a = mix(.12, 1.35, k) + (r() - .5) * .1, L = mix(.27, .11, row / 3) * mix(1, .8, k) * (.85 + r() * .3), k0 = smooth(L, .1, .26) * .7;
      put([mix(.035, -.045, k) - .0 * row, face * (.006 + .005 * row), mix(.36, .01, k) - row * .004], [-Math.sin(a), face * .03, Math.cos(a)], [0, face, 0], { len: L, wid: L * .52, bend: .2, type: CONTOUR, c: jitter(face > 0 ? blend(green, dusk, clamp(k0 + (r() - .5) * .3)) : dusk, r) }); } }
  }
  const wing = [0, 0, 0, 0, 0], wingR = [0, 0, 0, 0, 0], W = [-.0, .345, .17];
  let look = 0, lookV = 0, nod = 0, nodV = 0, body = 0, beat = 0;
  const f = bake(N, S, 5, {
    name: 'bird', solids: [],
    place(t, dt, ctx) {
      // Slow motion by default. Startle it and time speeds up.
      beat += dt * (5.4 + ctx.startle * 34) ;
      const tx = clamp(ctx.px * 1.25 - .15, -1.1, .75), ty = clamp(ctx.py, -.8, .8);
      lookV += ((tx - look) * 150 - lookV * 15) * dt; look += lookV * dt; nodV += ((ty - nod) * 150 - nodV * 15) * dt; nod += nodV * dt;
      body += (tx * .38 - body) * Math.min(1, dt * 2.2);
      const s1 = Math.sin(beat), bob = Math.cos(beat - .4) * .018 + Math.sin(t * .9) * .035, B = { q: qmul(qaxis(Y, -body), qaxis(Z, Math.sin(t * .7) * .035 + s1 * .012)), p: [Math.sin(t * .53) * .03, bob, 0] };
      const child = (p, q) => ({ p: add(B.p, qrot(B.q, p)), q: qmul(B.q, q) });
      const head = child(H0, qmul(qaxis(Y, -look * .75), qaxis(Z, nod * .32 - .06 - Math.sin(t * .7) * .03)));
      const tail = child([-.63, -.66, 0], qaxis(Z, Math.sin(beat - 1.2) * .07 + nod * .15));
      const parts = [B, head, tail];
      for (const side of [1, -1]) for (let k = 0; k < 5; k++) {
        const b = beat - k * .17, up = .62 + .84 * Math.sin(b), sweep = -.16 + .34 * Math.cos(b), pitch = .3 + .42 * Math.cos(b - .5);
        const w = qmul(qaxis(Y, side * sweep), qmul(qaxis(X, -side * up), qaxis(Z, pitch)));
        // each lag segment hinges on the one before it, so the wing flexes instead of swinging stiffly
        const prev = k ? parts[parts.length - 1] : null, z0 = .19 * k * side;
        parts.push(prev ? { p: add(add(prev.p, qrot(prev.q, [0, 0, z0])), qrot(qmul(B.q, w), [0, 0, -z0])), q: qmul(B.q, w) } : child([W[0], W[1], W[2] * side], w));
      }
      ride(f, parts);
      const on = f.presence, eyeAt = sd => add(head.p, qrot(head.q, [eye[0] * .222, eye[1] * .212, eye[2] * .196 * sd])), k3 = (a, b, c) => [a * on, b * on, c * on];
      f.solids = on < .02 ? [] : [
        { p: eyeAt(1), q: head.q, s: k3(.044, .044, .036), c: [.003, .002, .002], g: .7 }, { p: eyeAt(-1), q: head.q, s: k3(.044, .044, .036), c: [.003, .002, .002], g: .7 },
        { p: add(head.p, qrot(head.q, [.225, .022, 0])), q: qmul(head.q, qaxis(Z, .07)), s: k3(1, 1, 1), c: [.008, .007, .008], g: .8, beak: true },
        { p: head.p, q: head.q, s: k3(.225, .18, .17), c: [.012, .008, .01], g: 0 },
        { p: add(B.p, qrot(B.q, [-.2, -.02, 0])), q: qmul(B.q, qaxis(Z, .98)), s: k3(.5, .262, .262), c: [.014, .016, .013], g: 0 }];
    },
  });
  return f;
}

/* ---------- 2. SMN2, a double helix in scarlet macaw ---------- */
export function helix(N) {
  const r = rng(11), S = [], blue = ink('#0b3f9e', .75, '#1fa2ff', .9), deep = ink('#0a2462', .7, '#2a5cff', .9), teal = ink('#07707c', .8, '#27e0c8', .8), red = ink('#c3120f', .5, '#ff5a2a', .5), gold = ink('#f0a40c', .3, '#ffe14a', .4);
  const Rr = .6, pitch = 2.05, half = 3.1, w = TAU / pitch, ex = .36, n1 = Math.round(N * .3);
  const segOf = y => Math.abs(y) < ex ? 2 : y > 0 ? 0 : 1;
  const strand = (y, o) => [Math.cos(y * w + o) * Rr, y, Math.sin(y * w + o) * Rr];
  for (const o of [0, 2.35]) for (let i = 0; i < n1; i++) {     // backbones: feathers wrapped round a cord
    const y = mix(-half, half, (i + .5) / n1), c = strand(y, o), T = norm(add(strand(y + .01, o), c, -1)), out = norm([c[0], 0, c[2]]), side = cross(T, out), a = i * GOLD, n = add(mul(out, Math.cos(a)), side, Math.sin(a)), g = segOf(y);
    const L = .2 + r() * .08;
    S.push({ p: add(c, n, .068), q: qlook(lift(T, n, .16 + r() * .16), n), len: L, wid: L * .5, bend: .3, type: CONTOUR, ao: .74 + r() * .26, c: jitter(g === 2 ? red : r() < .2 ? teal : r() < .5 ? deep : blue, r), part: g });
  }
  const steps = 62, per = Math.floor(N * .37 / steps / 2), order = Array.from({ length: steps }, (_, i) => (i * 23 % steps + .5) / steps); // which rungs survive each filter, spread evenly
  for (let i = 0; i < steps; i++) {                               // each base pair is two feathers meeting tip to tip
    const y = mix(-half + .05, half - .05, i / (steps - 1)), A = strand(y, 0), B = strand(y, 2.35), d = norm(add(B, A, -1)), D = Math.hypot(...add(B, A, -1)), g = segOf(y), pair = r() < .5;
    for (const [P, s] of [[A, 1], [B, -1]]) for (let k = 0; k < per; k++) {
      const main = k < 3, dir = mul(d, s), tw = main ? k * .5 - .5 : r() * TAU, n = add(mul(Y, Math.cos(tw)), cross(dir, Y), Math.sin(tw)), L = main ? D * .53 : D * (.12 + r() * .16), st = main ? .03 : .06 + r() * .3 * D;
      S.push({ p: add(add(P, dir, st), n, main ? .002 * k : .012), q: qlook(lift(dir, n, main ? 0 : .22), n), len: L, wid: main ? .13 : L * .5, bend: main ? .05 : .2, type: main ? FLIGHT : CONTOUR, ao: .95, rung: order[i], c: jitter(g === 2 ? (s > 0 ? red : gold) : (s > 0) === pair ? blue : gold, r), part: g });
    }
  }
  const tilt = qaxis(Z, -.3);
  const f = bake(N, S, 13, {
    name: 'helix', solids: [], amt: 0, goal: 0, vel: 0, keep: 1, keepAt: 1,
    place(t, dt, ctx) {
      f.vel += ((f.goal - f.amt) * 46 - f.vel * 7.2) * dt; f.amt += f.vel * dt;              // 0 = exon 7 skipped, 1 = spliced in
      f.keepAt += (f.keep - f.keepAt) * Math.min(1, dt * 2.4);
      const a = f.amt, gap = ex * (1 - a), sp = t * .34 + f.spin, screw = (dy, base = 0) => ({ p: [0, dy, 0], q: qaxis(Y, -(sp + dy * w)) });
      const parts = [screw(-gap), screw(gap), null], off = 1 - a;
      const ph = t * .8; parts[2] = { p: [1.0 * off, .3 * off + Math.sin(ph) * .05 * off, .1 * off], q: qmul(qaxis([0, .3, .95], off * 1.15), qaxis(Y, -sp * (1 + off))), k: 1 - .12 * off };
      for (const P of parts) { P.p = qrot(tilt, P.p); P.q = qmul(tilt, P.q); }
      ride(f, parts);
      const { ts, tp, slots } = f;
      for (let i = 0; i < N; i++) { const s = slots[i]; if (s.rung === undefined) continue; const k = clamp((f.keepAt - s.rung) * 26 + .5); ts[i * 4] = s.len * k; ts[i * 4 + 1] = s.wid * k; tp[i * 3 + 1] -= (1 - k) * 2.4; }
    },
  });
  return f;
}

/* ---------- 3. H5N1, a virion in red-crowned crane ---------- */
export function virion(N) {
  const r = rng(21), S = [], white = ink('#f1ebe2', .1, '#ffd9d0', .5), pearl = ink('#d9cfc8', .22, '#ffc2c8', .9), black = ink('#17131a', .5, '#5a5a8c', 1), crown = ink('#c20d17', .5, '#ff4632', .4), seen = ink('#ffb000', .45, '#ffe25a', .3);
  const R0 = .82, m = Math.round(N * .42), spikes = 150, per = Math.floor(N * .56 / spikes);
  const sph = (i, n) => { const y = 1 - 2 * (i + .5) / n, q = Math.sqrt(1 - y * y), a = i * GOLD; return [Math.cos(a) * q, y, Math.sin(a) * q]; };
  for (let i = 0; i < m; i++) { const n = sph(i, m), d0 = cross(n, norm([.2, 1, .3])), sw = add(mul(d0, Math.cos(3 * n[1])), cross(n, d0), Math.sin(3 * n[1])), L = .2 + r() * .05; S.push({ p: mul(n, R0), q: qlook(lift(norm(sw), n, .16), n), len: L, wid: L * .74, bend: .3, type: CONTOUR, ao: .7 + r() * .25, c: jitter(r() < .3 ? pearl : white, r, .06), part: 0 }); }
  const flags = [];
  for (let i = 0; i < spikes; i++) {
    const n = sph(i, spikes), u = norm(cross(n, [.31, .9, .2])), v = cross(n, u), na = i % 6 === 0, hot = !na && r() < .3, H = na ? .25 : .3, part = hot ? 1 : 0;
    const c0 = na ? black : crown;
    for (let k = 0; k < per; k++) {
      const a = k * GOLD, rad = add(mul(u, Math.cos(a)), v, Math.sin(a)); let p, d, L, wd, type = CONTOUR, bend = .2, nn = rad;
      if (k < per * .4) { const h = k / (per * .4); p = add(mul(n, R0 + h * H * .7), rad, .012); d = lift(n, rad, .1); L = .13; wd = .045; }          // stalk
      else if (na) { p = add(mul(n, R0 + H * .8), rad, .02); d = norm(add(rad, n, .35)); L = .11 + r() * .03; wd = .07; nn = n; bend = .5; }         // neuraminidase: a flat cap
      else { const lobe = (k % 3) / 3 * TAU, lo = add(mul(u, Math.cos(lobe)), v, Math.sin(lobe)); p = add(add(mul(n, R0 + H * (.62 + r() * .2)), lo, .022), rad, .018); d = norm(add(n, add(rad, lo, .6), .5)); L = .12 + r() * .05; wd = .066; bend = -.4; type = SCALE; } // haemagglutinin: a three-lobed head
      S.push({ p, q: qlook(d, nn), len: L, wid: wd, bend, type, ao: .85 + r() * .15, c: jitter(c0, r, .12), part, dir: n, hot });
    }
  }
  const f = bake(N, S, 23, {
    name: 'virion', solids: [], vel: 0, wasLit: -1,
    place(t, dt) {
      f.vel += ((f.goal - f.amt) * 60 - f.vel * 7) * dt; f.amt += f.vel * dt;
      const a = f.amt, q = qmul(qaxis(norm([.25, 1, .1]), t * .16 + f.spin), qaxis(Z, .3)), P = { p: [0, Math.sin(t * .8) * .03, 0], q };
      ride(f, [P, P]);
      const { tp, slots } = f;
      for (let i = 0; i < N; i++) if (slots[i].hot) { const d = qrot(q, slots[i].dir); for (let k = 0; k < 3; k++) tp[i * 3 + k] += d[k] * a * .2; }
      const lit = clamp(a); if (Math.abs(lit - f.wasLit) > .002) { f.wasLit = lit; for (let i = 0; i < N; i++) { const s = slots[i]; const c = s.hot ? seen : null; for (let k = 0; k < 4; k++) { f.ta[i * 4 + k] = c ? mix(s.c.a[k], c.a[k], lit) : s.c.a[k] * (k < 3 ? 1 - lit * .55 : 1); f.tb[i * 4 + k] = c ? mix(s.c.b[k], c.b[k], lit) : s.c.b[k]; } } }
      f.solids = f.presence < .02 ? [] : [{ p: P.p, q, s: [1, 1, 1].map(v => v * .79 * f.presence), c: [.16, .12, .12], g: 0 }];
    },
  });
  return f;
}

/* ---------- 4. Hark, a listening dish in mourning dove ---------- */
export function dish(N) {
  const r = rng(31), S = [], taupe = ink('#7d6458', .16, '#d9b7c4', .8), fawn = ink('#a8846c', .12, '#f1c9c0', .7), neck = ink('#7a4a5a', .8, '#ff5f92', 1), blue = ink('#4d627e', .7, '#4aa8ff', 1), alarm = ink('#e0480a', .5, '#ffb03a', .3), dark = ink('#3b2d31', .3, '#8c7ca8', 1);
  const rings = Math.round(30 * Math.sqrt(N / 9000)); let total = 0; const cnt = []; for (let j = 0; j < rings; j++) { const R = .03 + 1.37 * j / rings; cnt.push(R); total += R; }
  for (let j = 0; j < rings; j++) { const R = cnt[j], n = Math.floor(N * .7 * R / total); for (let i = 0; i < n; i++) {
    const a = (i + (j % 2) * .5) / n * TAU, o = [Math.cos(a), 0, Math.sin(a)], k = j / rings, c0 = k < .1 ? dark : r() < .1 ? blue : r() < .2 ? neck : r() < .55 ? fawn : taupe;
    S.push({ p: [o[0] * R, -.2 + .2 * k * k * 1.7, o[2] * R], o, a, k, q: ID, len: .25 + r() * .05, wid: .1 + r() * .02, bend: -.45, type: CONTOUR, ao: .72 + r() * .28, c: jitter(c0, r), j0: r() }); } }
  const HN = 128, BANDS = 32, hist = new Float32Array(HN * BANDS); let head = 0, acc = 0, heat = 0;
  const tilt = qaxis(X, .32);
  const f = bake(N, S, 33, {
    name: 'dish', solids: [], alarm: 0,
    place(t, dt, ctx) {
      acc += dt; while (acc > 1 / 60) { acc -= 1 / 60; head = (head + 1) % HN; for (let b = 0; b < BANDS; b++) hist[head * BANDS + b] = ctx.bands ? ctx.bands[b] : 0; }
      heat += (f.alarm - heat) * Math.min(1, dt * 3);
      const { tp, tq, ts, ta, slots } = f, rot = qmul(tilt, qaxis(Y, -t * .06 - f.spin));
      for (let i = 0; i < N; i++) {
        const s = slots[i]; if (s.spare) { tp.set(s.p, i * 3); tq.set(s.q, i * 4); continue; }
        // sound leaves the centre and rolls outward, so distance is time; angle is pitch, mirrored
        const past = (head - (s.k * 74 | 0) + HN * 2) % HN, m = Math.abs(((s.a / TAU * 4) % 2) - 1), b = Math.min(BANDS - 1, m * BANDS | 0), e = hist[past * BANDS + b];
        const idle = .5 + .5 * Math.sin(s.k * 17 - t * 1.9 + Math.sin(s.a * 3) * .6), h = idle * .16 + e * 1.25;
        const up = clamp(.35 + idle * .35 + e * 1.4, 0, 1.42), o = s.o, d = [o[0] * Math.cos(up), Math.sin(up), o[2] * Math.cos(up)], nn = [-o[0] * Math.sin(up), Math.cos(up), -o[2] * Math.sin(up)];
        const L = s.len * (1 + e * 1.9), p = qrot(rot, [s.p[0], s.p[1] + h * .42, s.p[2]]), D = qrot(rot, d), M = qrot(rot, nn);
        const a = i * 3; tp[a] = p[0]; tp[a + 1] = p[1]; tp[a + 2] = p[2]; aim(tq, i * 4, D[0], D[1], D[2], M[0], M[1], M[2]); ts[i * 4] = L; ts[i * 4 + 1] = s.wid * (1 + e * .5);
        const g = clamp(e * 2.2) * heat; for (let k = 0; k < 4; k++) { ta[i * 4 + k] = mix(s.c.a[k], alarm.a[k], g); f.tb[i * 4 + k] = mix(s.c.b[k], alarm.b[k], g); }
      }
    },
  });
  return f;
}

/* ---------- 5. The compass, in European robin ---------- */
export function compass(N) {
  const r = rng(41), S = [], orange = ink('#d9530f', .3, '#ff8a2a', .4), slate = ink('#4c5f86', .4, '#8fb4ff', .8), brown = ink('#6a4a38', .2, '#d0a080', .6), pale = ink('#dfe3ea', .15, '#cfe0ff', .6);
  const core = Math.round(N * .3), lines = 30;
  for (let i = 0; i < core; i++) { const y = 1 - 2 * (i + .5) / core, q = Math.sqrt(1 - y * y), a = i * GOLD, n = [Math.cos(a) * q, y, Math.sin(a) * q]; S.push({ kind: 0, n, p: mul(n, .4), q: ID, len: .13, wid: .085, bend: .35, type: CONTOUR, ao: .75 + r() * .25, c: jitter(y > .1 + (r() - .5) * .3 ? orange : r() < .3 ? brown : slate, r) }); }
  for (let i = core; i < N * .985; i++) { const Ls = [.95, 1.45, 2.05][i % 3], lon = ((i % lines) + (i % 3) * .33) / lines * TAU, warm = r(); S.push({ kind: 1, L: Ls, cl: Math.cos(lon), sl: Math.sin(lon), t0: Math.asin(Math.sqrt(.36 / Ls)), u: r(), off: [(r() - .5) * .07, (r() - .5) * .07, (r() - .5) * .07], p: [0, (r() - .5) * 2, 0], q: ID, len: .15 + r() * .07, wid: .05 + r() * .02, bend: .1, type: r() < .5 ? FLIGHT : CONTOUR, ao: 1, c: jitter(warm < .5 ? orange : warm < .82 ? slate : pale, r) }); }
  const axis = qmul(qaxis(Z, -.36), qaxis(X, .14));
  const f = bake(N, S, 43, {
    name: 'compass', solids: [], vel: 0, amt: 1, goal: 1,
    place(t, dt, ctx) {
      f.vel += ((f.goal - f.amt) * 26 - f.vel * 5) * dt; f.amt += f.vel * dt;
      const q = qmul(axis, qaxis(Y, t * .09 + f.spin)), [mx, my, mz] = qrot(axis, Y), { tp, tq, ts, slots } = f, [cx, cy, cz] = ctx.world, near = ctx.over, [qx, qy, qz, qw] = q;
      const turn = (1 - f.amt) * Math.PI / 2, ct = Math.cos(turn), st = Math.sin(turn), turning = f.amt < .999; // 1 to −1 swings each needle about its outward axis
      for (let i = 0; i < N; i++) {
        const s = slots[i], a = i * 3; if (s.spare) { tp.set(s.p, a); tq.set(s.q, i * 4); continue; }
        let x, y, z, fade = 1;
        if (s.kind) { // feathers stream along the field lines of a dipole, pole to pole
          const u = (s.u + t * .022) % 1, th = mix(s.t0, Math.PI - s.t0, u), sn = Math.sin(th), rr = s.L * sn * sn;
          x = s.cl * sn * rr + s.off[0]; y = Math.cos(th) * rr + s.off[1]; z = s.sl * sn * rr + s.off[2]; fade = smooth(u, 0, .06) * (1 - smooth(u, .94, 1));
        } else { x = s.n[0] * .4; y = s.n[1] * .4; z = s.n[2] * .4; }
        const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x), px = x + qw * tx + qy * tz - qz * ty, py = y + qw * ty + qz * tx - qx * tz, pz = z + qw * tz + qx * ty - qy * tx;
        const r2 = px * px + py * py + pz * pz, il = 1 / Math.sqrt(r2), nx = px * il, ny = py * il, nz = pz * il;
        // every feather is a needle; your cursor is a second magnet
        let m3 = 3 * (mx * px + my * py + mz * pz) / (r2 + .03), bx = m3 * px - mx, by = m3 * py - my, bz = m3 * pz - mz, l = 1 / (Math.sqrt(bx * bx + by * by + bz * bz) || 1); bx *= l; by *= l; bz *= l;
        if (near) { const dx = px - cx, dy = py - cy, dz = pz - cz, L2 = dx * dx + dy * dy + dz * dz + .03, k = .34 / (L2 * Math.sqrt(L2)), c3 = 3 * dy / L2; bx += k * c3 * dx; by += k * (c3 * dy - 1); bz += k * c3 * dz; }
        if (turning) { const d = (bx * nx + by * ny + bz * nz) * (1 - ct), X = bx * ct + (ny * bz - nz * by) * st + nx * d, Y1 = by * ct + (nz * bx - nx * bz) * st + ny * d; bz = bz * ct + (nx * by - ny * bx) * st + nz * d; bx = X; by = Y1; }
        if (!s.kind) { const d = (bx * nx + by * ny + bz * nz) * .85; bx -= nx * d; by -= ny * d; bz -= nz * d; l = 1 / (Math.sqrt(bx * bx + by * by + bz * bz) || 1); bx = bx * l + nx * .2; by = by * l + ny * .2; bz = bz * l + nz * .2; }
        tp[a] = px; tp[a + 1] = py; tp[a + 2] = pz; aim(tq, i * 4, bx, by, bz, nx, ny, nz); ts[i * 4] = s.len * fade; ts[i * 4 + 1] = s.wid * fade;
      }
      f.solids = f.presence < .02 ? [] : [{ p: [0, 0, 0], q: ID, s: [1, 1, 1].map(v => v * .385 * f.presence), c: [.03, .025, .03], g: 0 }];
    },
  });
  return f;
}

/* ---------- 6. The life list, a starling murmuration that can spell ---------- */
export function flock(N) {
  const r = rng(51), S = [], birds = N >> 1, oil = ink('#15101d', .85, '#7a4bff', 1.6), sea = ink('#0f1519', .85, '#1fb58a', 1.6), tip = ink('#3a2b2f', .3, '#ffb890', .8);
  for (let i = 0; i < birds; i++) { const y = 1 - 2 * r(), a = r() * TAU, q = Math.sqrt(1 - y * y), R = Math.cbrt(r()), c = r() < .45 ? oil : r() < .8 ? sea : tip, v = .8 + r() * .5; const id = i; for (const w of [1, -1]) S.push({ id, b: [Math.cos(a) * q * R, y * R, Math.sin(a) * q * R], w, ph: r() * TAU, h: r(), v, p: [0, y * R, 0], q: ID, len: .085 * v, wid: .034 * v, bend: .5, type: FLIGHT, ao: 1, c: jitter(c, r) }); }
  const tgt = new Float32Array(birds * 3), B = new Float32Array(birds * 7), one = []; let spelled = 0, want = 0;
  const f = bake(N, S, 53, {
    name: 'flock', solids: [], wide: 2.4,
    spell(text) {
      if (!text) { want = 0; return; }
      const c = document.createElement('canvas'), w = 420, h = 190; c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true });
      let size = 170; x.font = `900 ${size}px Commissioner, sans-serif`; size = Math.min(170, size * (w - 24) / x.measureText(text).width); x.font = `900 ${size}px Commissioner, sans-serif`;
      x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText(text, w / 2, h / 2 + size * .34);
      const d = x.getImageData(0, 0, w, h).data, pts = []; for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) if (d[(j * w + i) * 4 + 3] > 120) pts.push(i, j);
      const n = pts.length / 2; if (!n) return;
      for (let i = 0; i < birds; i++) { const s = one[i], k = Math.floor((s.h * 7919 % 1) * n), jx = (s.ph * 53 % 1 - .5) * 2, jy = (s.ph * 91 % 1 - .5) * 2; tgt[i * 3] = (pts[k * 2] + jx - w / 2) / w * f.wide; tgt[i * 3 + 1] = -(pts[k * 2 + 1] + jy - h / 2) / w * f.wide; tgt[i * 3 + 2] = (s.h - .5) * .2; }
      want = 1;
    },
    place(t, dt) {
      spelled += (want - spelled) * Math.min(1, dt * 2.6);
      const { tp, tq, slots } = f, e = smooth(spelled), sin = Math.sin, cos = Math.cos, T = t * .42 + f.spin * .6, inv = 1 / Math.max(dt, .004);
      // a sheet of birds that folds, pinches and rolls through itself
      const A = T * .7, ca = cos(A), sa = sin(A), sx = 1.25 + .35 * sin(T * 1.3), sy = .52 + .2 * sin(T * 1.7 + 1), sz = .6 + .25 * cos(T * 1.1);
      for (let j = 0; j < birds; j++) { // position, heading and wingbeat once per bird; its two feathers share them
        const s = one[j]; if (!s) continue; const b = s.b, a = j * 7; let x = b[0] * sx, y = b[1] * sy, z = b[2] * sz;
        y += .42 * sin(x * 1.9 + T * 2.1) + .16 * sin(z * 4 + T * 3.1); x += .34 * sin(y * 2.4 - T * 1.7); z += .4 * sin(x * 1.6 - T * 1.4) + .1 * sin(s.ph + T * 4);
        const pinch = .5 + .5 * smooth(Math.abs(x + .7 * sin(T * .9)), 0, .8); y *= pinch; z *= pinch;
        const w1 = sin(s.ph + t * 1.3), w2 = cos(s.ph * 2 + t * 1.7); let px = x * ca + z * sa + w1 * .02, pz = -x * sa + z * ca, py = y + .1 + w2 * .02;
        if (e > 0) { px = mix(px, tgt[j * 3] + w1 * .008, e); py = mix(py, tgt[j * 3 + 1] + .05 + w2 * .008, e); pz = mix(pz, tgt[j * 3 + 2], e); }
        let vx = mix((px - B[a]) * inv, .55, e) + .2, vy = mix((py - B[a + 1]) * inv, .12 * w1, e), vz = (pz - B[a + 2]) * inv; const l = 1 / (Math.sqrt(vx * vx + vy * vy + vz * vz) || 1);
        B[a] = px; B[a + 1] = py; B[a + 2] = pz; B[a + 3] = vx * l; B[a + 4] = vy * l; B[a + 5] = vz * l; B[a + 6] = .35 + .6 * sin(t * 13 * s.v + s.ph);
      }
      for (let i = 0; i < N; i++) { // wings: two feathers in a V, swept back from the heading, beating
        const s = slots[i], a = s.id * 7, vx = B[a + 3], vy = B[a + 4], vz = B[a + 5], h = s.w / (Math.sqrt(vx * vx + vz * vz) || 1), rx = -vz * h, rz = vx * h, cf = cos(B[a + 6]), sf = sin(B[a + 6]);
        tp[i * 3] = B[a]; tp[i * 3 + 1] = B[a + 1]; tp[i * 3 + 2] = B[a + 2]; aim(tq, i * 4, rx * cf * .8 - vx * .5, sf * .8 - vy * .5, rz * cf * .8 - vz * .5, -rx * sf, cf, -rz * sf);
      }
    },
  });
  for (const s of f.slots) one[s.id] = s;
  return f;
}

/* ---------- 7. The egg, in robin's-egg blue ---------- */
export function egg(N) {
  const r = rng(61), S = [], sky = ink('#2c97a8', .42, '#7df2ff', .8), pale = ink('#63bfc0', .3, '#c8fff2', .7), m = Math.floor(N * .985);
  const rad = y => .74 * Math.sqrt(Math.max(0, 1 - y * y)) * (1 - .17 * y);
  for (let i = 0; i < m; i++) {
    const y = 1 - 2 * (i + .5) / m, a = i * GOLD, R = rad(y), o = [Math.cos(a), 0, Math.sin(a)], p = [o[0] * R, y * .98, o[2] * R], dR = (rad(clamp(y + .01, -1, 1)) - rad(clamp(y - .01, -1, 1))) / .0196, n = norm([o[0], -dR, o[2]]), d = norm([-o[0] * dR, -1, -o[2] * dR]);
    const L = .12 + r() * .03;
    S.push({ p, q: qlook(lift(d, n, .1 + r() * .05), n), len: L, wid: L * .82, bend: .32, type: SCALE, ao: .78 + r() * .22, c: jitter(blend(sky, pale, clamp(.5 + .5 * Math.sin(y * 5 + Math.sin(a * 2) * 1.4) + (r() - .5) * .5)), r, .1), part: 0 });
  }
  const f = bake(N, S, 63, {
    name: 'egg', solids: [], rock: 0,
    place(t, dt, ctx) {
      f.rock *= Math.exp(-dt * 1.4); const wob = Math.sin(t * 9) * f.rock * .22 + Math.sin(t * .8) * .02;
      const q = qmul(qaxis(Z, wob - .1), qaxis(Y, t * .12 + f.spin)), P = { p: qrot(qaxis(Z, wob), [0, .98, 0]), q }; P.p[1] -= .98; P.p[0] += 0;
      ride(f, [P]);
      f.solids = f.presence < .02 ? [] : [{ p: P.p, q, s: [.6 * f.presence, .9 * f.presence, .6 * f.presence], c: [.03, .09, .1], g: 0 }];
    },
  });
  return f;
}

/* ---------- 8. The show, in satin bowerbird, the bird that collects things ---------- */
// The feathers tile the whole screen like cards held up in a stadium, each one a single dot of the
// photo. They flip to the next picture in a wave, then part so the real one stands there full size.
// Whatever the photo doesn't cover stays deep in plumage dyed from its own edges.
export function show(N) {
  const r = rng(71), S = [], E = 12;
  for (let i = 0; i < N; i++) S.push({ p: [0, 1 - 2 * i / N, 0], q: ID, len: .05, wid: .04, bend: .16, type: CONTOUR, ao: .86 + r() * .14, c: ink('#2a2018', .1, '#ffe2b8', .8), r1: r(), r2: r(), r3: r() });
  const A = new Float32Array(N * E), B = new Float32Array(N * E), op = new Float32Array(N), kk = new Float32Array(N).fill(1), rim = new Uint8Array(N);
  // Undo the film curve in the final grade, so a feather lands on the photo's own colour
  const inv = v => { const y = Math.min(.9, v), a = 2.43 * y - 2.51, b = .59 * y - .03, c = .14 * y; return (-b - Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a); };
  const lut = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return inv(v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4) * 1.12; });
  let t0 = -9, org = [0, 0, 0], tO = 1e9, oo = [0, 0, 0], tC = -9, now = 0, span = 5;
  const f = bake(N, S, 73, {
    name: 'show', solids: [], ready: false,
    // px: small image data. V: screen size, P: the photo's place on it (x, y from the middle, w, h), both in world units.
    // at: focus point of the crop. from: where the change starts.
    show(px, V, P, at, from, instant) {
      const first = !f.ready; f.ready = true; org = oo = from; tC = now; tO = 1e9; span = Math.hypot(V.w, V.h);
      for (let i = 0; i < N * E; i++) { const k = kk[i / E | 0]; A[i] = mix(A[i], B[i], k); }
      const pw = px.width, ph = px.height, D = px.data, ra = P.w / P.h, pa = pw / ph, fw = Math.min(1, ra / pa), fh = Math.min(1, pa / ra);
      const pick = (u, v) => ((clamp((at[1] * (1 - fh) + v * fh) * ph | 0, 0, ph - 1)) * pw + clamp((at[0] * (1 - fw) + u * fw) * pw | 0, 0, pw - 1)) * 4;
      // a soft, coarse version of the visible crop for the plumage around it
      const G = 7, soft = new Float32Array(G * G * 3); for (let y = 0; y < G * 4; y++) for (let x = 0; x < G * 4; x++) { const q = pick((x + .5) / G / 4, (y + .5) / G / 4), o = ((y >> 2) * G + (x >> 2)) * 3; for (let j = 0; j < 3; j++) soft[o + j] += lut[D[q + j]] / 16; }
      const rest = Math.max(0, V.w * V.h - P.w * P.h) / (V.w * V.h), edge = rest < .03 ? 0 : Math.round(N * clamp(.16 + rest * .5, 0, .5)), n = N - edge, sy = Math.sqrt(P.w * P.h / (n * .82)), rows = Math.max(1, Math.round(P.h / sy)), cols = Math.floor(n / rows), sx = P.w / cols;
      let g = 0, e = 0;
      for (let i = 0; i < N; i++) {
        const s = f.slots[i], o = i * E, frame = e < edge && (g >= rows * cols || i * edge / N >= e); rim[i] = frame ? 1 : 0;
        if (frame) {
          // a third hug the photo as a collar; the others carpet what is left of the screen, all combed away from it
          let x, y; let near = e % 3 === 0; const hw = P.w / 2, hh = P.h / 2; e++;
          if (near) { const per = 2 * (P.w + P.h), d = (e / edge) * per; if (d < P.w) { x = P.x - hw + d; y = P.y + hh; } else if (d < P.w + P.h) { x = P.x + hw; y = P.y + hh - (d - P.w); } else if (d < 2 * P.w + P.h) { x = P.x + hw - (d - P.w - P.h); y = P.y - hh; } else { x = P.x - hw; y = P.y - hh + (d - 2 * P.w - P.h); } }
          else for (let q = 0; q < 14; q++) { x = (r() - .5) * V.w * 1.06; y = (r() - .5) * V.h * 1.08; if (Math.abs(x - P.x) > hw - .01 || Math.abs(y - P.y) > hh - .01) break; }
          if (!near && Math.abs(x - P.x) < hw && Math.abs(y - P.y) < hh) { near = true; y = P.y + (P.y > 0 ? -hh : hh); } // no room left: join the collar
          const cx = clamp(x, P.x - hw, P.x + hw), cy = clamp(y, P.y - hh, P.y + hh); let dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
          if (d < .012) { const ex = hw - Math.abs(x - P.x), ey = hh - Math.abs(y - P.y); dx = ex < ey ? Math.sign(x - P.x) : 0; dy = ex < ey ? 0 : Math.sign(y - P.y); d = 1; }
          dx = dx / d + (s.r2 - .5) * .7; dy = dy / d + (s.r3 - .5) * .7; { const fl = Math.sin(x * 1.9 + y * 1.3) * .75 + Math.sin(x * .8 - y * 2.6 + 1) * .55, bend = (near ? .25 : 1) * fl, c = Math.cos(bend), n = Math.sin(bend), ox = dx; dx = dx * c - dy * n; dy = ox * n + dy * c; } // combed outward, with currents running through d = near ? 0 : Math.hypot(x - cx, y - cy);
          const u = clamp((cx - P.x) / P.w + .5) * (G - 1) | 0, v = clamp(.5 - (cy - P.y) / P.h) * (G - 1) | 0, c = (v * G + u) * 3, lum = (soft[c] + soft[c + 1] + soft[c + 2]) / 3, deep = v => Math.max(0, lum + (v - lum) * 2.1), dim = (.62 / (1 + d * .9)) * (.22 + s.r1 * s.r1 * 1.25) / (.6 + lum), L = near ? .13 + s.r3 * .13 : .2 + s.r3 * .2, inn = near ? .02 + s.r1 * .05 : .03;
          B.set([x - dx * inn, y - dy * inn, (near ? .05 : .035 / (1 + d * 2)) + s.r1 * .03, dx, dy, .14 + s.r1 * .34, L, L * (.36 + s.r2 * .2), deep(soft[c]) * dim, deep(soft[c + 1]) * dim, deep(soft[c + 2]) * dim, .04 + s.r2 * s.r2 * .3], o);
        } else if (g < rows * cols) {
          const R = g / cols | 0, C = g % cols; g++; const x = (C + .5 + (R % 2 ? .25 : -.25)) / cols, y = (R + .5) / rows, q = pick(x, y);
          B.set([P.x + (clamp(x) - .5) * P.w, P.y + (.5 - y) * P.h + sy * .9, 0, (s.r1 - .5) * .14, -1, .13, sy * 2.7, sx * 1.75, lut[D[q]], lut[D[q + 1]], lut[D[q + 2]], .03], o);
        } else B.set([P.x, P.y, -.05, 0, -1, .1, 0, 0, 0, 0, 0, 0], o);
      }
      if (first || instant) A.set(B);
      kk.fill(first || instant ? 1 : 0); t0 = now; if (first || instant) op.fill(0);
    },
    part(from) { tO = now; oo = from; },
    place(t, dt) {
      now = t; if (!f.ready) return; const { tp, tq, ts, ta } = f, sp = 1 / span;
      for (let i = 0; i < N; i++) {
        const o = i * E, a = i * 3, b = i * 4, x1 = B[o], y1 = B[o + 1], d = Math.hypot(x1 - org[0], y1 - org[1]) * sp; let k = 1;
        if (t - t0 < 3) k = kk[i] = kk[i] >= 1 && t - t0 > .02 ? 1 : smooth((t - t0 - .24 - d * .8) / .62); const m = j => A[o + j] + (B[o + j] - A[o + j]) * k;
        // closing also travels: the old picture stays open until the wave reaches it
        const want = !rim[i] && (t > tO + Math.hypot(x1 - oo[0], y1 - oo[1]) * sp * .75 || op[i] > .5 && t < tC + d * .7) ? 1 : 0; op[i] += (want - op[i]) * (1 - Math.exp(-dt * (want ? 6 : 15))); const w = op[i], hop = Math.sin(Math.PI * k) * .3, an = TAU * k + w * 2.6, sc = Math.max(0, 1 - w * 1.12);
        const ex = x1 - oo[0], ey = y1 - oo[1], el = 1 / (Math.hypot(ex, ey) + .1), push = Math.sin(Math.PI * Math.min(1, w)) * .34;
        tp[a] = m(0) + ex * el * push; tp[a + 1] = m(1) + ey * el * push; tp[a + 2] = m(2) + hop + push * .9;
        const br = rim[i] ? Math.sin(t * 1.1 + x1 * 2.1 + y1 * 1.4) * .09 : 0;
        aim(tq, b, m(3), m(4), m(5) + br, Math.sin(an), 0, Math.cos(an)); ts[b] = m(6) * sc; ts[b + 1] = m(7) * sc;
        for (let j = 0; j < 4; j++) ta[b + j] = m(8 + j);
      }
    },
  });
  return f;
}
