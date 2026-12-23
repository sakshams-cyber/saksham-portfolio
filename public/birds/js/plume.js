// Draws three real feather shapes, barb by barb, into one texture.
// Red = coverage, green = tone of that barb, blue = ridge height along the barb.
import { rng, mix, smooth, clamp } from './gl.js';

export const CONTOUR = 0, FLIGHT = 1, SCALE = 2;

// Half-width of the vane at v (0 root, 1 tip) for the left and right side.
const outline = [
  (v, s) => .92 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(v), .62)), .62) * (1 - .1 * s),
  (v, s) => (s > 0 ? .86 : .42) * smooth(v, .03, .2) * Math.pow(1 - Math.pow(clamp((v - .12) / .88), 5), .8),
  (v) => .95 * Math.pow(smooth(v, 0, .42), .7) * Math.sqrt(1 - Math.pow(clamp((v - .3) / .7), 2.6)),
];

export function plumeCanvas(size) {
  const W = size, H = size * 2, cv = document.createElement('canvas');
  cv.width = W * 3; cv.height = H;
  const c = cv.getContext('2d', { alpha: false }); c.fillStyle = '#000'; c.fillRect(0, 0, W * 3, H); c.lineCap = 'round';
  const R = rng(77);
  for (let type = 0; type < 3; type++) {
    c.save(); c.beginPath(); c.rect(type * W, 0, W, H); c.clip();
    const cx = type * W + W / 2, n = [150, 230, 120][type], rise = [.2, .13, .26][type];
    const X = u => cx + u * W * .49, Y = v => H * (1 - (.012 + v * .976));
    for (const side of [-1, 1]) {
      // Barbs hook together in clumps, and now and then a clump comes unzipped.
      let clump = 0, gap = 0, left = 0;
      for (let i = 0; i < n; i++) {
        if (left-- <= 0) { left = 4 + R() * 26; gap = R() < (type === SCALE ? .1 : .3) ? (R() - .3) * .035 : 0; clump = (R() - .5) * .26; }
        const v0 = mix(type === FLIGHT ? .1 : .02, .985, Math.pow(i / (n - 1), .92));
        const down = type === SCALE ? 0 : 1 - smooth(v0, .02, type === FLIGHT ? .16 : .3);
        const v1 = Math.min(v0 + rise * (1 - v0 * .35) + gap, 1);
        const w = outline[type](v1 * .985, side) * (1 - .05 * R() - (type === CONTOUR ? Math.abs(clump) * .5 : 0));
        if (w < .015) continue;
        const tone = clamp(.5 + clump * 1.6 + (R() - .5) * .3) * 255 | 0;
        const ex = side * w, ey = v1 + down * (R() - .5) * .05, mx = side * w * .52, my = v0 + (v1 - v0) * .3 + down * (R() - .5) * .06;
        const thick = (H * .976 / n) * (type === FLIGHT ? 1.12 : 1.22) * (1 - down * .62);
        const path = () => { c.beginPath(); c.moveTo(X(0), Y(v0)); if (down > .3) c.bezierCurveTo(X(mx * .7), Y(my - .03 * R()), X(mx * 1.3), Y(my + .05 * R()), X(ex), Y(ey)); else c.quadraticCurveTo(X(mx), Y(my), X(ex), Y(ey)); };
        c.strokeStyle = `rgb(255,${tone},70)`; c.lineWidth = thick * 1.25; path(); c.stroke();
        c.strokeStyle = `rgb(255,${tone},165)`; c.lineWidth = thick * .72; path(); c.stroke();
        c.strokeStyle = `rgb(255,${Math.min(255, tone + 26)},250)`; c.lineWidth = Math.max(.8, thick * .26); path(); c.stroke();
      }
    }
    // Rachis: a tapering shaft
    for (let j = 0; j < 60; j++) {
      const a = j / 60 * .97, b = (j + 1) / 60 * .97, w = W * [.017, .03, .009][type] * (1 - a * .88);
      for (const [k, g, h] of [[1.5, 90, 40], [1, 235, 200], [.4, 255, 255]]) { c.strokeStyle = `rgb(255,${g},${h})`; c.lineWidth = w * k; c.beginPath(); c.moveTo(X(0), Y(a)); c.lineTo(X(0), Y(b)); c.stroke(); }
    }
    c.restore();
  }
  return cv;
}
