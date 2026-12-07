// Marble physics on a flat floor: sliding friction that turns sliding into rolling, rolling resistance,
// spin about the vertical, glass-on-glass collisions with restitution and friction, walls and chalk barriers,
// holes in the floor, marbles dropped from a height that bounce, and force fields.  Floor coordinates (x, y),
// z up; lengths in scene units (about six to a metre), so g = 9.81 m/s^2 is 58.9 units/s^2.

export const G = 58.9;

export class Ball {
  constructor({ x = 0, y = 0, z = 0, r = 1, density = 1, id = 0, kind = 'plain', data = {} } = {}) {
    this.x = x; this.y = y; this.z = z; this.vx = 0; this.vy = 0; this.vz = 0;
    this.wx = 0; this.wy = 0; this.wz = 0;           // angular velocity (rad/s), floor axes
    this.r = r; this.m = density * r * r * r; this.I = 0.4 * this.m * r * r;
    this.id = id; this.kind = kind; this.data = data;
    this.sleep = 0;                                  // seconds spent nearly at rest
    this.asleep = false;
    this.active = true;                              // inactive balls take no part (captured, hidden)
    this.pinned = false;                             // pinned balls do not move (but are hit)
    this.lastHit = -1;
    this.hole = null;                                // the hole the marble sits in
    this.trapped = null;                             // the hole it is falling into
    this.leaving = null;                             // the hole it is shot out of: no pull until it is clear
    this.sink = 0;                                   // how far it has dropped below the floor, for the picture
    this.ghost = false;                              // being carried (placed by hand): touches nothing
  }
  get speed() { return Math.hypot(this.vx, this.vy); }
  wake() { this.asleep = false; this.sleep = 0; }
  push(vx, vy) {
    if (this.hole) { this.leaving = this.hole; this.hole = null; this.pinned = false; }
    this.trapped = null;
    this.vx = vx; this.vy = vy; this.wx = 0; this.wy = 0; this.wz = 0; this.wake();
  }
  place(x, y) { this.x = x; this.y = y; this.z = 0; this.vx = this.vy = this.vz = 0; this.wx = this.wy = this.wz = 0; this.hole = this.trapped = this.leaving = null; this.pinned = false; this.sink = 0; this.asleep = true; }
}

export class World {
  constructor(opts = {}) {
    this.balls = [];
    this.bounds = opts.bounds || { x0: -15, x1: 40, y0: -40, y1: 60 };
    this.segments = [];          // chalk barriers: {ax, ay, bx, by, t, e, on}
    this.holes = [];             // {x, y, R, depth, pull, damp}
    this.muSlide = 0.20;         // sliding friction on polished terrazzo
    this.muRoll = 0.03;          // rolling resistance
    this.muSpin = 0.06;          // friction against spin about the vertical
    this.eBall = 0.93;           // glass on glass
    this.muBall = 0.06;          // friction between marbles
    this.eWall = 0.55;           // plaster and wainscot
    this.eFloor = 0.38;          // a marble dropped on the floor
    this.heat = 0;               // temperature of the floor's kicks (units^2/s^2 per unit mass)
    this.gamma = 0.6;            // damping that goes with the heat
    this.field = null;           // optional (ball, out) => adds acceleration to out[0], out[1]
    this.hz = 480;               // substeps per second
    this.time = 0;
    this.events = [];            // collisions for sound and rules: {type, a, b, j, x, y}
    this.rng = Math.random;
  }
  add(b) { b.id = this.balls.length; this.balls.push(b); return b; }
  clear() { this.balls.length = 0; this.segments.length = 0; this.holes.length = 0; }
  awake() { return this.balls.some((b) => b.active && !b.pinned && !b.asleep); }
  get moving() { return this.balls.some((b) => b.active && !b.pinned && (b.speed > 0.05 || b.z > 0 || b.trapped)); }

  // a copy for looking ahead (the opponent's planning); holes, segments and the field are shared, read only
  clone() {
    const w = new World({ bounds: this.bounds });
    for (const k of ['muSlide', 'muRoll', 'muSpin', 'eBall', 'muBall', 'eWall', 'eFloor', 'gamma', 'hz']) w[k] = this[k];
    w.field = this.field; w.segments = this.segments.slice(); w.holes = this.holes.slice();
    w.balls = this.balls.map((b) => Object.assign(Object.create(Ball.prototype), b));
    w.rng = () => 0.5;
    return w;
  }

  step(dt) {
    const n = Math.max(1, Math.ceil(dt * this.hz));
    const h = dt / n;
    for (let s = 0; s < n; s++) this.substep(h);
  }

  substep(h) {
    const B = this.balls, g = G, acc = [0, 0];
    this.time += h;
    for (const b of B) {
      if (!b.active || b.pinned) continue;
      if (b.asleep && this.heat <= 0 && !this.field) continue;
      // in the air: falls and bounces on the floor
      if (b.z > 0 || b.vz !== 0) {
        b.vz -= g * h; b.z += b.vz * h;
        if (b.z <= 0) {
          b.z = 0;
          if (b.vz < -2.5) { this.events.push({ type: 'floor', a: b, j: b.m * -b.vz, v: -b.vz, x: b.x, y: b.y }); b.vz = -b.vz * this.eFloor; }
          else b.vz = 0;
        }
      }
      const air = b.z > 0.002;
      // external field
      if (this.field) {
        acc[0] = 0; acc[1] = 0;
        this.field(b, acc);
        if (acc[0] || acc[1]) { b.vx += acc[0] * h; b.vy += acc[1] * h; b.wake(); }
      }
      // heat: a warm floor kicks the marbles (Langevin), and damps them in turn
      if (this.heat > 0) {
        const s = Math.sqrt(2 * this.gamma * this.heat * h / b.m);
        b.vx += s * gauss(this.rng) - this.gamma * b.vx * h;
        b.vy += s * gauss(this.rng) - this.gamma * b.vy * h;
        b.wake();
      }
      // holes: inside the rim the floor falls away; the marble is pulled toward the middle and loses energy
      // against the walls.  One that can no longer climb back over the rim drops in.
      b.sink = 0;
      if (!air) for (const H of this.holes) {
        const dx = b.x - H.x, dy = b.y - H.y, d2 = dx * dx + dy * dy;
        if (d2 >= H.R * H.R) {                        // outside this hole (knocked back over the rim, too)
          if (b.leaving === H) b.leaving = null;
          if (b.trapped === H) b.trapped = null;
          continue;
        }
        if (b.leaving === H) { if (v2of(b) > 0.3) continue; b.leaving = null; }   // too weak to climb out
        const d = Math.sqrt(d2) || 1e-6, q = d / H.R;
        const damp = b.trapped === H ? H.damp * 5 : H.damp;
        b.vx -= (dx / d * H.pull * q + damp * b.vx) * h;
        b.vy -= (dy / d * H.pull * q + damp * b.vy) * h;
        b.sink = H.depth * (1 - q * q);
        if (!b.trapped) {
          const v2 = b.vx * b.vx + b.vy * b.vy;
          if (0.5 * v2 + 0.5 * H.pull * H.R * q * q < 0.5 * H.pull * H.R * 0.92) {
            b.trapped = H;
            this.events.push({ type: 'hole', a: b, hole: H, v: Math.sqrt(v2), x: H.x, y: H.y });
          }
        } else if (b.trapped === H && d < 0.08 * H.R && v2of(b) < 0.25) {
          b.x = H.x; b.y = H.y; b.vx = b.vy = 0; b.wx = b.wy = b.wz = 0;
          b.hole = H; b.trapped = null; b.pinned = true; b.sink = H.depth;
          this.events.push({ type: 'settle', a: b, hole: H, x: H.x, y: H.y });
        }
        b.wake();
      }
      if (b.pinned) continue;
      // contact with the floor
      if (!air) {
        const ux = b.vx - b.r * b.wy, uy = b.vy + b.r * b.wx;
        const us = Math.hypot(ux, uy);
        if (us > 1e-4) {
          // sliding: friction opposes the slip and spins the marble up until it rolls
          let F = this.muSlide * b.m * g;
          const k = 3.5 * h / b.m;                         // change of slip per unit force: (1/m + r^2/I) h
          if (F * k > us) F = us / k;                      // reach rolling exactly, no overshoot
          const fx = -F * ux / us, fy = -F * uy / us;
          b.vx += fx / b.m * h; b.vy += fy / b.m * h;
          b.wx += b.r * fy / b.I * h; b.wy += -b.r * fx / b.I * h;
        } else {
          // rolling: resistance slows it; the spin follows the motion
          const v = Math.hypot(b.vx, b.vy);
          if (v > 0) {
            const dv = Math.min(v, this.muRoll * g * h * (1 + 0.6 / (1 + v)));
            b.vx -= dv * b.vx / v; b.vy -= dv * b.vy / v;
          }
          b.wx = -b.vy / b.r; b.wy = b.vx / b.r;
        }
        if (b.wz) {
          const d = this.muSpin * g / b.r * h * 2.5;
          b.wz = Math.abs(b.wz) <= d ? 0 : b.wz - Math.sign(b.wz) * d;
        }
      }
      b.x += b.vx * h; b.y += b.vy * h;
    }
    this.collide();
    for (const b of B) {
      if (!b.active || b.pinned || b.asleep) continue;
      if (b.speed < 0.04 && Math.abs(b.wz) < 0.2 && this.heat <= 0 && b.z <= 0 && !b.trapped) {
        b.sleep += h;
        if (b.sleep > 0.4) { b.asleep = true; b.vx = b.vy = b.wx = b.wy = b.wz = 0; }
      } else b.sleep = 0;
    }
  }

  collide() {
    const B = this.balls, nb = B.length;
    for (let i = 0; i < nb; i++) {
      const a = B[i];
      if (!a.active || a.ghost) continue;
      for (let j = i + 1; j < nb; j++) {
        const b = B[j];
        if (!b.active || b.ghost || (a.pinned && b.pinned)) continue;
        if (Math.abs(a.z - b.z) > 0.6 * Math.min(a.r, b.r)) continue;      // one is in the air above the other
        const dx = b.x - a.x, dy = b.y - a.y, dz = (b.r - b.sink) - (a.r - a.sink);
        const R = a.r + b.r;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= R * R) continue;
        if (a.asleep && b.asleep) { if (d2 > (R - 0.002) * (R - 0.002)) continue; }
        const d = Math.sqrt(d2) || 1e-6;
        // the line of centres is tilted when the radii differ; only its horizontal part moves the marbles
        let nx = dx / d, ny = dy / d;
        const nh = Math.hypot(nx, ny) || 1e-6;
        const ia = a.pinned ? 0 : 1 / a.m, ib = b.pinned ? 0 : 1 / b.m;
        // separate
        const pen = R - d;
        const sx = nx / nh, sy = ny / nh;
        const wsum = ia + ib || 1;
        a.x -= sx * pen * ia / wsum; a.y -= sy * pen * ia / wsum;
        b.x += sx * pen * ib / wsum; b.y += sy * pen * ib / wsum;
        // normal impulse
        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (vn >= 0) continue;
        const e = Math.abs(vn) < 0.3 ? 0.2 : this.eBall;
        const J = -(1 + e) * vn / wsum;
        a.vx -= J * nx * ia; a.vy -= J * ny * ia;
        b.vx += J * nx * ib; b.vy += J * ny * ib;
        // friction at the contact: relative velocity of the touching points, across the normal
        const rax = a.r * nx, ray = a.r * ny, rbx = -b.r * nx, rby = -b.r * ny;   // horizontal parts of the arms
        const vax = a.vx - a.wz * ray, vay = a.vy + a.wz * rax;
        const vbx = b.vx - b.wz * rby, vby = b.vy + b.wz * rbx;
        let tx = (vbx - vax), ty = (vby - vay);
        const tn = tx * nx + ty * ny; tx -= tn * nx; ty -= tn * ny;
        const ts = Math.hypot(tx, ty);
        if (ts > 1e-5) {
          const Jt = Math.min(this.muBall * J, ts / (wsum * 3.5));
          const fx = Jt * tx / ts, fy = Jt * ty / ts;
          a.vx += fx * ia; a.vy += fy * ia; b.vx -= fx * ib; b.vy -= fy * ib;
          if (ia) a.wz += (rax * fy - ray * fx) / a.I;
          if (ib) b.wz -= (rbx * fy - rby * fx) / b.I;
        }
        if (!a.pinned) a.wake();
        if (!b.pinned) b.wake();
        a.lastHit = b.id; b.lastHit = a.id;
        this.events.push({ type: 'ball', a, b, j: J, v: -vn, x: 0.5 * (a.x + b.x), y: 0.5 * (a.y + b.y), z: 0.5 * (a.r + b.r + a.z + b.z - a.sink - b.sink) });
      }
      if (a.pinned) continue;
      // room walls
      const W = this.bounds;
      for (const [axis, lim, sgn] of [['x', W.x0 + a.r, 1], ['x', W.x1 - a.r, -1], ['y', W.y0 + a.r, 1], ['y', W.y1 - a.r, -1]]) {
        const p = a[axis], v = axis === 'x' ? 'vx' : 'vy';
        if ((p - lim) * sgn < 0) {
          a[axis] = lim;
          if (a[v] * sgn < 0) {
            const vn = Math.abs(a[v]);
            a[v] = sgn * vn * this.eWall;
            this.events.push({ type: 'wall', a, j: a.m * vn, v: vn, x: a.x, y: a.y });
          }
        }
      }
      // chalk barriers (segments with a half thickness)
      for (const s of this.segments) {
        if (s.on === false) continue;
        const ex = s.bx - s.ax, ey = s.by - s.ay;
        const L2 = ex * ex + ey * ey || 1e-9;
        let t = ((a.x - s.ax) * ex + (a.y - s.ay) * ey) / L2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = s.ax + t * ex, py = s.ay + t * ey;
        let qx = a.x - px, qy = a.y - py;
        const dist = Math.hypot(qx, qy), lim = a.r + (s.t || 0.05);
        if (dist >= lim) continue;
        if (dist < 1e-9) { qx = -ey; qy = ex; } else { qx /= dist; qy /= dist; }
        a.x = px + qx * lim; a.y = py + qy * lim;
        const vn = a.vx * qx + a.vy * qy;
        if (vn < 0) {
          const e = s.e ?? 0.8;
          a.vx -= (1 + e) * vn * qx; a.vy -= (1 + e) * vn * qy;
          this.events.push({ type: 'segment', a, s, j: a.m * -vn, v: -vn, x: a.x, y: a.y });
        }
      }
    }
  }
}

const v2of = (b) => b.vx * b.vx + b.vy * b.vy;

// run a world until everything is still (or a time limit), calling back on each collision
export function settle(w, { maxT = 8, dt = 1 / 60, onEvent = null } = {}) {
  let t = 0;
  while (t < maxT) {
    w.step(dt); t += dt;
    if (onEvent) for (const e of w.events) onEvent(e);
    w.events.length = 0;
    if (!w.moving) break;
  }
  return t;
}

let spare = null;
export function gauss(rng = Math.random) {
  if (spare !== null) { const s = spare; spare = null; return s; }
  let u, v, s;
  do { u = 2 * rng() - 1; v = 2 * rng() - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
  const f = Math.sqrt(-2 * Math.log(s) / s);
  spare = v * f;
  return u * f;
}
