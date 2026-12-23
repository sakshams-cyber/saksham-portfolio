// Small WebGL2 and math toolkit. No libraries.

export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (x, a = 0, b = 1) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// vectors as plain arrays
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// quaternions [x,y,z,w]
export const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qaxis = (ax, ang) => { const s = Math.sin(ang / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)]; };
export const qrot = (q, v) => {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
};
// Rotation that sends local +Y to dir and local +Z as close as possible to normal.
export function qlook(dir, normal) {
  const y = norm(dir); let z = add(normal, y, -dot(normal, y));
  if (len(z) < 1e-4) z = Math.abs(y[1]) < .9 ? cross(y, [0, 1, 0]) : cross(y, [1, 0, 0]);
  z = norm(z); const x = cross(y, z);
  const m00 = x[0], m10 = x[1], m20 = x[2], m01 = y[0], m11 = y[1], m21 = y[2], m02 = z[0], m12 = z[1], m22 = z[2];
  const tr = m00 + m11 + m22; let q;
  if (tr > 0) { const s = .5 / Math.sqrt(tr + 1); q = [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, .25 / s]; }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); q = [.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); q = [(m01 + m10) / s, .25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); q = [(m02 + m20) / s, (m12 + m21) / s, .25 * s, (m10 - m01) / s]; }
  return q;
}

// The same thing without creating arrays, for loops that run thousands of times a frame.
// The normal must already be close to perpendicular to the direction or it is straightened here.
export function aim(o, k, yx, yy, yz, nx, ny, nz) {
  let l = 1 / (Math.sqrt(yx * yx + yy * yy + yz * yz) || 1); yx *= l; yy *= l; yz *= l;
  const d = nx * yx + ny * yy + nz * yz; nx -= yx * d; ny -= yy * d; nz -= yz * d; l = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (l < 1e-4) { nx = yy; ny = -yx; nz = 0; l = Math.sqrt(nx * nx + ny * ny) || 1; } l = 1 / l; nx *= l; ny *= l; nz *= l;
  const xx = yy * nz - yz * ny, xy = yz * nx - yx * nz, xz = yx * ny - yy * nx, tr = xx + yy + nz; let s;
  if (tr > 0) { s = .5 / Math.sqrt(tr + 1); o[k] = (yz - ny) * s; o[k + 1] = (nx - xz) * s; o[k + 2] = (xy - yx) * s; o[k + 3] = .25 / s; }
  else if (xx > yy && xx > nz) { s = 2 * Math.sqrt(1 + xx - yy - nz); o[k] = .25 * s; o[k + 1] = (yx + xy) / s; o[k + 2] = (nx + xz) / s; o[k + 3] = (yz - ny) / s; }
  else if (yy > nz) { s = 2 * Math.sqrt(1 + yy - xx - nz); o[k] = (yx + xy) / s; o[k + 1] = .25 * s; o[k + 2] = (ny + yz) / s; o[k + 3] = (nx - xz) / s; }
  else { s = 2 * Math.sqrt(1 + nz - xx - yy); o[k] = (nx + xz) / s; o[k + 1] = (ny + yz) / s; o[k + 2] = .25 * s; o[k + 3] = (xy - yx) / s; }
}

// column-major 4x4
export function mmul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
export function persp(fov, asp, n, f, sx = 0, sy = 0) {
  const t = 1 / Math.tan(fov / 2), o = new Float32Array(16);
  o[0] = t / asp; o[5] = t; o[8] = -sx; o[9] = -sy; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o;
}
export function ortho(e, n, f) {
  const o = new Float32Array(16); o[0] = 1 / e; o[5] = 1 / e; o[10] = -2 / (f - n); o[14] = -(f + n) / (f - n); o[15] = 1; return o;
}
export function view(eye, x, y, z) {
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
}
export function basis(eye, at, roll = 0) {
  const z = norm(add(eye, at, -1)); let x = norm(cross([0, 1, 0], z)), y = cross(z, x);
  if (roll) { const c = Math.cos(roll), s = Math.sin(roll), X = add(mul(x, c), y, s); y = add(mul(y, c), x, -s); x = X; }
  return { x, y, z };
}

export function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const h = gl.createShader(t); gl.shaderSource(h, '#version 300 es\nprecision highp float;precision highp int;\n' + s); gl.compileShader(h);
    if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h));
    gl.attachShader(p, h);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}

// sRGB hex to linear rgb
export const hex = h => [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
