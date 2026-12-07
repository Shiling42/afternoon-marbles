// 出圈: the school-yard game.  Each side puts six marbles into a chalk ring, laid out like a plum blossom.  You
// shoot from anywhere on the ring line, one shot a turn; a marble knocked wholly out of the ring is yours, picked
// up the moment it crosses the line.  Two or more in one shot earn one more shot.  First to seven wins, and the
// winner also takes what is left.
import { MatchMode, search, rot, unit } from '../match.js';
import { settle } from '../physics.js';
import { randomKind } from '../marbles.js';

const C = [1.5, 1.5], R = 9, TR = 0.8, WIN = 7, PUT = 6;
// a plum blossom: one in the middle, six around it, six more outside (gaps between them, so a hit does not run
// down a row), turned at random
const blossom = () => {
  const a0 = Math.random() * 6.283, pts = [[0, 0]];
  for (let k = 0; k < 6; k++) {
    pts.push([2.7 * Math.cos(a0 + k * Math.PI / 3), 2.7 * Math.sin(a0 + k * Math.PI / 3)]);
    pts.push([5.2 * Math.cos(a0 + (k + 0.5) * Math.PI / 3), 5.2 * Math.sin(a0 + (k + 0.5) * Math.PI / 3)]);
  }
  return pts;
};
const dC = (b) => Math.hypot(b.x - C[0], b.y - C[1]);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rnd = randomKind;

export class RingMode extends MatchMode {
  start() {
    const g = this.g;
    g.rule(`各押${PUT}颗进圈，摆成梅花。轮流从圈线上任意一点弹一下，把弹珠整颗打出圈线就归你；一下打出两颗以上，可以再弹一下（每轮一次）。先拿到${WIN}颗的赢，圈里剩下的也归他。`);
    this.vmax = 24;
    g.phys.muRoll = 0.04;
    if (!this.duo && g.pouch.total < PUT) {
      g.hint(`弹珠袋里不够${PUT}颗了。`);
      g.actions([['去小卖部买一袋', () => { g.pouch.buy(10); g.renderPouch(); g.sound.collect(4); g.restart(); }]]);
      this.over = true;
      return;
    }
    // the ring, the names and where each side's winnings will lie
    g.chalk.circle(C[0], C[1], R, { width: 0.17, passes: 5 });
    g.chalk.text(this.players[0].name, C[0] + R + 2.55, C[1] + 6.9, { size: 1.3 });
    g.chalk.text(this.players[1].name, C[0] - 7.9, C[1] + R + 2.05, { size: 1.3 });
    g.chalk.commit();
    // the stake: six of yours (taken from the bag when the match ends), six of theirs, one from the shop
    this.put = this.duo ? [] : g.pouch.sample(PUT);
    const kinds = shuffle([...(this.put.length ? this.put : Array.from({ length: PUT }, rnd)), ...Array.from({ length: PUT }, rnd), rnd()]);
    this.targets = blossom().map((p, k) => g.addMarble(C[0] + p[0], C[1] + p[1], kinds[k], { r: TR }));
    for (const p of this.players) {
      p.ball = g.addMarble(C[0], C[1] - R - 3, p.kind, { r: p.r, density: p.density, data: { shooter: true } });
      p.ball.active = false; p.inHand = true; p.pile = [];
    }
    this.players[1].angle = Math.PI / 2 + 0.3; this.players[0].angle = -Math.PI / 2 - 0.15;
    g.frame(C[0], C[1] + 0.8, 34, 44);
    g.actions([['重新开始', () => g.restart()]]);
    this.cur = this.firstPlayer();
    g.wait(0.9).then(() => this.turn());
  }
  slot(k, n) {                                        // where the n-th marble a side has won lies: yours beside
    if (k === 0) return [C[0] + R + 1.7 + (n % 2) * 1.75, C[1] + 5.0 - Math.floor(n / 2) * 1.75];   // the ring, theirs
    return [C[0] + 5.25 - (n % 7) * 1.75, C[1] + R + 2.0 + Math.floor(n / 7) * 1.75];               // across it
  }
  scoreText(p) { return `${p.score} / ${WIN}`; }
  area() { return { c: C, r: R + 3.2 }; }
  // the side of the ring your marble is on (when two people play: whose turn it is), for the standing view
  homeYaw() {
    const p = this.duo ? this.p : this.players[0], b = p.ball;
    if (!b) return -Math.PI / 2;                       // no match (the bag was empty): the near side
    return p.inHand || !b.active ? p.angle : Math.atan2(b.y - C[1], b.x - C[0]);
  }
  lookAt() { return C; }
  humanHint(p) {
    return p.inHand ? '在圈线上点一下可以挪位置。按住你的弹珠往后拉，箭头指着它要走的方向，松手弹出；按住 Shift 细调。'
      : '一下打出好几颗：从停下的地方再弹一下！';
  }
  // ------------------------------------------------------------ your marble on the ring line
  onTurn(p) {
    if (p.inHand) this.putOnLine(p, p.angle);
    for (const q of this.players) if (q !== p && q.inHand) q.ball.active = false;
  }
  putOnLine(p, a) {
    const b = p.ball, rr = R + 0.12;
    // slide along the line until the spot is free
    for (let k = 0; k < 60; k++) {
      const x = C[0] + rr * Math.cos(a), y = C[1] + rr * Math.sin(a);
      const free = this.targets.every((t) => !t.active || Math.hypot(t.x - x, t.y - y) > t.r + b.r + 0.05);
      if (free) break;
      a += 0.05 * (k % 2 ? k : -k);
    }
    p.angle = a; b.active = true;
    b.place(C[0] + rr * Math.cos(a), C[1] + rr * Math.sin(a));
  }
  onFloorDown(pt) {
    const p = this.p;
    if (this.over || this.phase !== 'aim' || !p.human || !p.inHand) return false;
    if (Math.abs(Math.hypot(pt[0] - C[0], pt[1] - C[1]) - R) > 2.2) return false;
    this.putOnLine(p, Math.atan2(pt[1] - C[1], pt[0] - C[0]));
    this.g.sound.tap(0.4);
    return true;
  }
  onFloorMove(pt) { if (this.p.inHand && this.p.human && this.phase === 'aim') this.putOnLine(this.p, Math.atan2(pt[1] - C[1], pt[0] - C[0])); }
  async aiPlace(p, start) {
    const a1 = Math.atan2(start[1] - C[1], start[0] - C[0]);
    let a0 = p.angle, d = a1 - a0; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
    p.ball.ghost = true;                              // carried along the line: it must not push the marbles
    await this.g.tween(this.g.Q.get('fast') ? 0.05 : 0.25 + 0.25 * Math.abs(d), (t) => {
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      p.angle = a0 + d * e; p.ball.place(C[0] + (R + 0.12) * Math.cos(p.angle), C[1] + (R + 0.12) * Math.sin(p.angle));
    });
    p.ball.place(start[0], start[1]);
    p.ball.ghost = false;
  }
  // ------------------------------------------------------------ a shot
  onShotStart() { this.p.inHand = false; this.n = 0; }
  onForfeit(p) { this.bonus = false; p.inHand = true; p.ball.active = false; }
  update(dt) {
    if (this.over || this.dead || !this.targets) return;
    // a marble that crosses the line is picked up at once, by whoever shoots (or stamped it out)
    const by = this.phase === 'roll' ? this.cur : this.cheater ?? this.cur;
    let won = false;
    for (const t of this.targets) if (t.active && dC(t) > R + t.r) { this.capture(t, by); won = true; }
    if (won && this.phase !== 'roll' && this.phase !== 'resolve') { const end = this.ended(); if (end != null) { this.finish(end); return; } }
    const b = this.p && this.p.ball;
    if (this.phase === 'roll' && b && b.active && dC(b) > R + 3.5 && (b.x - C[0]) * b.vx + (b.y - C[1]) * b.vy > 0) this.pickUp(this.p);
    if (this.phase !== 'roll') return;
    // a marble crawling toward the line: will it make it?  Slow the world down and watch.
    for (const t of this.targets) {
      if (!t.active || t.asleep) continue;
      const d = dC(t), v = t.speed;
      if (d < R - 1.5 || d > R + t.r + 0.5 || v < 0.15 || v > 4.5) continue;
      const vr = ((t.x - C[0]) * t.vx + (t.y - C[1]) * t.vy) / d;
      if (vr < 0.3 * v) continue;
      const left = v * v / (2 * this.g.phys.muRoll * 58.9 * 1.4);   // roughly how far it still rolls
      if (Math.abs(d + left * vr / v - (R + t.r)) < 0.9) {
        this.g.slowMo(0.3, 0.12);
      }
    }
  }
  // your marble has left the ring and is still going: a hand catches it and puts it back by the line
  pickUp(p) {
    const b = p.ball, a = Math.atan2(b.y - C[1], b.x - C[0]), v = this.g.view(b);
    p.angle = a;
    v.flyTo(C[0] + (R + 1.2) * Math.cos(a), C[1] + (R + 1.2) * Math.sin(a), 0.45, 1.6, () => { v.parked = null; });
  }
  resolve() {
    const g = this.g, p = this.p, pi = this.cur, b = p.ball;
    for (const t of this.targets) if (t.active && dC(t) > R + t.r) this.capture(t, pi);
    const n = this.n || 0;
    for (const t of this.targets) if (t.active && dC(t) > R - 0.25) g.fx.pop('差一点', t.x, t.y, { size: 22, color: '#e9e2cf' });
    this.board();
    const end = this.ended();
    if (end != null) return { winner: end };
    if (n >= 2 && !this.bonus) {                       // two or more at once: one more shot (once a turn)
      this.bonus = true;
      g.fx.pop('再弹一下', b.x, b.y, { size: 24 });
      if (dC(b) >= R) { p.inHand = true; p.angle = Math.atan2(b.y - C[1], b.x - C[0]); b.active = false; }
      return { again: true, good: true };
    }
    // the turn passes: the marble is picked up
    this.bonus = false;
    p.inHand = true;
    if (b.active && dC(b) < R + 3) p.angle = Math.atan2(b.y - C[1], b.x - C[0]);
    b.active = false;
    return { again: false, good: n > 0 };
  }
  ended() {
    const pi = this.cur, p = this.players[pi], o = this.players[1 - pi];
    for (const k of [pi, 1 - pi]) if (this.players[k].score >= WIN) return k;
    if (this.targets.every((t) => !t.active)) return p.score >= o.score ? pi : 1 - pi;
    return null;
  }
  // a stamp or a breath between shots knocked marbles out: they went to whoever did it; the match may be over
  afterCheat() {
    const by = this.cheater ?? this.cur;
    for (const t of this.targets) if (t.active && dC(t) > R + t.r) this.capture(t, by);
    this.board();
    const end = this.ended();
    if (end != null) this.finish(end);
  }
  capture(t, pi) {
    const g = this.g, p = this.players[pi];
    const [x, y] = this.slot(pi, p.pile.length);
    p.pile.push(t.kind); p.score++;
    const k = this.phase === 'roll' && pi === this.cur ? (this.n = (this.n || 0) + 1) : 1;
    g.fx.pop('+1', t.x, t.y, { size: 30 });
    if (k >= 2) g.fx.pop(['', '', '一石二鸟', '三连出', '满堂彩'][Math.min(4, k)], C[0], C[1] + 1.5, { size: 40, T: 1.8, rise: 70 });
    g.sound.note(k - 1);
    g.view(t).flyTo(x, y, 0.75, 2.6, () => g.sound.collect(1));
    this.board();
  }
  // marbles you knocked out are yours; the winner also takes what is left in the ring
  stakes(w) {
    const g = this.g, got = this.players[0].pile.slice();
    if (w === 0) for (const t of this.targets) if (t.active) got.push(t.kind);
    g.pouch.remove(this.put);
    for (const k of got) g.pouch.add(k);
    const net = got.length - this.put.length;
    return [`押了${this.put.length}颗，收回${got.length}颗：${net > 0 ? `赚了${net}颗` : net < 0 ? `亏了${-net}颗` : '不赚不亏'}。`];
  }
  // ------------------------------------------------------------ the classmate's plan
  async plan(p, foe) {
    const g = this.g, ball = p.ball;
    const targets = this.targets.filter((t) => t.active);
    const powers = foe.depth >= 3 ? [0.3, 0.38, 0.46, 0.55, 0.66, 0.8] : foe.depth === 2 ? [0.34, 0.45, 0.58, 0.72] : [0.4, 0.55, 0.7];
    const offs = foe.depth >= 3 ? [0, -0.3, 0.3, -0.6, 0.6] : foe.depth === 2 ? [0, -0.35, 0.35] : [0, 0.4];
    let cands = [];
    if (p.inHand) {
      for (const t of targets) {
        const rad = dC(t) > 0.1 ? unit(t.x - C[0], t.y - C[1]) : rot([1, 0], Math.random() * 6.28);
        for (const o of offs) {
          const d = rot(rad, o);
          const qx = t.x - C[0], qy = t.y - C[1], bb = qx * d[0] + qy * d[1], cc = qx * qx + qy * qy - (R + 0.12) * (R + 0.12);
          const s = bb + Math.sqrt(Math.max(0, bb * bb - cc));
          const start = [t.x - s * d[0], t.y - s * d[1]];
          if (targets.some((o) => Math.hypot(o.x - start[0], o.y - start[1]) < o.r + ball.r + 0.05)) continue;
          for (const pw of powers) cands.push({ start, dir: d, power: pw });
        }
      }
    } else {
      const S = [ball.x, ball.y];
      for (const t of targets) {
        const opts = [unit(t.x - S[0], t.y - S[1])];
        const rad = dC(t) > 0.1 ? unit(t.x - C[0], t.y - C[1]) : unit(t.x - S[0], t.y - S[1]);
        for (const o of offs) {
          const d = rot(rad, o), G = [t.x - d[0] * (ball.r + t.r), t.y - d[1] * (ball.r + t.r)], dir = unit(G[0] - S[0], G[1] - S[1]);
          if (dir[0] * d[0] + dir[1] * d[1] > 0.4) opts.push(dir);
        }
        for (const dir of opts) for (const pw of powers) cands.push({ dir, power: pw });
      }
    }
    cands = shuffle(cands).slice(0, foe.cap || 20);
    return search(g.phys, cands, (w, c) => {
      const b = w.balls[ball.id];
      b.ghost = false;
      if (c.start) { b.active = true; b.place(c.start[0], c.start[1]); }
      const v = g.speedOf(c.power); b.push(c.dir[0] * v, c.dir[1] * v);
      settle(w, { maxT: 7 });
      let out = 0, near = 0;
      for (const t of w.balls) {
        if (t === b || !t.active || t.data.shooter) continue;
        const d = dC(t);
        if (d > R + t.r) out++; else if (d > R - 1.6) near++;
      }
      return out * 10 + (out >= 2 && dC(b) < R ? 3 : 0) - (out === 0 ? near * 0.4 : 0) + Math.random() * 0.5;
    }, { stop: () => this.dead });
  }
}
