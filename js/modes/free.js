// 随便弹: the picture comes alive.  Twenty-one marbles on a chalk drawing, each of a different kind as in the web viewer.
// Flick any marble, pour out a handful, stamp on the floor and watch them jump, or line them all up to look at.
import { LAYOUT, ORDINARY, KINDS, randomKind } from '../marbles.js';

let PICTURE = null;

export class FreeMode {
  constructor(g) { this.g = g; this.vmax = 42; this.poured = []; }
  async start() {
    const g = this.g;
    if (!PICTURE) PICTURE = await (await fetch('assets/picture.json')).json();
    if (g.mode !== this) return;
    const V = PICTURE.vessels;
    this.drawNetwork();
    this.home = V.map((v) => [v.x, v.y]);
    this.picture = V.map((v, k) => g.addMarble(v.x, v.y, LAYOUT[k % LAYOUT.length], { r: v.r }));
    // the opening view: from (0.3, -17.5, 6.2) toward a point 2.4 above the middle of the floor
    g.home = { t: [0, 0], yaw: Math.atan2(-17.5, 0.3), pitch: Math.asin(6.2 / Math.hypot(0.3, 17.5, 6.2)), dist: Math.hypot(0.3, 17.5, 6.2), lift: 2.4 };
    g.cam.set(g.home, 1.2);
    g.hint('按住任意一颗弹珠往后拉，箭头指着它要走的方向，松手。');
    g.rule('拖动空地转视角：横着拖绕着转，竖着拖抬高放低。右键拖动平移，滚轮远近，双击空地换中心。右上角可以切换俯视、趴下瞄（键 1 到 4）和画质；按 F 进纯享，全屏只留画面。');
    g.actions([['撒一把', () => this.pour()], ['跺一脚', () => this.stomp()], ['摆开看看', () => this.lineup()], ['摆回原位', () => this.reset()]]);
  }
  // the chalk drawing under the marbles: a ring around each, lines between them and one red arrow
  drawNetwork() {
    const g = this.g, V = PICTURE.vessels, [n, m] = PICTURE.hero;
    const ring = (k) => V[k].r + 0.32;
    g.chalk.clear();
    for (const v of V) g.chalk.circle(v.x, v.y, v.r + 0.32, { width: 0.11 });
    for (const [i, j] of PICTURE.tubes) {
      const a = V[i], b = V[j], L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
      const p0 = [a.x + ux * ring(i), a.y + uy * ring(i)], p1 = [b.x - ux * ring(j), b.y - uy * ring(j)];
      if ((i === n && j === m) || (i === m && j === n)) {
        const [s, e] = i === n ? [p0, p1] : [p1, p0];
        g.chalk.arrow(s[0], s[1], e[0], e[1], { width: 0.26, color: 'red', head: 1.0 });
      } else g.chalk.line(p0[0], p0[1], p1[0], p1[1], { width: 0.11 });
    }
    g.chalk.commit();
  }
  // one of each kind in three rows in front of the drawing, each with its name in chalk
  lineup() {
    if (!this.picture) return;
    const g = this.g;
    for (const b of this.poured) b.active = false;
    this.poured = [];
    this.drawNetwork();
    ORDINARY.forEach((kind, i) => {
      const b = this.picture[LAYOUT.indexOf(kind)];
      if (!b) return;
      const x = (3 - (i % 7)) * 3.3, y = -5.4 - Math.floor(i / 7) * 4.3;      // floor +x is on the left of the picture
      b.place(x, y);
      g.chalk.text(KINDS[kind].name, x, y - b.r - 0.75, { size: 0.62, alpha: 0.5 });
    });
    g.chalk.commit();
    g.cam.set({ t: [0, -10.6], yaw: -Math.PI / 2, pitch: 56 * Math.PI / 180, dist: 30, lift: 0 }, 1.0);
  }
  canShoot() { return true; }
  area() { return { c: [0, 1.5], r: 14 }; }
  lookAt() { return [0, 0]; }
  // a handful of marbles dropped where you are looking
  pour() {
    const g = this.g, [cx, cy] = g.cam.t;
    for (let k = 0; k < 10; k++) {
      const a = Math.random() * 6.283, rr = Math.random() * 2.2;
      const b = g.addMarble(cx + rr * Math.cos(a), cy + rr * Math.sin(a), randomKind(), { r: 0.62 + Math.random() * 0.25, z: 3 + Math.random() * 6 });
      b.vx = (Math.random() - 0.5) * 5; b.vy = (Math.random() - 0.5) * 5; b.wz = (Math.random() - 0.5) * 8; b.wake();
      this.poured.push(b);
    }
    while (this.poured.length > 60) this.poured.shift().active = false;
  }
  // every marble on the floor jumps
  stomp() {
    const g = this.g;
    for (const b of g.phys.balls) {
      if (!b.active || b.pinned || b.z > 0) continue;
      b.vz = 5 + Math.random() * 6; b.vx += (Math.random() - 0.5) * 3; b.vy += (Math.random() - 0.5) * 3; b.wake();
    }
    g.fx.shake(0.35); g.sound.thud(30); g.sound.thud(22);
  }
  reset() {
    for (const b of this.poured) b.active = false;
    this.poured = [];
    this.picture.forEach((b, k) => { b.place(this.home[k][0], this.home[k][1]); });
    this.drawNetwork();
    if (this.g.home) this.g.cam.set(this.g.home, 1.0);
  }
}
