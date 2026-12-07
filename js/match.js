// Two players take turns: you and a classmate, or two people at the same mouse.  The classmate plans by trying
// shots in a copy of the floor, picks the best, and flicks it with a hand that is more or less steady; now and
// then it moves its marble a little closer first.  Cheats (see cheats.js) can cost a shot.
import { gauss } from './physics.js';
import { SHOOTERS, KINDS, swatch } from './marbles.js';
import { FOES, LINES, pick } from './pouch.js';
import { Cheats, spot, seat } from './cheats.js';
import { firstHit } from './aimviz.js';

export const nextFrame = () => new Promise((r) => setTimeout(r, 0));

// try every candidate shot in a copy of the world and keep the best; yields to the screen now and then
export async function search(base, cands, run, { budget = 7, hz = 240, stop = null } = {}) {
  const root = base.clone();                            // the floor as it is now, whatever happens meanwhile
  root.field = null;
  let best = null, t0 = performance.now();
  for (const c of cands) {
    if (stop && stop()) return null;
    const w = root.clone(); w.hz = hz;
    c.score = run(w, c);
    if (!best || c.score > best.score) best = c;
    if (performance.now() - t0 > budget) { await nextFrame(); t0 = performance.now(); }
  }
  return best;
}

export const rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
export const unit = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

export class MatchMode {
  constructor(g, opts = {}) {
    this.g = g;
    this.match = true;
    this.duo = !!opts.duo;
    this.foe = this.duo ? null : FOES.find((f) => f.id === opts.foe) || FOES[0];
    this.dead = false; this.over = false; this.phase = 'wait';
    if (this.duo) {
      const D = g.pouch.duo;
      this.players = [0, 1].map((k) => ({ name: D.names[k], human: true, kind: D.kinds[k], score: 0, color: k ? 'blue' : 'red' }));
    } else {
      const auto = g.Q.get('auto');                     // test hook: let a classmate play your side too
      const you = { name: '你', human: !auto, kind: g.pouch.shooter, score: 0, foe: auto ? FOES.find((f) => f.id === auto) || FOES[3] : null, color: 'white' };
      const them = { name: this.foe.name, human: false, kind: this.foe.shooter, score: 0, foe: this.foe, color: 'red' };
      this.players = [you, them];
    }
    for (const p of this.players) { const S = SHOOTERS[p.kind] || SHOOTERS.shooter; p.r = S.r; p.density = S.density; p.fine = false; }
    this.cur = 0;
    this.markColor = 'white';
  }
  get p() { return this.players[this.cur]; }
  get other() { return this.players[1 - this.cur]; }
  who(p) { return p.human && !this.duo ? '你' : p.name; }
  firstPlayer() {                                     // who starts: a coin toss; two people take turns starting
    const f = this.g.Q.get('first');
    if (f != null) return Number(f);
    return this.duo ? this.g.pouch.duo.games % 2 : Math.random() < 0.5 ? 0 : 1;
  }
  marked() { return this.phase === 'aim' && !this.over ? this.p.ball : null; }
  canShoot(b) { return !this.over && this.phase === 'aim' && this.p.human && b === this.p.ball; }
  stop() { this.dead = true; if (this.cheats) this.cheats.dispose(); }

  // ------------------------------------------------------------ turns
  turn() {
    if (this.over || this.dead) return;
    const g = this.g;
    if (!this.cheats) this.cheats = new Cheats(g, this);
    // a stamp or a breath may still have marbles rolling: wait until the floor is still
    if (g.phys.moving && (this.waitStill = (this.waitStill || 0) + 1) < 40) { this.phase = 'wait'; g.wait(0.15).then(() => this.turn()); return; }
    this.waitStill = 0;
    // a marble may have been won between shots (a stamp, a breath): the match may be over already
    const end = this.ended ? this.ended() : null;
    if (end != null) { this.finish(end); return; }
    const p = this.p;
    if (p.fine) {                                     // caught cheating earlier: this shot is lost
      p.fine = false;
      this.phase = 'wait';
      g.toast(`${this.who(p)}罚停一次`, 1500);
      this.onForfeit && this.onForfeit(p);
      this.cur = 1 - this.cur;
      this.board();
      g.wait(1.0).then(() => this.turn());
      return;
    }
    this.phase = 'aim';
    this.markColor = this.duo ? p.color : p.human ? 'white' : 'red';
    this.onTurn(p);
    this.cheats.onTurn(this.cur);
    this.board();
    if (this.lastTurn !== this.cur) {
      g.sound.turn(p.human);
      if (this.duo) g.toast(`轮到${p.name}`, 1100);
      // two people take turns walking round to their own side
      if (this.duo && this.homeYaw && g.home && this.lastTurn != null) g.cam.set({ t: g.home.t, yaw: this.homeYaw() }, 0.9);
    }
    this.lastTurn = this.cur;
    if (!p.human) this.aiTurn();
  }
  onShot() {
    this.phase = 'roll'; this.shot = { events: [] }; this.cheater = null;
    if (this.cheats) { this.cheats.onShot(); this.cheats.endTrick(); }
    this.board(); this.onShotStart && this.onShotStart();
  }
  onEvent(e) { if (this.phase === 'roll' && this.shot) { this.shot.events.push(e); this.shotEvent && this.shotEvent(e); } }
  onRest() {
    if (this.phase === 'aim' && !this.over && !this.dead) { this.afterCheat && this.afterCheat(); return; }
    if (this.phase !== 'roll' || this.over || this.dead) return;
    this.phase = 'resolve';
    const r = this.resolve();                           // {again, winner, good}
    const p = this.p;
    this.g.log(`${p.name}: ${JSON.stringify(r)} ${this.players.map((q) => q.name + '=' + this.scoreText(q)).join(' ')}`);
    if (r.winner != null) { this.finish(r.winner); return; }
    if (r.again && p.fine) { r.again = false; p.fine = false; this.g.toast(`${this.who(p)}罚停一次：不能接着打`, 1800); this.onForfeit && this.onForfeit(p); }
    // what the classmate says about it
    const them = this.duo ? null : this.players[1];
    if (them && Math.random() < 0.6) {
      const mine = p === them;
      const pool = mine ? (r.good ? LINES.aiGood : LINES.aiMiss) : (r.good ? LINES.youGood : LINES.youMiss);
      if (r.good || !r.again) this.g.say(them.name, pick(pool));
    }
    if (!r.again) this.cur = 1 - this.cur;
    const delay = this.p.human ? 0.25 : 0.6;
    this.g.wait(delay).then(() => this.turn());
  }
  // caught cheating: the shot about to be taken is lost, or else the next one
  penalize(pi) {
    if (this.over || this.dead) return;
    const p = this.players[pi];
    if (this.cur === pi && this.phase === 'aim') {
      this.token = {};                                  // a classmate stops whatever it was doing
      this.g.cancelAim();
      this.phase = 'wait';
      this.onForfeit && this.onForfeit(p);
      this.cur = 1 - this.cur;
      this.g.hint(`${this.who(p)}这一下不能弹了。`);
      this.board();
      this.g.wait(1.2).then(() => this.turn());
    } else p.fine = true;
    this.board();
  }
  async aiTurn() {
    const g = this.g, p = this.p, foe = p.foe, token = this.token = {};
    const fast = g.Q.get('fast') ? 0.15 : 1;
    const alive = () => !this.dead && !this.over && this.token === token;
    g.hint(`${p.name}在想……`);
    await g.wait(0.35 * fast);
    if (!alive()) return;
    let plan = await this.plan(p, foe);
    if (!alive()) return;
    if (!plan) {                                        // nothing worth trying: a gentle shot toward the middle
      const c = this.area ? this.area().c : [0, 0], b = p.ball;
      plan = { dir: unit(c[0] - b.x + 1e-3, c[1] - b.y), power: 0.3 };
    }
    if (plan.start && this.aiPlace) { await this.aiPlace(p, plan.start); if (!alive()) return; }
    // now and then the classmate moves its marble a little closer: watch closely
    const tricky = g.Q.get('trick') != null ? Number(g.Q.get('trick')) : foe.cheat || 0;
    if (!this.duo && p === this.players[1] && Math.random() < tricky) {
      const moved = await this.aiNudge(p, plan, alive, fast);
      if (!alive()) return;
      if (moved) plan = moved;
    }
    g.hint(`${p.name}在瞄……`);
    const ang = Math.atan2(plan.dir[1], plan.dir[0]) + gauss() * foe.aim * Math.PI / 180;
    const pw = Math.min(1, Math.max(0.03, plan.power * (1 + gauss() * foe.pow)));
    await g.aimAnim(p.ball, ang, pw);
    if (!alive()) return;
    g.shoot(p.ball, [Math.cos(ang), Math.sin(ang)], pw);
  }
  // slide the marble forward along the planned line, short of other marbles and of holes; the same line, a
  // little less power for the shorter way
  async aiNudge(p, plan, alive, fast = 1) {
    const g = this.g, b = p.ball, [dx, dy] = plan.dir;
    let d = 1.2 + Math.random() * 1.0;
    const hit = firstHit(g.phys.balls, b, dx, dy);
    if (hit) d = Math.min(d, hit.t - 0.8);
    for (const H of g.phys.holes) {
      const hx = H.x - b.x, hy = H.y - b.y, along = hx * dx + hy * dy, off = Math.abs(hx * dy - hy * dx);
      if (along > 0 && off < H.R + b.r + 0.4) d = Math.min(d, along - (H.R + b.r + 0.6));
    }
    if (d < 0.5) return null;
    const x0 = b.x, y0 = b.y, from = spot(b);
    this.cheats.trick(() => seat(b, from));                               // caught from the first moment it moves
    await g.tween(0.55 * fast, (t) => { if (!alive()) return; const e = t * t * (3 - 2 * t); b.place(x0 + dx * d * e, y0 + dy * d * e); b.ghost = true; });
    b.ghost = false;
    if (!alive()) return null;
    b.place(x0 + dx * d, y0 + dy * d);
    g.log(`${p.name} moved ${d.toFixed(2)}`);
    await g.wait(0.6 * fast);
    if (!alive()) return null;
    const vmax = this.vmax || 30, v = g.speedOf(plan.power), a = g.phys.muRoll * 58.9 * 1.25;
    const v2 = Math.sqrt(Math.max(2.5, v * v - 2 * a * d));
    const p2 = Math.pow(Math.max(0, (v2 - 1.5) / (vmax - 1.5)), 1 / 1.6);
    return { ...plan, power: Math.max(0.04, p2) };
  }

  // ------------------------------------------------------------ the board
  board() {
    const rows = this.players.map((p, k) => {
      const turn = k === this.cur && !this.over;
      return `<div class="pl${turn ? ' turn' : ''}"><span class="arrow">${turn ? '▶' : ''}</span><span class="sw" data-k="${p.kind}"></span>` +
        `<span class="nm">${p.name}${p.fine ? '<em>停一次</em>' : ''}</span><span class="sc">${this.scoreText(p)}</span></div>`;
    }).join('');
    const D = this.g.pouch.duo;
    const tally = this.duo ? `<div class="tally">${D.names[0]} 赢 ${D.wins[0]} 局 · ${D.names[1]} 赢 ${D.wins[1]} 局</div>` : '';
    this.g.score(rows + tally);
    for (const el of document.querySelectorAll('#score .sw')) el.appendChild(swatch(el.dataset.k, 14));
    if (!this.over && this.phase === 'aim') {
      const h = this.humanHint(this.p);
      this.g.hint(!this.p.human ? `${this.p.name}在想……` : this.duo ? `轮到${this.p.name}。${h.replace(/你的?/g, '')}` : h);
    }
  }

  // ------------------------------------------------------------ the end of a match
  finish(w) {
    const g = this.g;
    this.over = true; this.phase = 'over';
    this.token = {};
    g.cancelAim();
    if (this.cheats) this.cheats.stopActs();
    const winner = this.players[w];
    g.log(`WIN ${winner.name}`);
    g.sound.bell();
    g.slowMo(0.35, 0.6);
    g.toast(this.duo || !winner.human ? `${winner.name}赢了` : '你赢了！', 3600);
    if (this.duo) {
      const D = g.pouch.duo; D.wins[w]++; D.games++; g.pouch.save();
      g.hint(`下一局${D.names[D.games % 2]}先弹。`);
    } else {
      const them = this.players[1];
      g.say(them.name, pick(winner === them ? LINES.aiWin : LINES.youWin));
      const lines = this.stakes ? this.stakes(w) : [];
      if (w === 0) {
        const first = g.pouch.beat(this.foe.id);
        if (first && this.foe.gift && g.pouch.unlock(this.foe.gift)) {
          lines.push(`${this.foe.name}把「${KINDS[this.foe.gift].name}」送给你了，去弹珠袋换上。`);
          setTimeout(() => g.toast(`得到「${KINDS[this.foe.gift].name}」`, 3200), 3800);
        }
        g.renderFoes();
      }
      g.hint(lines.join('\n'));
      g.renderPouch();
    }
    this.board();
    if (this.cheats) this.cheats.render();
    g.actions([['再来一局', () => g.restart()], ...(this.extraActions ? this.extraActions() : [])]);
  }
}
