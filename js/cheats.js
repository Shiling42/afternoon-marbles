// 小动作: the cheats of a match.  跺脚 (stamp: every marble on the floor hops), 吹气 (blow on the marbles near the
// pointer, away from it), 挪一挪 (move your marble a little before the shot) and 天眼 (see where every marble of the
// shot will go).  Someone is always watching: the classmate, or the teacher when two people play.  The watcher looks
// away now and then and gives a warning before turning back.  Seen in the act, you lose your next shot; a stamp may
// be heard even when nobody looks.  The classmates cheat too, and 抓赖皮 calls them out (a wrong call costs a shot).
import { LINES, pick } from './pouch.js';

const AWAY = ['在看窗外', '在打哈欠', '在找橡皮', '在系鞋带', '在跟后桌说话', '在看黑板', '在削铅笔', '在发呆'];
const TEACHER = { watch: [2.5, 5], away: [3, 6], ear: 0.4 };
const TEACHER_AWAY = ['在讲台上改作业', '走出去了', '在擦黑板', '在看窗外'];
const NUDGE = 2.4, BREATH = 1.2, PUSH = 9, REACH = 3.0;
const rnd = ([a, b]) => a + Math.random() * (b - a);
const TIPS = {
  watch: '趁他不看的时候做小动作。被看见了，你停一次。他要回头前会有提示。',
  stomp: '每轮一次：跺一脚，地上的弹珠都跳一下。声音大，他不看也可能听见。',
  blow: '每轮一口气：按住 B，把鼠标放在弹珠后面，往外吹（也可以先点这里，再在地上按住）。',
  nudge: '每轮一次，弹之前：按住 Alt 拖你的弹珠，往前挪一点（也可以先点这里再拖）。',
  eye: '每局两次：这一下所有弹珠怎么走，都看得见。',
  accuse: '同学偷偷挪了弹珠就点：抓到了他这一下作废；冤枉人，你停一次。',
};
// where a marble lies, in a hole or not, so that it can be put back exactly
export const spot = (b) => ({ x: b.x, y: b.y, hole: b.hole, pinned: b.pinned, sink: b.sink });
export const seat = (b, s) => { b.place(s.x, s.y); b.hole = s.hole; b.pinned = s.pinned; b.sink = s.sink; b.ghost = false; };

export class Cheats {
  constructor(g, mode) {
    this.g = g; this.m = mode;
    this.duo = !!mode.duo;
    this.who = this.duo ? '老师' : mode.foe.name;
    this.P = this.duo ? TEACHER : mode.foe.watch;
    this.state = 'watch'; this.t = 1.2 + Math.random(); this.what = ''; this.focus = false;
    this.left = mode.players.map(() => ({ stomp: 1, breath: BREATH, nudge: 1, eye: 2 }));
    this.eyeOn = false; this.armed = null; this.blowing = null; this.nudging = null;
    this.aiTrick = null; this.accused = false; this.puffT = 0; this.timers = [];
    this.build();
    this.render();
  }
  dispose() {
    for (const t of this.timers) clearTimeout(t);
    this.stopActs();
    this.el.style.display = 'none'; this.el.innerHTML = '';
  }
  // who is cheating: you against a classmate, the player whose turn it is when two people play
  get actor() { return this.duo ? this.m.cur : 0; }
  get looking() { return this.state === 'watch'; }
  onTurn(pi) {
    this.stopActs();
    if (pi === this.actor || this.duo) { const L = this.left[pi]; L.stomp = 1; L.breath = BREATH; L.nudge = 1; }
    this.eyeOn = false; this.armed = null; this.accused = false;
    this.render();
  }
  onShot() {
    const pi = this.m.cur;
    if (this.eyeOn && this.m.players[pi].human && this.left[pi].eye > 0) this.left[pi].eye--;
    this.eyeOn = false; this.armed = null; this.render();
  }
  live() { return !this.m.over && !this.m.dead && this.m.phase !== 'wait'; }
  // end whatever trick is in progress: the breath stops, a marble being moved goes back where it was
  stopActs() {
    this.blowEnd();
    if (this.nudging) {
      const { b, from } = this.nudging;
      this.nudging = null; seat(b, from);
      this.g.cancelAim();
    }
  }
  // ------------------------------------------------------------ the watcher
  update(dt) {
    const focus = !this.duo && !this.m.p.human && this.m.phase !== 'over';     // the classmate's own turn
    const was = this.state;
    if (focus) { this.state = 'watch'; this.t = Math.max(this.t, 0.8); }
    else {
      this.t -= dt;
      if (this.t <= 0) {
        if (this.state === 'watch') { this.state = 'away'; this.t = rnd(this.P.away); this.what = pick(this.duo ? TEACHER_AWAY : AWAY); }
        else if (this.state === 'away') { this.state = 'turning'; this.t = 0.75; }
        else { this.state = 'watch'; this.t = rnd(this.P.watch); }
      }
    }
    if (was !== this.state || focus !== this.focus) { this.focus = focus; this.render(); }
    // blowing: the breath runs out, and the watcher may turn round
    if (this.blowing) {
      const { pi, at } = this.blowing, L = this.left[pi];
      L.breath -= dt;
      if (this.looking) { this.caught('blow', at, pi); return; }
      if (L.breath <= 0) { L.breath = 0; this.blowEnd(); this.g.fx.pop('没气了', at[0], at[1], { size: 20, color: '#e9e2cf' }); return; }
      this.puffT -= dt;
      if (this.puffT <= 0) { this.puffT = 0.06; this.g.fx.puff(at[0], at[1]); }
      this.breathBar();
    }
    if (this.nudging && this.looking) { const { from, pi } = this.nudging; this.caught('nudge', [from.x, from.y], pi); }
  }
  // ------------------------------------------------------------ 跺脚
  stomp() {
    const pi = this.actor, L = this.left[pi];
    if (!this.live() || L.stomp <= 0) return this.deny();
    L.stomp--;
    const g = this.g;
    for (const b of g.phys.balls) {
      if (!b.active || b.pinned || b.z > 0 || b.ghost) continue;
      b.vz = 2.5 + Math.random() * 2.5; b.vx += (Math.random() - 0.5) * 2.4; b.vy += (Math.random() - 0.5) * 2.4; b.wake();
    }
    g.fx.shake(0.32); g.sound.thud(30); g.sound.thud(20);
    if (touchBuzz()) navigator.vibrate(40);
    this.m.cheater = pi;
    const c = this.m.area ? this.m.area().c : [0, 0];
    if (this.looking) this.caught('stomp', c, pi);
    else if (Math.random() < this.P.ear) this.timers.push(setTimeout(() => { if (this.live()) this.caught('heard', c, pi); }, 450));
    this.render();
  }
  // ------------------------------------------------------------ 吹气
  get canBlow() { return this.live() && this.left[this.actor].breath > 0.05; }
  blowStart(p) {
    const pi = this.actor;
    if (!this.canBlow || !p) { this.deny(); return false; }
    this.blowing = { p, pi, at: p.slice() };
    this.m.cheater = pi;
    this.armed = null;
    this.g.sound.breath(true);
    this.g.phys.field = (b, out) => {
      if (!this.blowing || b.z > 0 || b.pinned || b.ghost) return;
      const [px, py] = this.blowing.p, dx = b.x - px, dy = b.y - py, d = Math.hypot(dx, dy);
      if (d > REACH || d < 1e-3) return;
      const k = PUSH * (1 - d / REACH);
      out[0] += k * dx / d; out[1] += k * dy / d;
    };
    if (this.looking) { this.caught('blow', p, pi); return false; }
    this.render();
    return true;
  }
  blowMove(p) { if (this.blowing && p) { this.blowing.p = p; this.blowing.at = p.slice(); } }
  blowEnd() {
    if (!this.blowing) return;
    this.blowing = null; this.g.phys.field = null; this.g.sound.breath(false);
    if (!this.m.over && !this.m.dead && this.m.phase === 'aim') this.m.board();
    this.render();
  }
  breathBar() {
    const el = this.el.querySelector('.breath i'), pi = this.blowing ? this.blowing.pi : this.actor;
    if (el) el.style.width = `${100 * this.left[pi].breath / BREATH}%`;
  }
  // ------------------------------------------------------------ 挪一挪
  canNudge(b) {
    const m = this.m, pi = this.actor;
    return this.live() && m.phase === 'aim' && m.cur === pi && m.p.human && b === m.p.ball && this.left[pi].nudge > 0;
  }
  nudgeBegin(b) {
    const pi = this.actor;
    this.nudging = { b, pi, from: spot(b) };
    this.armed = null;
    if (this.looking) { this.caught('nudge', [b.x, b.y], pi); return false; }
    b.ghost = true;
    this.render();
    return true;
  }
  nudgeMove(p) {
    if (!this.nudging || !p) return;
    const o = this.nudging.from, b = this.nudging.b;
    let dx = p[0] - o.x, dy = p[1] - o.y; const d = Math.hypot(dx, dy);
    if (d > NUDGE) { dx *= NUDGE / d; dy *= NUDGE / d; }
    b.place(o.x + dx, o.y + dy); b.ghost = true;
  }
  nudgeEnd() {
    if (!this.nudging) return;
    const { b, pi, from: o } = this.nudging, g = this.g;
    this.nudging = null;
    // slide back toward the start until the marble sits clear of the others and of the holes
    const free = (x, y) => g.phys.balls.every((q) => q === b || !q.active || Math.hypot(q.x - x, q.y - y) > q.r + b.r + 0.03)
      && g.phys.holes.every((H) => Math.hypot(H.x - x, H.y - y) > H.R + 0.2) && (!this.m.nudgeOK || this.m.nudgeOK(x, y, b));
    const bx = b.x, by = b.y;
    let x = bx, y = by, ok = free(x, y);
    for (let k = 1; k <= 20 && !ok; k++) { x = bx + (o.x - bx) * k / 20; y = by + (o.y - by) * k / 20; ok = free(x, y); }
    if (ok && Math.hypot(x - o.x, y - o.y) > 0.2) {
      b.place(x, y); b.ghost = false;
      this.left[pi].nudge--; g.sound.tap(0.3);
    } else seat(b, o);                                   // nowhere better: it stays where it was (in its hole, too)
    this.m.board();
    this.render();
  }
  // ------------------------------------------------------------ 天眼
  toggleEye() {
    const m = this.m, pi = m.cur;
    if (!this.live() || !m.p.human || (this.duo ? false : pi !== 0)) return this.deny();
    if (!this.eyeOn && this.left[pi].eye <= 0) return this.deny();
    this.eyeOn = !this.eyeOn;
    this.g.sound.tap(0.4);
    this.render();
  }
  get eye() { return this.eyeOn && this.m.p.human; }
  // ------------------------------------------------------------ caught
  caught(kind, at, pi = this.actor) {
    const g = this.g, m = this.m;
    if (m.over || m.dead) return;
    this.stopActs();
    const [x, y] = at || (m.area ? m.area().c : [0, 0]);
    g.sound.whistle();
    g.fx.pop(kind === 'false' ? '冤枉！' : '赖皮！', x, y, { size: 42, color: '#ff9f80', T: 1.7, rise: 64 });
    const pool = this.duo ? LINES.teacher : LINES.caught[kind] || LINES.caught.stomp;
    g.say(this.who, pick(pool));
    g.toast(kind === 'false' ? '冤枉好人：你停一次' : `被${this.who}${kind === 'heard' ? '听见' : '看见'}了：${m.who(m.players[pi])}停一次`, 2200);
    this.armed = null; this.eyeOn = false;
    m.penalize(pi);
    this.render();
  }
  deny() { this.g.sound.tap(0.15); }
  // ------------------------------------------------------------ the classmate's own tricks: 抓赖皮
  // the classmate moved its marble; restore() puts it back.  Open until the shot.
  trick(restore) { this.aiTrick = { restore }; }
  endTrick() { this.aiTrick = null; }
  accuse() {
    const m = this.m;
    if (this.duo || this.accused || !this.live() || m.p.human || m.phase !== 'aim') return this.deny();
    this.accused = true;
    const b = m.p.ball;
    if (this.aiTrick) {
      const t = this.aiTrick; this.aiTrick = null;
      t.restore();
      this.g.sound.whistle();
      this.g.fx.pop('抓到了！', b.x, b.y, { size: 40, color: '#ffd9b0', T: 1.7, rise: 64 });
      this.g.say(m.p.name, pick(LINES.aiCaught));
      this.g.toast(`${m.p.name}偷偷挪了弹珠：这一下作废`, 2200);
      m.penalize(m.cur);
    } else this.caught('false', [b.x, b.y], 0);
    this.render();
  }
  // ------------------------------------------------------------ the bar at the bottom: built once, then updated
  build() {
    const el = this.el = document.getElementById('hud');
    el.style.display = ''; el.innerHTML = '';
    this.watchEl = document.createElement('span'); this.watchEl.className = 'watch'; this.watchEl.title = TIPS.watch;
    this.watchEl.innerHTML = '<i></i><span></span>';
    el.appendChild(this.watchEl);
    this.btns = {};
    const add = (k, label, key, parent = el) => {
      const b = document.createElement('button'); b.dataset.k = k; b.title = TIPS[k];
      b.innerHTML = `${label}<small>${key}</small>`;
      b.onpointerdown = (e) => e.stopPropagation();
      b.onclick = (e) => { e.stopPropagation(); this.g.sound.start(); this.press(k); };
      parent.appendChild(b); this.btns[k] = b; return b;
    };
    add('stomp', '跺脚', '空格');
    const bw = document.createElement('span'); bw.className = 'breath-w'; el.appendChild(bw);
    add('blow', '吹气', 'B', bw);
    this.breathEl = document.createElement('span'); this.breathEl.className = 'breath'; this.breathEl.innerHTML = '<i></i>';
    bw.appendChild(this.breathEl);
    add('nudge', '挪一挪', 'Alt');
    add('eye', '天眼', 'T');
    if (!this.duo) add('accuse', '抓赖皮', 'C');
  }
  press(k) {
    const L = this.left[this.actor];
    if (k === 'stomp') this.stomp();
    else if (k === 'eye') this.toggleEye();
    else if (k === 'accuse') this.accuse();
    else if (this.armed === k) { this.armed = null; this.g.sound.tap(0.3); this.render(); }
    else if ((k === 'blow' && !this.canBlow) || (k === 'nudge' && (L.nudge <= 0 || !this.m.p.human || this.m.phase !== 'aim' || this.m.cur !== this.actor))) this.deny();
    else {
      this.armed = k; this.g.sound.tap(0.3); this.render();
      this.g.hint(k === 'blow' ? '在弹珠后面按住，往外吹。' : '拖你的弹珠，往前挪一点。');
    }
  }
  render() {
    if (!this.btns) return;
    const m = this.m, pi = this.actor, L = this.left[pi], E = this.left[this.duo ? m.cur : 0];
    const st = this.focus ? ['watch', `${this.who}在瞄自己的弹珠`] : this.state === 'watch' ? ['watch', `${this.who}盯着呢`]
      : this.state === 'turning' ? ['turning', `${this.who}要回头了！`] : ['away', `${this.who}${this.what}`];
    this.watchEl.className = `watch ${st[0]}`;
    this.watchEl.lastChild.textContent = st[1];
    const mine = this.duo || m.cur === 0;
    const set = (k, on, n) => {
      const b = this.btns[k]; if (!b) return;
      b.classList.toggle('dim', !on);
      b.classList.toggle('on', this.armed === k || (k === 'eye' && this.eyeOn));
      if (n != null) b.lastChild.textContent = `T ·${n}`;
    };
    set('stomp', L.stomp > 0);
    set('blow', L.breath > 0.05);
    set('nudge', L.nudge > 0 && mine && m.p.human && m.phase === 'aim');
    set('eye', E.eye > 0 && m.p.human, E.eye);
    set('accuse', !m.p.human && !this.accused && m.phase === 'aim');
    this.breathEl.style.display = this.blowing ? '' : 'none';
    this.breathBar();
  }
}
const touchBuzz = () => matchMedia('(pointer: coarse)').matches && navigator.vibrate;
