// What you see while aiming: an arrow from your marble in the direction it will go (longer and warmer the harder
// you pull), dots along the path your own marble will take (to the first marble it touches, then a little way
// after), a ring where it will touch, the rubber band back to the finger, and the power ring.  After the shot a
// fading trail follows your marble.  With 天眼 (the cheat's sharp eyes) every marble's whole path is shown.
// All shapes are built directly in the floor's axes: floor (x, y) is the world group's local (x, h, -y).
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

// a band along a polyline on the floor, dotted or solid, fading toward its end
export class Ribbon {
  constructor(parent, { color = [1.4, 1.35, 1.25], width = 0.24, dotted = true, spacing = 0.6, max = 600, alpha = 0.9, order = 6 } = {}) {
    this.max = max;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 2 * 3); this.s = new Float32Array(max * 2); this.side = new Float32Array(max * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('s', new THREE.BufferAttribute(this.s, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('side', new THREE.BufferAttribute(this.side, 1).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < max - 1; i++) { const a = 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(...color) }, alpha: { value: alpha }, halfW: { value: width / 2 }, spacing: { value: spacing },
        dotted: { value: dotted ? 1 : 0 }, fade0: { value: 1e9 }, fade1: { value: 2e9 }, head: { value: 0 }, phase: { value: 0 } },
      vertexShader: `attribute float s; attribute float side; varying float vS; varying float vSide;
        void main() { vS = s; vSide = side; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 color; uniform float alpha, halfW, spacing, dotted, fade0, fade1, head, phase; varying float vS; varying float vSide;
        void main() {
          float a = alpha;
          if (dotted > 0.5) {
            float u = (fract(vS / spacing - phase) - 0.5) * spacing;
            float r = length(vec2(u, vSide * halfW));
            float aa = fwidth(r) * 1.2 + 1e-4;
            a *= 1.0 - smoothstep(halfW * 0.8 - aa, halfW * 0.8 + aa, r);
          } else {
            float e = abs(vSide); float aa = fwidth(e) * 1.5 + 1e-4;
            a *= 1.0 - smoothstep(1.0 - 2.0 * aa, 1.0, e);
          }
          a *= 1.0 - smoothstep(fade0, fade1, vS);
          a *= smoothstep(0.0, head + 1e-4, vS);
          gl_FragColor = vec4(color, a);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false;
    parent.add(this.mesh);
  }
  // pts: [[x, y], ...] on the floor; fade: [from, to] in arc length (null: no fade); head: fade-in length
  set(pts, { fade = null, head = 0, h = 0.035, phase = 0 } = {}) {
    const n = Math.min(pts.length, this.max);
    if (n < 2) { this.mesh.visible = false; return 0; }
    const hw = this.mat.uniforms.halfW.value * 1.6;    // the band is a little wider than the dots
    let s = 0;
    for (let i = 0; i < n; i++) {
      const [x, y] = pts[i];
      if (i > 0) s += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]);
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      const nx = -ty, ny = tx;                         // left of the path, floor axes
      for (const [k, sd] of [[0, -1], [1, 1]]) {
        const j = 2 * i + k;
        this.pos[3 * j] = x + nx * hw * sd; this.pos[3 * j + 1] = h; this.pos[3 * j + 2] = -(y + ny * hw * sd);
        this.s[j] = s; this.side[j] = sd * 1.6;
      }
    }
    const u = this.mat.uniforms;
    u.fade0.value = fade ? fade[0] : 1e9; u.fade1.value = fade ? fade[1] : 2e9; u.head.value = head; u.phase.value = phase;
    this.geo.setDrawRange(0, (n - 1) * 6);
    for (const k of ['position', 's', 'side']) this.geo.attributes[k].needsUpdate = true;
    this.mesh.visible = true;
    return s;
  }
  hide() { this.mesh.visible = false; }
  color(c) { this.mat.uniforms.color.value.copy(c); }
}

// a flat arrow on the floor with a soft dark rim, so that it reads on the light terrazzo
class Arrow {
  constructor(parent) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(4 * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { L: { value: 1 }, W: { value: 1 }, headL: { value: 0.9 }, shaftW: { value: 0.4 }, pad: { value: 0.12 },
        color: { value: new THREE.Color(1.4, 1.35, 1.25) }, alpha: { value: 0.92 } },
      vertexShader: VS,
      fragmentShader: `uniform float L, W, headL, shaftW, pad, alpha; uniform vec3 color; varying vec2 vUv;
        void main() {
          float x = (vUv.x - 0.5) * (W + 2.0 * pad), y = vUv.y * (L + 2.0 * pad) - pad;
          float hw = y < L - headL ? 0.5 * shaftW : 0.5 * W * (L - y) / headL;
          float d = max(abs(x) - hw, max(-y, y - L));
          float aa = fwidth(x) * 1.2 + 1e-4;
          float fill = 1.0 - smoothstep(-aa, aa, d);
          float rim = 1.0 - smoothstep(0.09 - aa, 0.09 + aa, d);
          float tail = smoothstep(0.0, 0.35, y);                 // the shaft grows out of the marble
          vec3 c = mix(vec3(0.16, 0.11, 0.07), color, fill);
          gl_FragColor = vec4(c, max(fill * alpha, rim * 0.45) * tail);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false;
    parent.add(this.mesh);
  }
  // from (x, y) along the unit direction (dx, dy), L long, W wide at the head
  set(x, y, dx, dy, L, W, color) {
    const u = this.mat.uniforms, pad = u.pad.value;
    u.L.value = L; u.W.value = W; u.headL.value = Math.min(0.95, 0.45 * L + 0.2); u.shaftW.value = 0.36 * W;
    u.color.value.copy(color);
    const nx = -dy, ny = dx, hw = W / 2 + pad;
    const x0 = x - dx * pad, y0 = y - dy * pad, x1 = x + dx * (L + pad), y1 = y + dy * (L + pad);
    const c = [[x0 + nx * hw, y0 + ny * hw], [x0 - nx * hw, y0 - ny * hw], [x1 - nx * hw, y1 - ny * hw], [x1 + nx * hw, y1 + ny * hw]];
    // uv.x runs from the left edge (0) to the right (1); uv.y from the tail (0) to the tip (1)
    c.forEach(([px, py], i) => { this.pos[3 * i] = px; this.pos[3 * i + 1] = 0.04; this.pos[3 * i + 2] = -py; });
    this.geo.attributes.position.needsUpdate = true;
    this.mesh.visible = true;
  }
  hide() { this.mesh.visible = false; }
}

const CREAM = new THREE.Color(1.4, 1.35, 1.25), WARM = new THREE.Color(1.6, 0.85, 0.35), HOT = new THREE.Color(1.7, 0.38, 0.22);
const GOLD = new THREE.Color(1.5, 1.1, 0.45);
export const powerColor = (p, out = new THREE.Color()) => (p < 0.55 ? out.copy(CREAM).lerp(WARM, p / 0.55) : out.copy(WARM).lerp(HOT, (p - 0.55) / 0.45));

export class AimViz {
  constructor(world) {
    this.world = world;
    this.arrow = new Arrow(world);
    this.path = new Ribbon(world, { width: 0.32, spacing: 0.7 });
    this.after = new Ribbon(world, { width: 0.26, spacing: 0.6, alpha: 0.8 });
    this.band = new Ribbon(world, { width: 0.1, dotted: false, alpha: 0.35 });
    this.trail = new Ribbon(world, { width: 0.16, dotted: false, alpha: 0.4, order: 4 });
    this.eye = Array.from({ length: 14 }, () => new Ribbon(world, { width: 0.2, spacing: 0.5, alpha: 0.75, color: [1.5, 1.1, 0.45] }));
    const ring = (r0, r1, op) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 48), new THREE.MeshBasicMaterial({ color: CREAM.clone(), transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2; m.renderOrder = 6; m.visible = false; world.add(m); return m;
    };
    this.ghost = ring(0.9, 1.0, 0.7);
    this.ends = Array.from({ length: 14 }, () => ring(0.86, 1.0, 0.55));
    this.col = new THREE.Color();
    this.trailPts = []; this.trailBall = null; this.trailFade = 0;
  }
  hide() {
    for (const m of [this.arrow, this.path, this.after, this.band, ...this.eye]) m.hide();
    this.ghost.visible = false;
    for (const e of this.ends) e.visible = false;
  }
  // b: the marble; dir: unit direction; power 0..1; pred: the prediction (see predict); to: the finger on the floor
  show(b, dir, power, pred, to, { ai = false, phase = 0, eye = false } = {}) {
    this.hide();
    if (!dir || power <= 0.01) {
      if (to) this.showBand(b, to);
      return;
    }
    const [dx, dy] = dir, col = powerColor(power, this.col);
    if (ai) col.lerp(new THREE.Color(1.6, 0.45, 0.32), 0.6);
    // the arrow: from the edge of the marble, a little longer the harder you pull, never past the spot where the
    // marble stops or the marble it touches (but always long enough to show the direction); the dots go on from it
    const start = b.r + 0.12;
    let L = 1.2 + 1.8 * power;
    if (pred && pred.contact) L = Math.max(Math.min(L, 1.5), Math.min(L, pred.contact.s - b.r - 0.25 - start));
    else if (pred) L = Math.max(0.9, Math.min(L, pred.len - start - 0.1));
    this.arrow.set(b.x + dx * start, b.y + dy * start, dx, dy, L, 1.2 + 0.3 * power, col);
    if (pred && !eye) {
      // dots along your own marble's path, from the tip of the arrow on
      const s0 = start + L + 0.25, P = pred.path, pts = [];
      let s = 0, i = 1;
      for (; i < P.length; i++) { s += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (s >= s0) break; }
      const cut = pred.contact ? pred.contact.i : P.length - 1;
      for (let k = i; k <= cut && k < P.length; k++) pts.push(P[k]);
      const len = pts.length > 1 ? pts.reduce((a, p, k) => (k ? a + Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) : 0), 0) : 0;
      const endFade = pred.contact ? null : pred.stops ? [len * 0.55, len] : [len * 0.75, len];
      this.path.color(col); this.path.set(pts, { fade: endFade, head: 0.3, phase });
      if (pred.contact) {
        this.ghost.position.set(pred.contact.x, 0.035, -pred.contact.y);
        this.ghost.scale.set(b.r, b.r, 1);
        this.ghost.material.color.copy(col);
        this.ghost.visible = true;
        // where your marble goes after it touches: a short way, fading
        const A = P.slice(pred.contact.i);
        let la = 0; const ap = [A[0]];
        for (let k = 1; k < A.length && la < 3.2; k++) { la += Math.hypot(A[k][0] - A[k - 1][0], A[k][1] - A[k - 1][1]); ap.push(A[k]); }
        if (la > 0.4) { this.after.color(col); this.after.set(ap, { fade: [la * 0.35, la], head: b.r, phase }); }
      }
    }
    if (to) this.showBand(b, to);
  }
  showBand(b, to) {
    const ex = to[0] - b.x, ey = to[1] - b.y, el = Math.hypot(ex, ey);
    if (el > b.r + 0.1) this.band.set([[b.x + ex / el * b.r, b.y + ey / el * b.r], [to[0], to[1]]]);
  }
  // 天眼: the whole future of the shot, every marble that moves
  showEye(pred, shooter, phase = 0) {
    if (!pred || !pred.all) return;
    let k = 0;
    for (const tr of pred.all) {
      if (k >= this.eye.length) break;
      const r = this.eye[k], e = this.ends[k];
      r.color(tr.id === shooter.id ? CREAM : GOLD);
      r.set(tr.pts, { head: 0.6, phase });
      const last = tr.pts[tr.pts.length - 1];
      if (tr.gone) e.visible = false;
      else { e.position.set(last[0], 0.035, -last[1]); e.scale.set(tr.r, tr.r, 1); e.material.color.copy(tr.id === shooter.id ? CREAM : GOLD); e.visible = true; }
      k++;
    }
  }
  // the trail behind a marble after the shot
  follow(b) { this.trailBall = b; this.trailPts = b ? [[b.x, b.y]] : []; this.trailFade = 1; }
  updateTrail(dt) {
    const b = this.trailBall;
    if (b && b.active && b.speed > 0.05) {
      const last = this.trailPts[this.trailPts.length - 1];
      if (!last || Math.hypot(b.x - last[0], b.y - last[1]) > 0.15) this.trailPts.push([b.x, b.y]);
      if (this.trailPts.length > 400) this.trailPts.shift();
      this.trailFade = 1;
    } else this.trailFade = Math.max(0, this.trailFade - dt * 0.8);
    if (!b || this.trailPts.length < 2 || this.trailFade <= 0) { this.trail.hide(); return; }
    const pts = this.trailPts.slice().reverse();
    if (b.active) pts.unshift([b.x, b.y]);
    let len = 0;
    for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    this.trail.mat.uniforms.alpha.value = 0.4 * this.trailFade;
    this.trail.set(pts, { fade: [Math.min(2, len * 0.2), Math.max(len, 0.1)], head: b.r * 0.9, h: 0.03 });
  }
}

// run the shot ahead in a copy of the floor.  Your marble's path, where it first touches another marble, and (for
// 天眼) where every marble goes.  Without 天眼 the look-ahead stops a little after the first touch and at the rim
// of a hole, so the arrow shows the line but not whether the marble will drop.
// the first marble a marble moving along (dx, dy) would touch, on a straight line: {o, t} (t: distance to go)
export function firstHit(balls, b, dx, dy) {
  let best = null, bt = 1e9;
  for (const o of balls) {
    if (o === b || !o.active || o.ghost) continue;
    const R = b.r + o.r, ox = o.x - b.x, oy = o.y - b.y;
    const t = ox * dx + oy * dy, d2 = ox * ox + oy * oy - t * t;
    if (t <= 0 || d2 > R * R) continue;
    const th = t - Math.sqrt(R * R - d2);
    if (th < bt) { bt = th; best = o; }
  }
  return best ? { o: best, t: bt } : null;
}

export function predict(phys, b, dir, v, { full = false, maxT = 6 } = {}) {
  const w = phys.clone(); w.hz = full ? 240 : 120;
  const sb = w.balls[b.id];
  sb.ghost = false; sb.active = true;
  const line = firstHit(w.balls, sb, dir[0], dir[1]);   // the marble runs straight until it first touches
  const x0 = sb.x, y0 = sb.y;
  sb.push(dir[0] * v, dir[1] * v);
  const path = [[sb.x, sb.y]];
  let contact = null, stops = false, s = 0;
  const all = full ? new Map() : null;
  const start = full ? w.balls.map((o) => [o.x, o.y]) : null;
  // the rim of a hole stops the look-ahead only once the marble has been clear of it (not the hole it starts beside)
  const nearRim = (H) => Math.hypot(sb.x - H.x, sb.y - H.y) < H.R + 0.15;
  const armed = new Set(w.holes.filter((H) => !nearRim(H)));
  const dt = 1 / 60;
  for (let t = 0; t < (full ? 9 : maxT); t += dt) {
    w.step(dt);
    for (const e of w.events) {
      if (!contact && e.type === 'ball' && (e.a === sb || e.b === sb)) {
        const o = e.a === sb ? e.b : e.a;
        contact = line && line.o.id === o.id
          ? { x: x0 + dir[0] * line.t, y: y0 + dir[1] * line.t, i: path.length, s: line.t }
          : { x: sb.x, y: sb.y, i: path.length, s };
        // the path up to the touch ends exactly there
        path.push([contact.x, contact.y]); contact.i = path.length - 1;
      }
    }
    w.events.length = 0;
    const last = path[path.length - 1];
    s += Math.hypot(sb.x - last[0], sb.y - last[1]);
    path.push([sb.x, sb.y]);
    if (full) {
      for (const o of w.balls) {
        if (!o.active && !all.has(o.id)) continue;
        const p0 = start[o.id];
        if (!all.has(o.id) && Math.hypot(o.x - p0[0], o.y - p0[1]) < 0.05) continue;
        if (!all.has(o.id)) all.set(o.id, { id: o.id, r: o.r, pts: [p0.slice()], gone: false });
        const tr = all.get(o.id), lp = tr.pts[tr.pts.length - 1];
        if (o.active && Math.hypot(o.x - lp[0], o.y - lp[1]) > 0.12) tr.pts.push([o.x, o.y]);
      }
      if (!w.moving) break;
      continue;
    }
    if (contact && path.length - contact.i > 40) break;
    let rim = false;
    for (const H of w.holes) {
      if (!nearRim(H)) armed.add(H);
      else if (armed.has(H) && sb.leaving !== H) rim = true;
    }
    if (rim || (sb.trapped && armed.has(sb.trapped))) { stops = false; break; }
    if (sb.speed < 0.05 && sb.z <= 0) { stops = true; break; }
  }
  if (full) for (const tr of all.values()) { const o = w.balls[tr.id]; if (o.hole) { tr.pts.push([o.hole.x, o.hole.y]); } }
  return { path, contact, stops, len: s, all: full ? [...all.values()] : null };
}
