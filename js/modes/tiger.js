// 老虎洞: five holes dug in the floor.  Get your marble into them in order, one to five; every hole you make
// lets you shoot again.  After the fifth you are the tiger, and a tiger that hits the other marble eats it.
// Before that, hitting the other marble knocks it away and earns one more shot.
import * as THREE from 'three';
import { MatchMode, search, rot, unit } from '../match.js';
import { settle } from '../physics.js';

const C = [2.0, 3.5], D = 5.0, HR = 1.0, START = C[1] - D - 5.5;
const SPOTS = [[0, -D], [0, 0], [0, D], [D, 0], [-D, 0]];            // 四 lies on the left of the screen (floor +x)
const NUM = ['一', '二', '三', '四', '五'];
const BOX = { x0: C[0] - 12, x1: C[0] + 12, y0: START - 3, y1: C[1] + D + 4.5 };
const STAKE = 3;

export class TigerMode extends MatchMode {
  start() {
    const g = this.g;
    g.rule('按顺序把弹珠弹进一到五号洞，进一个洞就能接着打。五个洞都进了就成了老虎，老虎打中对方就赢。还没成老虎时打中对方，能把它撞远，再多打一次。出了粉笔框就放回框边。');
    this.vmax = 18;                                     // gentle shots: the holes want touch, not force
    this.holes = SPOTS.map(([dx, dy]) => ({ x: C[0] + dx, y: C[1] + dy, R: HR, depth: 0.55, pull: 26, damp: 0.8 }));
    g.phys.holes.push(...this.holes);
    g.room.setHoles(this.holes);
    // chalk: the numbers, the starting line and the box
    this.holes.forEach((h, k) => g.chalk.text(NUM[k], h.x - 1.9, h.y + 1.3, { size: 1.15 }));
    g.chalk.line(C[0] - 4.5, START, C[0] + 4.5, START, { width: 0.13 });
    g.chalk.text('起', C[0] + 5.6, START, { size: 1.0 });
    const B = BOX;
    for (const [a, b] of [[[B.x0, B.y0], [B.x1, B.y0]], [[B.x1, B.y0], [B.x1, B.y1]], [[B.x1, B.y1], [B.x0, B.y1]], [[B.x0, B.y1], [B.x0, B.y0]]])
      g.chalk.line(a[0], a[1], b[0], b[1], { width: 0.09, alpha: 0.3, passes: 3 });
    g.chalk.commit();
    this.players.forEach((p, k) => {
      p.ball = g.addMarble(C[0] + (k ? -1.8 : 1.8), START - 0.9, p.kind, { r: p.r, density: p.density, data: { shooter: true } });
      p.next = 0; p.tiger = false;
      // the ring that marks a tiger
      const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.0, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.5, 0.2), transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.renderOrder = 5; g.world.add(m); p.mark = m;
    });
    // a ring around the hole the player whose turn it is needs next
    this.goal = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.12, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.35, 1.25), transparent: true, opacity: 0, depthWrite: false }));
    this.goal.rotation.x = -Math.PI / 2; this.goal.renderOrder = 5; g.world.add(this.goal);
    this.meshes = [...this.players.map((p) => p.mark), this.goal];
    g.frame(C[0], C[1] - 4.2, 33, 58);
    g.actions([['重新开始', () => g.restart()]]);
    this.cur = this.firstPlayer();
    g.wait(0.9).then(() => this.turn());
  }
  stop() { super.stop(); for (const m of this.meshes || []) { this.g.world.remove(m); m.geometry.dispose(); m.material.dispose(); } }
  scoreText(p) { return p.tiger ? '老虎' : p.next === 0 ? '还没进洞' : `进了${p.next}个洞`; }
  area() { return { c: [C[0], C[1] - 2.5], r: 12.5 }; }
  lookAt(b) {                                         // the low view looks toward the next hole, or the prey
    const p = this.players.find((q) => q.ball === b) || this.p;
    if (p.tiger) { const o = this.players.find((q) => q !== p).ball; return [o.x, o.y]; }
    const h = this.holes[p.next]; return [h.x, h.y];
  }
  humanHint(p) {
    if (p.tiger) return '你是老虎了：打中对方的弹珠就赢！';
    return `下一个：${NUM[p.next]}号洞。按住你的弹珠往后拉，箭头指着它要走的方向，松手弹出；轻一点才停得进洞。`;
  }
  onTurn(p) {
    if (this.lastCur !== this.cur) { this.turnHit = false; this.lastCur = this.cur; }   // a new player's turn
    this.highlight();
  }
  highlight() {
    const h = this.p && !this.p.tiger && !this.over ? this.holes[this.p.next] : null;
    this.goalHole = h;
    if (h) { this.goal.position.set(h.x, 0.03, -h.y); this.goal.scale.setScalar(h.R + 0.25); }
  }
  onShotStart() { this.shot.hit = false; }
  shotEvent(e) {
    const a = this.p.ball, o = this.other.ball;
    if (e.type === 'ball' && ((e.a === a && e.b === o) || (e.a === o && e.b === a))) this.shot.hit = true;
  }
  update(dt, dtReal) {
    this.t = (this.t || 0) + dtReal;
    // a marble that leaves the chalk box is stopped and put back at its edge
    if (!this.over && this.players[0].ball) for (const q of this.players) {
      const qb = q.ball;
      if (!qb.active || qb.pinned || (qb.x >= BOX.x0 && qb.x <= BOX.x1 && qb.y >= BOX.y0 && qb.y <= BOX.y1)) continue;
      qb.place(Math.min(BOX.x1 - qb.r, Math.max(BOX.x0 + qb.r, qb.x)), Math.min(BOX.y1 - qb.r, Math.max(BOX.y0 + qb.r, qb.y)));
      this.g.fx.pop('出框了', qb.x, qb.y, { size: 20, color: '#e9e2cf' });
      this.g.sound.tap(0.5);
    }
    for (const p of this.players) {
      const m = p.mark;
      m.visible = p.tiger && p.ball.active;
      if (!m.visible) continue;
      m.position.set(p.ball.x, 0.03, -p.ball.y); m.scale.setScalar(p.ball.r + 0.6);
      m.material.opacity = 0.55 + 0.25 * Math.sin(this.t * 5);
    }
    this.goal.visible = !!this.goalHole && this.phase === 'aim';
    if (this.goal.visible) this.goal.material.opacity = 0.35 + 0.25 * Math.sin((this.t || 0) * 4);
    if (this.phase !== 'roll') return;
    // a marble creeping toward the hole it needs: slow down and watch
    const b = this.p.ball, h = this.holes[this.p.next];
    if (h && !this.p.tiger && !b.trapped && !b.hole) {
      const d = Math.hypot(b.x - h.x, b.y - h.y), v = b.speed;
      if (d < 3.2 && d > 0.6 && v > 0.3 && v < 5 && ((h.x - b.x) * b.vx + (h.y - b.y) * b.vy) / d > 0.8 * v) {
        this.g.slowMo(0.35, 0.12);
      }
    }
  }
  resolve() {
    const g = this.g, p = this.p, o = this.other, b = p.ball;
    let again = false, good = false;
    if (this.shot.hit) {
      if (p.tiger) {
        g.fx.pop('吃掉！', o.ball.x, o.ball.y, { size: 44, T: 2, rise: 70, color: '#ffd9b0' });
        return { winner: this.cur };
      }
      if (!this.turnHit) { this.turnHit = true; again = true; good = true; g.fx.pop('撞上了，再打一次', o.ball.x, o.ball.y, { size: 24 }); }
    }
    if (b.hole) {
      const k = this.holes.indexOf(b.hole);
      if (k === p.next && !p.tiger) {
        p.next++; again = true; good = true;
        if (p.next === 5) {
          p.tiger = true;
          g.fx.pop(`${this.who(p)}成老虎了！`, b.x, b.y, { size: 40, T: 2.2, rise: 80, color: '#ffd9b0' });
          g.sound.chime(true);
        } else { g.fx.pop(`${NUM[k]}号洞`, b.x, b.y, { size: 30 }); g.sound.chime(true); }
      } else if (k >= 0) g.fx.pop('不是这个洞', b.x, b.y, { size: 20, color: '#e9e2cf' });
    }
    // knocked into the hole it needs next by the other player's shot: that counts for it too
    this.creditHoles(p);
    // out of the chalk box: back to its edge
    for (const q of this.players) {
      const qb = q.ball;
      if (qb.x < BOX.x0 || qb.x > BOX.x1 || qb.y < BOX.y0 || qb.y > BOX.y1) {
        qb.place(Math.min(BOX.x1 - qb.r, Math.max(BOX.x0 + qb.r, qb.x)), Math.min(BOX.y1 - qb.r, Math.max(BOX.y0 + qb.r, qb.y)));
        g.fx.pop('出框了', qb.x, qb.y, { size: 20, color: '#e9e2cf' });
      }
    }
    this.highlight();
    this.board();
    return { again, good };
  }
  creditHoles(except = null) {
    const g = this.g;
    for (const q of this.players) {
      if (q === except || q.tiger || !q.ball.hole || q.ball.hole !== this.holes[q.next]) continue;
      q.next++;
      if (q.next === 5) { q.tiger = true; g.fx.pop(`${this.who(q)}成老虎了`, q.ball.x, q.ball.y, { size: 34, T: 2, rise: 70, color: '#ffd9b0' }); }
      else g.fx.pop(`掉进${NUM[q.next - 1]}号洞，也算`, q.ball.x, q.ball.y, { size: 22 });
      g.sound.note(q.next - 1);
    }
  }
  // a stamp or a breath between shots dropped a marble into the hole it needed
  afterCheat() { this.creditHoles(); this.highlight(); this.board(); }
  stakes(w) {
    const g = this.g;
    if (w === 0) { g.pouch.buy(STAKE); return [`${this.foe.name}输给你${STAKE}颗弹珠。`]; }
    const lost = g.pouch.sample(STAKE);
    g.pouch.remove(lost);
    return [lost.length ? `你输给${this.foe.name}${lost.length}颗弹珠。` : `弹珠袋是空的，${this.foe.name}只好算了。`];
  }
  // ------------------------------------------------------------ the classmate's plan
  async plan(p, foe) {
    const g = this.g, o = this.other, b = p.ball, S = [b.x, b.y];
    let goal = p.tiger ? null : this.holes[p.next];
    if (goal && Math.hypot(goal.x - S[0], goal.y - S[1]) < 0.3) goal = null;   // already in it: no aim to take
    const cands = [];
    if (goal) {
      const base = unit(goal.x - S[0], goal.y - S[1]);
      const offs = foe.depth >= 2 ? [0, -0.035, 0.035] : [0];
      for (const off of offs) for (let pw = 0.06; pw <= 0.8; pw += 0.015) cands.push({ dir: rot(base, off), power: pw, kind: 'hole', off });
    }
    const dist = Math.hypot(o.ball.x - S[0], o.ball.y - S[1]);
    if (p.tiger || (dist < 14 && !this.turnHit)) {
      const base = unit(o.ball.x - S[0], o.ball.y - S[1]);
      for (const off of [0, -0.02, 0.02]) for (let pw = 0.2; pw <= 0.95; pw += 0.05) cands.push({ dir: rot(base, off), power: pw, kind: 'hit', off });
    }
    if (!cands.length) {                              // nothing to aim at: roll gently toward the middle
      const base = unit(C[0] - S[0] + 0.01, C[1] - S[1]);
      for (let pw = 0.2; pw <= 0.5; pw += 0.1) cands.push({ dir: base, power: pw, kind: 'move', off: 0 });
    }
    await search(g.phys, cands, (w, c) => {
      const wb = w.balls[b.id], wo = w.balls[o.ball.id];
      const v = g.speedOf(c.power); wb.push(c.dir[0] * v, c.dir[1] * v);
      let hit = false;
      settle(w, { maxT: 10, onEvent: (e) => { if (e.type === 'ball' && ((e.a === wb && e.b === wo) || (e.a === wo && e.b === wb))) hit = true; } });
      if (hit && p.tiger) return 1000;
      let s = Math.random() * 0.5;
      if (hit && !this.turnHit) s += 25 + Math.min(20, Math.hypot(wo.x - o.ball.x, wo.y - o.ball.y)) * 1.5;
      if (goal) s += wb.hole === goal ? 100 : -Math.hypot(wb.x - goal.x, wb.y - goal.y) * 4;
      else s -= Math.hypot(wb.x - wo.x, wb.y - wo.y) * 0.5;
      if (o.tiger) s -= Math.max(0, 22 - Math.hypot(wb.x - wo.x, wb.y - wo.y)) * 1.2;
      if (wb.x < BOX.x0 || wb.x > BOX.x1 || wb.y < BOX.y0 || wb.y > BOX.y1) s -= 30;
      return s;
    }, { hz: 240, stop: () => this.dead });
    if (this.dead || !cands.length) return null;
    // the middle of the widest run of good powers is the safest shot
    let best = null;
    for (const kind of ['hit', 'hole']) for (const off of [0, -0.035, 0.035, -0.02, 0.02]) {
      const row = cands.filter((c) => c.kind === kind && c.off === off).sort((a, c) => a.power - c.power);
      const good = (c) => (kind === 'hit' ? c.score >= (p.tiger ? 1000 : 25) : c.score >= 90);
      let i = 0;
      while (i < row.length) {
        if (!good(row[i])) { i++; continue; }
        let j = i; while (j + 1 < row.length && good(row[j + 1])) j++;
        const mid = row[(i + j) >> 1], width = j - i + 1;
        const value = (kind === 'hit' && p.tiger ? 2000 : mid.score) + width * 3;
        if (!best || value > best.value) best = { ...mid, value };
        i = j + 1;
      }
    }
    if (!best) best = cands.reduce((a, c) => (c.score > a.score ? c : a), cands[0]);
    return best;
  }
}
