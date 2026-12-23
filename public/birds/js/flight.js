// Physics for every feather. Each one keeps an offset from where it belongs and springs it to zero,
// so a transition can be interrupted at any moment and velocity carries through.
import { rng, clamp, smooth } from './gl.js';

export function createFlight(N, data) {
  const r = rng(99), F32 = n => new Float32Array(n);
  const o = F32(N * 3), v = F32(N * 3), pos = F32(N * 3), qf = F32(N * 4), qn = F32(N * 4), sf = F32(N * 4), af = F32(N * 4), bf = F32(N * 4);
  const k = F32(N).fill(1), rel = F32(N), pend = new Uint8Array(N), lf = F32(N), lv = F32(N), ph = F32(N), w = F32(N), ax = F32(N * 3), rnd = F32(N);
  for (let i = 0; i < N; i++) { ph[i] = r() * 6.283; w[i] = 4.6 + r() * 2.4; rnd[i] = r(); const a = r() * 6.283, z = r() * 2 - 1, q = Math.sqrt(1 - z * z); ax.set([Math.cos(a) * q, z, Math.sin(a) * q], i * 3); qf[i * 4 + 3] = qn[i * 4 + 3] = 1; }
  let cur = null, prev = null, relEnd = 0, waves = [], cam = null;

  // Feathers leave in a ring that spreads from the point you clicked.
  function morph(form, t, from, speed = 2.6) {
    prev = cur; cur = form;
    if (!prev) { // first arrival: fall in out of the sky
      for (let i = 0; i < N; i++) { pend[i] = 0; k[i] = -rnd[i] * .5; o[i * 3] = (r() - .5) * 7; o[i * 3 + 1] = 2.6 + r() * 4.5; o[i * 3 + 2] = (r() - .3) * 4; v[i * 3] = (r() - .5) * 2; v[i * 3 + 1] = -r() * 2; v[i * 3 + 2] = 0; qf.set([ax[i * 3] * .7, ax[i * 3 + 1] * .7, ax[i * 3 + 2] * .7, .7], i * 4); sf.set([.12, .06, .5, 0], i * 4); }
      relEnd = 0; return;
    }
    relEnd = t;
    for (let i = 0; i < N; i++) {
      const d = Math.hypot(pos[i * 3] - from[0], pos[i * 3 + 1] - from[1], pos[i * 3 + 2] - from[2]);
      rel[i] = t + Math.min(d / speed, .75) + rnd[i] * .09; pend[i] = 1; if (rel[i] > relEnd) relEnd = rel[i];
    }
  }
  const wave = (p, t, amp = 1, speed = 3.4) => { waves.push({ p, t, amp, speed }); if (waves.length > 6) waves.shift(); };

  function step(dt, t, ctx) {
    cur.place(t, dt, ctx); if (prev && t < relEnd + .05) prev.place(t, dt, ctx); else prev = null;
    waves = waves.filter(q => t - q.t < 1.6);
    const { ro, rd, wind, windV, eye, fwd, from } = ctx, wr = ctx.windR, sub = dt > .02 ? 2 : 1, h = dt / sub;
    for (let i = 0; i < N; i++) {
      const a = i * 3, b = i * 4;
      if (pend[i] && rel[i] <= t) {
        pend[i] = 0; k[i] = 0; const T = cur.tp;
        let dx = pos[a] - from[0], dy = pos[a + 1] - from[1], dz = pos[a + 2] - from[2]; const l = Math.hypot(dx, dy, dz) + .15;
        o[a] = pos[a] - T[a]; o[a + 1] = pos[a + 1] - T[a + 1]; o[a + 2] = pos[a + 2] - T[a + 2];
        // burst outward; some are thrown at the lens
        const out = 2.2 + rnd[i] * 2.6, near = rnd[i] > .72 ? 5.5 * rnd[i] : 1;
        v[a] = v[a] * .3 + dx / l * out - fwd[0] * near + ax[a] * 1.1; v[a + 1] = v[a + 1] * .3 + dy / l * out - fwd[1] * near + ax[a + 1] * 1.1 + .7; v[a + 2] = v[a + 2] * .3 + dz / l * out - fwd[2] * near + ax[a + 2] * 1.1;
        for (let j = 0; j < 4; j++) { qf[b + j] = qn[b + j]; sf[b + j] = data[i * 20 + 8 + j]; af[b + j] = data[i * 20 + 12 + j]; bf[b + j] = data[i * 20 + 16 + j]; } sf[b] = data[i * 20 + 3]; sf[b + 1] = data[i * 20 + 8]; sf[b + 2] = data[i * 20 + 9]; sf[b + 3] = data[i * 20 + 11];
      }
      const F = pend[i] ? prev : cur, tp = F.tp, tq = F.tq, ts = F.ts, ta = F.ta, tb = F.tb;
      let K = k[i]; if (K < 1) { K = k[i] = Math.min(1, K + dt / (1.05 + rnd[i] * .45)); }
      const e = smooth(K), fly = K < 1 ? 1 - e : 0;
      // spring home, with a swirl about the view axis while in flight
      const W = w[i], kk = W * W, c = 2 * W * (.72 + .2 * e), sw = 9 * fly;
      let ox = o[a], oy = o[a + 1], oz = o[a + 2], vx = v[a], vy = v[a + 1], vz = v[a + 2];
      if (ox * ox + oy * oy + oz * oz + vx * vx + vy * vy + vz * vz > 1e-9) for (let s = 0; s < sub; s++) {
        const sx = fwd[1] * oz - fwd[2] * oy, sy = fwd[2] * ox - fwd[0] * oz, sz = fwd[0] * oy - fwd[1] * ox;
        vx += (-kk * ox - c * vx + sw * sx) * h; vy += (-kk * oy - c * vy + sw * sy) * h; vz += (-kk * oz - c * vz + sw * sz) * h;
        ox += vx * h; oy += vy * h; oz += vz * h;
      }
      let x = tp[a] + ox, y = tp[a + 1] + oy, z = tp[a + 2] + oz;
      // keep feathers from passing through the lens
      const ex = x - eye[0], ey = y - eye[1], ez = z - eye[2], dl = ex * ex + ey * ey + ez * ez; if (dl < .36) { const p = .6 / Math.sqrt(dl + 1e-5); x = eye[0] + ex * p; y = eye[1] + ey * p; z = eye[2] + ez * p; }
      pos[a] = x; pos[a + 1] = y; pos[a + 2] = z;

      // ruffle: click waves and the draught from your cursor lift feathers at the root
      let L = lf[i], V = lv[i];
      for (const q of waves) { const dx = x - q.p[0], dy = y - q.p[1], dz = z - q.p[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), r1 = (t - q.t) * q.speed; if (d < r1 && d >= r1 - dt * q.speed) { const g = q.amp / (1 + d * 1.6); V += 17 * g; vx += dx / (d + .1) * g * 1.5; vy += dy / (d + .1) * g * 1.5; vz += dz / (d + .1) * g * 1.5; } }
      if (wind > .01) { const dx = x - ro[0], dy = y - ro[1], dz = z - ro[2], cx = dy * rd[2] - dz * rd[1], cy = dz * rd[0] - dx * rd[2], cz = dx * rd[1] - dy * rd[0], d2 = cx * cx + cy * cy + cz * cz; if (d2 < wr * 4) { const g = Math.exp(-d2 / wr) * wind; V += g * 60 * dt; vx += windV[0] * g * dt * 5; vy += windV[1] * g * dt * 5; vz += windV[2] * g * dt * 5; } }
      V += (-210 * L - 8.5 * V) * dt; L = clamp(L + V * dt, -.12, 1.25); lf[i] = L; lv[i] = V;
      o[a] = ox; o[a + 1] = oy; o[a + 2] = oz; v[a] = vx; v[a + 1] = vy; v[a + 2] = vz;

      let q0 = tq[b], q1 = tq[b + 1], q2 = tq[b + 2], q3 = tq[b + 3];
      if (fly > 0) { // turn from the old pose to the new one, tumbling on the way
        const f0 = qf[b], f1 = qf[b + 1], f2 = qf[b + 2], f3 = qf[b + 3], sg = f0 * q0 + f1 * q1 + f2 * q2 + f3 * q3 < 0 ? -1 : 1;
        q0 = f0 * (1 - e) + q0 * e * sg; q1 = f1 * (1 - e) + q1 * e * sg; q2 = f2 * (1 - e) + q2 * e * sg; q3 = f3 * (1 - e) + q3 * e * sg;
        const n = 1 / (Math.sqrt(q0 * q0 + q1 * q1 + q2 * q2 + q3 * q3) || 1); q0 *= n; q1 *= n; q2 *= n; q3 *= n;
        const th = (1 - e) * e * 4 * (1.4 + rnd[i] * 2.4), s = Math.sin(th), c0 = Math.cos(th), a0 = ax[a] * s, a1 = ax[a + 1] * s, a2 = ax[a + 2] * s;
        const r0 = c0 * q0 + a0 * q3 + a1 * q2 - a2 * q1, r1 = c0 * q1 - a0 * q2 + a1 * q3 + a2 * q0, r2 = c0 * q2 + a0 * q1 - a1 * q0 + a2 * q3, r3 = c0 * q3 - a0 * q0 - a1 * q1 - a2 * q2; q0 = r0; q1 = r1; q2 = r2; q3 = r3;
      }
      qn[b] = q0; qn[b + 1] = q1; qn[b + 2] = q2; qn[b + 3] = q3;

      const D = i * 20; data[D] = x; data[D + 1] = y; data[D + 2] = z; data[D + 4] = q0; data[D + 5] = q1; data[D + 6] = q2; data[D + 7] = q3;
      data[D + 10] = L + Math.sin(t * 1.7 + ph[i]) * .012 + fly * .25;
      if (fly > 0) {
        const puff = 1 + fly * e * 1.1; // feathers read larger mid-air
        data[D + 3] = (sf[b] * (1 - e) + ts[b] * e) * puff + fly * e * .09; data[D + 8] = (sf[b + 1] * (1 - e) + ts[b + 1] * e) * puff + fly * e * .04; data[D + 9] = sf[b + 2] * (1 - e) + ts[b + 2] * e; data[D + 11] = e < .5 ? sf[b + 3] : ts[b + 3];
        for (let j = 0; j < 4; j++) { data[D + 12 + j] = af[b + j] * (1 - e) + ta[b + j] * e; data[D + 16 + j] = bf[b + j] * (1 - e) + tb[b + j] * e; }
      } else { data[D + 3] = ts[b]; data[D + 8] = ts[b + 1]; data[D + 9] = ts[b + 2]; data[D + 11] = ts[b + 3]; for (let j = 0; j < 4; j++) { data[D + 12 + j] = ta[b + j]; data[D + 16 + j] = tb[b + j]; } }
    }
  }
  // Skip straight to rest, for people who prefer reduced motion.
  const settle = () => { prev = null; pend.fill(0); k.fill(1); o.fill(0); v.fill(0); lf.fill(0); lv.fill(0); };
  return { morph, wave, step, settle, get form() { return cur; }, get busy() { return !!prev; } };
}
