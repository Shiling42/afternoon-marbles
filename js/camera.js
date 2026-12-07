// The view: a point of the floor (the pivot) seen from a direction and a distance.  Dragging the floor turns the
// view about the pivot.  A sideways drag turns it about the vertical axis, an up-and-down drag tilts it; the first
// movement of a drag picks the axis, and a clear change of direction switches it.  A right drag slides the floor
// under the pointer, the wheel comes closer to the point under the pointer, and a double click moves the pivot.
import * as THREE from 'three';

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const deg = (d) => d * Math.PI / 180;

export class CameraRig {
  // room: {x0, x1, y0, y1, h} in floor axes; offset(): pixels to shift the picture right (the board on the left)
  constructor({ camera, toScene, floorAt, room, offset }) {
    this.camera = camera; this.toScene = toScene; this.floorAt = floorAt; this.room = room; this.offset = offset;
    this.t = [0, 0]; this.yaw = -Math.PI / 2; this.pitch = deg(40); this.dist = 30;
    this.lift = 0;                                      // the camera looks this high above the pivot (the opening view of free play)
    this.minPitch = deg(5); this.maxPitch = deg(89); this.minDist = 3; this.maxDist = 90;
    this.anim = null; this.drag = null; this.lastOff = null; this.spin = 0; this.tilt = 0;
    this.baseFov = camera.fov;                          // set again on resize; widened when the room is too small
  }
  get state() { return { t: this.t.slice(), yaw: this.yaw, pitch: this.pitch, dist: this.dist, lift: this.lift }; }
  get busy() { return !!(this.drag && this.drag.moved); }
  // go to a view in T seconds (0: at once)
  set(s, T = 0.8) {
    const R = this.room, t = s.t || this.t;              // the pivot stays on the floor of the room
    const to = { t: [clamp(t[0], R.x0 + 1, R.x1 - 1), clamp(t[1], R.y0 + 1, R.y1 - 1)], yaw: s.yaw ?? this.yaw, pitch: clamp(s.pitch ?? this.pitch, this.minPitch, this.maxPitch), dist: clamp(s.dist ?? this.dist, this.minDist, this.maxDist), lift: s.lift ?? this.lift };
    if (T <= 0) { this.t = to.t; this.yaw = to.yaw; this.pitch = to.pitch; this.dist = to.dist; this.lift = to.lift; this.anim = null; this.apply(); return; }
    this.anim = { from: this.state, to, k: 0, T };
  }
  // the view from a camera position toward a point of the floor (both in floor axes)
  lookFrom(pos, target, T = 0.8) {
    let [tx, ty, tz] = [target[0], target[1], target[2] || 0];
    if (tz && pos[2] > tz) {                            // a point above the floor: follow the line of sight down to it
      const k = pos[2] / (pos[2] - tz); tx = pos[0] + (tx - pos[0]) * k; ty = pos[1] + (ty - pos[1]) * k;
    }
    target = [tx, ty];
    const dx = pos[0] - target[0], dy = pos[1] - target[1], dz = pos[2];
    const d = Math.hypot(dx, dy, dz);
    this.set({ t: [target[0], target[1]], yaw: Math.atan2(dy, dx), pitch: Math.asin(clamp(dz / d, -1, 1)), dist: d, lift: 0 }, T);
  }
  clampT() {
    const R = this.room;
    this.t[0] = clamp(this.t[0], R.x0 + 1, R.x1 - 1); this.t[1] = clamp(this.t[1], R.y0 + 1, R.y1 - 1);
  }
  // how far the camera can go back from the pivot before a wall or the ceiling is in the way
  reach() {
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const dx = cp * Math.cos(this.yaw), dy = cp * Math.sin(this.yaw), dz = sp;
    const R = this.room, m = 0.6;
    const lim = (p, v, lo, hi) => (v > 1e-6 ? (hi - p) / v : v < -1e-6 ? (lo - p) / v : Infinity);
    return { dx, dy, dz, d: Math.max(0.5, Math.min(lim(this.t[0], dx, R.x0 + m, R.x1 - m), lim(this.t[1], dy, R.y0 + m, R.y1 - m), lim(0, dz, 0.3, R.h - m))) };
  }
  // the farthest the view can usefully be: past it the lens is as wide as it goes and nothing changes
  get farthest() {
    const t0 = Math.tan(this.baseFov * Math.PI / 360);
    return Math.min(this.maxDist, this.reach().d * Math.tan(deg(35)) / t0);
  }
  // put the camera where the state says, nearer the pivot if a wall is in the way (the view keeps its direction)
  apply() {
    const { dx, dy, dz, d: room } = this.reach();
    const d = Math.min(this.dist, room);
    // a wall or the ceiling in the way: a wider lens shows what the camera would see from farther back
    const t0 = Math.tan(this.baseFov * Math.PI / 360), t1 = Math.min(Math.tan(deg(35)), t0 * Math.max(1, this.dist / d));
    const fov = Math.max(this.baseFov, 2 * Math.atan(t1) * 180 / Math.PI);
    if (Math.abs(fov - this.camera.fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    this.camera.position.copy(this.toScene(this.t[0] + dx * d, this.t[1] + dy * d, dz * d));
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.toScene(this.t[0], this.t[1], this.lift));
    this.camera.updateMatrixWorld();
  }
  // the picture's centre moves right of the board, so that the pivot sits in the middle of the free space
  frameOffset(force = false) {
    const off = Math.round(this.offset ? this.offset() : 0);
    if (off === this.lastOff && !force) return;
    this.lastOff = off;
    const W = window.innerWidth, H = window.innerHeight;
    if (off) this.camera.setViewOffset(W, H, -off, 0, W, H); else this.camera.clearViewOffset();
  }
  update(dt) {
    if (this.anim) {
      const a = this.anim; a.k = Math.min(1, a.k + dt / a.T); const e = ease(a.k);
      this.t = [a.from.t[0] + (a.to.t[0] - a.from.t[0]) * e, a.from.t[1] + (a.to.t[1] - a.from.t[1]) * e];
      this.yaw = a.from.yaw + wrap(a.to.yaw - a.from.yaw) * e;
      this.pitch = a.from.pitch + (a.to.pitch - a.from.pitch) * e;
      this.dist = a.from.dist * Math.pow(a.to.dist / a.from.dist, e);
      this.lift = a.from.lift + (a.to.lift - a.from.lift) * e;
      if (a.k >= 1) this.anim = null;
    }
    if (this.spin || this.tilt) {                       // keys held
      this.anim = null;
      this.yaw += this.spin * dt * 1.6;
      this.pitch = clamp(this.pitch + this.tilt * dt * 0.9, this.minPitch, this.maxPitch);
    }
    this.frameOffset();
    this.apply();
  }
  // ------------------------------------------------------------ dragging
  begin(kind, x, y) {                                   // kind: 'turn' or 'pan'
    this.anim = null;
    this.drag = { kind, x, y, x0: x, y0: y, axis: null, recent: [], moved: false, p0: kind === 'pan' ? this.floorAt(x, y) : null };
  }
  move(x, y) {
    const d = this.drag;
    if (!d) return;
    let dx = x - d.x, dy = y - d.y;
    d.x = x; d.y = y;
    if (!d.moved && Math.hypot(x - d.x0, y - d.y0) > 4) d.moved = true;
    const H = window.innerHeight, now = performance.now();
    if (d.kind === 'pan') {
      const p1 = this.floorAt(x, y);
      if (d.p0 && p1) { this.t[0] += d.p0[0] - p1[0]; this.t[1] += d.p0[1] - p1[1]; this.clampT(); this.apply(); }
      return;
    }
    if (!d.axis) {                                      // the first few pixels pick the axis
      const ax = x - d.x0, ay = y - d.y0;
      if (Math.hypot(ax, ay) < 7) return;
      d.axis = Math.abs(ax) >= Math.abs(ay) ? 'yaw' : 'pitch';
      dx = ax; dy = ay;
    } else {                                            // a clear change of direction switches the axis
      d.recent.push([now, dx, dy]);
      while (d.recent.length && now - d.recent[0][0] > 180) d.recent.shift();
      let sx = 0, sy = 0;
      for (const r of d.recent) { sx += r[1]; sy += r[2]; }
      const along = d.axis === 'yaw' ? sx : sy, across = d.axis === 'yaw' ? sy : sx;
      if (Math.abs(across) > 26 && Math.abs(across) > 2.5 * Math.abs(along)) { d.axis = d.axis === 'yaw' ? 'pitch' : 'yaw'; d.recent = []; }
    }
    if (d.axis === 'yaw') this.yaw += dx / H * 2 * Math.PI * 0.7;
    else this.pitch = clamp(this.pitch + dy / H * Math.PI * 0.85, this.minPitch, this.maxPitch);
  }
  end() { this.drag = null; }
  // ------------------------------------------------------------ wheel, pinch, pivot
  // closer or farther; the point of the floor under the pointer stays under it
  zoom(f, x, y) {
    this.anim = null;
    const p0 = x != null ? this.floorAt(x, y) : null;
    const far = Math.max(this.minDist, this.farthest);
    this.dist = clamp(Math.min(this.dist, far) * f, this.minDist, far);
    this.apply();
    const p1 = p0 ? this.floorAt(x, y) : null;
    if (p0 && p1) { this.t[0] += p0[0] - p1[0]; this.t[1] += p0[1] - p1[1]; this.clampT(); this.apply(); }
  }
  pivot(p, T = 0.45) { if (p) this.set({ t: p }, T); }
}
