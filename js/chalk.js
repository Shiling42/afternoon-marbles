// Chalk drawn on the floor: a canvas over a rectangle of the floor, white chalk in the red channel and red chalk
// in the green channel.  Strokes are drawn by hand: a slow wobble, uneven pressure and several faint passes;
// the floor shader adds the grain at any distance.
import * as THREE from 'three';

export class Chalk {
  constructor({ x0 = -16, x1 = 28, y0 = -18, y1 = 26, px = 4096, seed = 7 } = {}) {
    this.x0 = x0; this.x1 = x1; this.y0 = y0; this.y1 = y1;
    this.W = px; this.H = Math.round(px * (y1 - y0) / (x1 - x0));
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.W; this.canvas.height = this.H;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.NoColorSpace;
    this.texture.anisotropy = 8;
    this.texture.generateMipmaps = true;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.seed = seed;
    this.clear();
  }
  rand() { this.seed = (this.seed * 16807) % 2147483647; return (this.seed - 1) / 2147483646; }
  px(x, y) { return [(x - this.x0) / (this.x1 - this.x0) * this.W, (this.y1 - y) / (this.y1 - this.y0) * this.H]; }
  get scale() { return this.W / (this.x1 - this.x0); }        // pixels per unit
  clear() {
    const c = this.ctx;
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#000'; c.fillRect(0, 0, this.W, this.H);
    this.commit();
  }
  commit() { this.texture.needsUpdate = true; }
  style(color, a) { return color === 'red' ? `rgba(0,255,0,${a})` : `rgba(255,0,0,${a})`; }

  // a hand-drawn polyline through points [[x, y], ...]
  stroke(pts, { width = 0.14, color = 'white', passes = 4, wobble = 0.03, alpha = 0.42 } = {}) {
    const c = this.ctx, S = this.scale;
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (let p = 0; p < passes; p++) {
      const ph1 = this.rand() * 6.28, ph2 = this.rand() * 6.28, off = (this.rand() - 0.5) * width * 0.35;
      c.beginPath();
      let s = 0;
      for (let k = 0; k < pts.length; k++) {
        const [x, y] = pts[k];
        if (k > 0) s += Math.hypot(x - pts[k - 1][0], y - pts[k - 1][1]);
        // normal to the path
        const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
        let nx = -(b[1] - a[1]), ny = b[0] - a[0];
        const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        const w = off + wobble * (Math.sin(s / 2.3 + ph1) + 0.5 * Math.sin(s / 0.9 + ph2));
        const [u, v] = this.px(x + nx * w, y + ny * w);
        if (k === 0) c.moveTo(u, v); else c.lineTo(u, v);
      }
      c.lineWidth = width * S * (0.75 + 0.5 * this.rand());
      c.strokeStyle = this.style(color, alpha * (0.7 + 0.6 * this.rand()));
      c.stroke();
    }
    c.globalCompositeOperation = 'source-over';
  }
  line(ax, ay, bx, by, o = {}) {
    const L = Math.hypot(bx - ax, by - ay), n = Math.max(2, Math.ceil(L / 0.25));
    const pts = [];
    for (let k = 0; k <= n; k++) pts.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]);
    this.stroke(pts, o);
  }
  circle(cx, cy, r, o = {}) {
    const n = Math.max(24, Math.ceil(2 * Math.PI * r / 0.2)), a0 = this.rand() * 6.28, over = 0.06 + 0.05 * this.rand();
    const ell = 0.02 * (this.rand() - 0.5);
    const pts = [];
    for (let k = 0; k <= n * (1 + over); k++) {
      const t = a0 + 2 * Math.PI * k / n;
      const rr = r * (1 + ell * Math.cos(2 * t) + 0.012 * Math.sin(3 * t + a0)) * (1 + 0.012 * (k / n - 0.5));
      pts.push([cx + rr * Math.cos(t), cy + rr * Math.sin(t)]);
    }
    this.stroke(pts, o);
  }
  arrow(ax, ay, bx, by, o = {}) {
    this.line(ax, ay, bx, by, o);
    const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L, h = o.head || 0.9, ang = 0.47;
    for (const s of [-1, 1]) {
      const c = Math.cos(ang), sn = Math.sin(ang) * s;
      const dx = -(ux * c - uy * sn), dy = -(ux * sn + uy * c);
      this.line(bx, by, bx + h * dx, by + h * dy, o);
    }
  }
  // chalk writing, upright for the camera when angle is 0 (the text runs along +x in the floor's mirrored view)
  text(str, x, y, { size = 1.2, color = 'white', angle = 0, align = 'center', alpha = 0.55, font = '"Kaiti SC", "STKaiti", "KaiTi", "Songti SC", serif', mirror = true } = {}) {
    const c = this.ctx, S = this.scale;
    const [u, v] = this.px(x, y);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.translate(u, v);
    if (mirror) c.scale(-1, 1);            // the world is shown mirrored; write so that it reads in the view
    c.rotate(angle);
    c.font = `${Math.round(size * S)}px ${font}`;
    c.textAlign = align; c.textBaseline = 'middle';
    for (let p = 0; p < 3; p++) {
      c.fillStyle = this.style(color, alpha * (0.6 + 0.4 * this.rand()));
      c.fillText(str, (this.rand() - 0.5) * 0.03 * S, (this.rand() - 0.5) * 0.03 * S);
    }
    c.restore();
  }
  // a soft smudge of dust (rubbed-out chalk)
  smudge(x, y, r, a = 0.06) {
    const c = this.ctx, [u, v] = this.px(x, y), R = r * this.scale;
    const g = c.createRadialGradient(u, v, 0, u, v, R);
    g.addColorStop(0, `rgba(255,0,0,${a})`); g.addColorStop(1, 'rgba(255,0,0,0)');
    c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(u - R, v - R, 2 * R, 2 * R);
    c.globalCompositeOperation = 'source-over';
  }
}
