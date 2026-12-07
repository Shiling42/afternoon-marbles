// Your bag of marbles, kept in the browser between visits, and the classmates you can play against.
import { randomKind, LEGACY } from './marbles.js';

const KEY = 'afternoon-marbles-v2';

// watch: how long the classmate keeps an eye on you and how long it looks away (seconds), and the chance that it
// hears a stamp while looking away; cheat: the chance that it moves its own marble before a shot
export const FOES = [
  { id: 'deskmate', name: '同桌', aim: 3.4, pow: 0.2, depth: 1, cap: 8, shooter: 'bluehrt', gift: 'big',
    watch: { watch: [2, 4], away: [2.5, 5], ear: 0.25 }, cheat: 0.12, blurb: '刚学会弹，手还有点抖，老走神。' },
  { id: 'front', name: '前桌', aim: 2.2, pow: 0.12, depth: 2, cap: 20, shooter: 'bluehrt', gift: 'rainbow',
    watch: { watch: [2.5, 5], away: [2, 4], ear: 0.35 }, cheat: 0.2, blurb: '下课铃一响就往走廊跑，手脚不太老实。' },
  { id: 'monitor', name: '班长', aim: 1.4, pow: 0.08, depth: 3, cap: 50, shooter: 'big', gift: 'steel',
    watch: { watch: [3, 6], away: [1.2, 2.8], ear: 0.5 }, cheat: 0.05, blurb: '什么都要争第一，眼睛尖。' },
  { id: 'king', name: '弹珠王', aim: 0.8, pow: 0.05, depth: 3, cap: 120, shooter: 'steel', gift: 'glow',
    watch: { watch: [3, 5], away: [1, 2.2], ear: 0.5 }, cheat: 0.3, blurb: '隔壁班的，听说从没输过。' },
];

// what the classmates say
export const LINES = {
  aiGood: ['嘿嘿。', '看见没？', '这叫手感。', '承让承让。', '再来一个。', '稳。'],
  aiMiss: ['手滑了……', '不算不算！', '哎呀。', '地不平。', '刚才有风。', '让你一下。'],
  youGood: ['运气好而已。', '可以啊你。', '别得意。', '哇——', '这都行？'],
  youMiss: ['哈哈。', '该我了。', '就这？', '手抖了吧。'],
  aiWin: ['弹珠归我啦。', '明天再来。', '下课了，收工。'],
  youWin: ['……明天再比。', '算你厉害。', '不玩了不玩了。'],
  caught: {
    stomp: ['跺什么脚！', '地震啦？赖皮！', '我看见你跺脚了！'],
    heard: ['我听见了！', '咚的一声，当我聋啊？', '谁在跺脚？'],
    blow: ['你吹它干嘛！', '用嘴吹，赖皮！', '吹气不算！'],
    nudge: ['你挪了！', '放回去！', '偷偷往前挪，赖皮！'],
    false: ['冤枉！我没挪！', '我哪儿动了？', '你看错了吧。'],
  },
  aiCaught: ['嘿嘿……', '就挪了一点点！', '被你看见了……', '手滑，手滑。'],
  teacher: ['干什么呢！', '不许赖皮！', '我都看见了！', '好好玩！'],
};
export const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class Pouch {
  constructor() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { d = null; }
    if (!d || !d.counts) d = { counts: Object.fromEntries(['blue_cat', 'amber_cat', 'red_cat', 'green_cat', 'aqua', 'tea'].map((k) => [k, 2])), shooters: ['shooter'], shooter: 'shooter', beaten: {} };
    // a bag from the first version: its seven kinds become the nearest of the twenty-one
    let moved = false;
    for (const [old, kind] of Object.entries(LEGACY)) {
      if (d.counts[old] == null) continue;
      d.counts[kind] = (d.counts[kind] || 0) + d.counts[old]; delete d.counts[old]; moved = true;
    }
    // two people at one mouse: their names, their shooters, and the games each has won
    if (!d.duo) d.duo = { names: ['甲', '乙'], kinds: ['shooter', 'bluehrt'], wins: [0, 0], games: 0 };
    this.d = d;
    if (moved) this.save();
  }
  get duo() { return this.d.duo; }
  get kinds() { return Object.values(this.d.counts).filter((n) => n > 0).length; }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch (e) { /* private browsing */ } }
  get total() { return Object.values(this.d.counts).reduce((s, n) => s + n, 0); }
  get shooter() { return this.d.shooter; }
  set shooter(k) { if (this.d.shooters.includes(k)) { this.d.shooter = k; this.save(); } }
  has(k) { return this.d.shooters.includes(k); }
  unlock(k) { if (!this.has(k)) { this.d.shooters.push(k); this.save(); return true; } return false; }
  add(kind, n = 1) { this.d.counts[kind] = (this.d.counts[kind] || 0) + n; this.save(); }
  // take n marbles out of the bag at random (fewer if the bag holds fewer)
  take(n) {
    const out = [];
    for (let k = 0; k < n; k++) {
      const tot = this.total;
      if (tot <= 0) break;
      let u = Math.random() * tot;
      for (const [kind, c] of Object.entries(this.d.counts)) {
        if (u < c) { this.d.counts[kind]--; out.push(kind); break; }
        u -= c;
      }
    }
    this.save();
    return out;
  }
  // n marbles picked at random but left in the bag (a stake that is only paid when the match ends)
  sample(n) {
    const pool = [];
    for (const [k, c] of Object.entries(this.d.counts)) for (let i = 0; i < c; i++) pool.push(k);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    return pool.slice(0, n);
  }
  remove(kinds) { for (const k of kinds) if (this.d.counts[k] > 0) this.d.counts[k]--; this.save(); }
  // a new bag from the shop by the school gate
  buy(n = 10) { for (let k = 0; k < n; k++) this.add(randomKind()); }
  beat(id) { const first = !this.d.beaten[id]; this.d.beaten[id] = (this.d.beaten[id] || 0) + 1; this.save(); return first; }
  beaten(id) { return !!this.d.beaten[id]; }
}
