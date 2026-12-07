// Sounds made on the spot with Web Audio.  Every sound belongs to something you can see: glass on glass, the
// fingernail that flicks, a knock on the skirting board, a drop into a hole, the school bell, and the cicadas
// outside.  Rolling makes no sound of its own: made-up rolling noise sounded like static.
export class Sound {
  constructor() { this.ctx = null; this.on = true; this.lastClick = 0; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(ctx.destination);
    // a shared noise buffer
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    this.ambience();
  }
  ambience() {
    const ctx = this.ctx;
    // cicadas: two bands of noise, pulsing, swelling slowly
    this.amb = ctx.createGain(); this.amb.gain.value = 0.0; this.amb.connect(this.master);
    for (const [f, rate, pan] of [[5400, 47, -0.4], [6300, 39, 0.5]]) {
      const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 6;
      const am = ctx.createGain(); am.gain.value = 0.0;
      const lfo = ctx.createOscillator(); lfo.frequency.value = rate;
      const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.5;
      lfo.connect(lfoGain); lfoGain.connect(am.gain);
      const swell = ctx.createOscillator(); swell.frequency.value = 0.05 + 0.03 * Math.random();
      const swellGain = ctx.createGain(); swellGain.gain.value = 0.35;
      const sw = ctx.createGain(); sw.gain.value = 0.55;
      swell.connect(swellGain); swellGain.connect(sw.gain);
      const p = ctx.createStereoPanner(); p.pan.value = pan;
      src.connect(bp); bp.connect(am); am.connect(sw); sw.connect(p); p.connect(this.amb);
      src.start(); lfo.start(); swell.start();
    }
    this.amb.gain.setTargetAtTime(this.on ? 0.05 : 0, ctx.currentTime, 2.0);
  }
  setOn(on) {
    this.on = on;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.05);
  }
  // a short burst of filtered noise (the building block of knocks and ticks)
  burst(t, { f = 2000, q = 1, type = 'bandpass', gain = 0.3, dec = 0.03, rate = 1, out = this.master } = {}) {
    const ctx = this.ctx;
    const n = ctx.createBufferSource(); n.buffer = this.noise; n.playbackRate.value = rate;
    const bp = ctx.createBiquadFilter(); bp.type = type; bp.frequency.value = f; bp.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dec);
    n.connect(bp); bp.connect(g); g.connect(out); n.start(t, Math.random()); n.stop(t + dec + 0.02);
  }
  tone(t, f, { gain = 0.2, dec = 0.1, type = 'sine', att = 0.002, f1 = null, out = this.master } = {}) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dec);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + att);
    g.gain.exponentialRampToValueAtTime(0.0005, t + att + dec);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + att + dec + 0.03);
  }
  // a glass click: a short tick and a few bright partials; bigger marbles sound lower
  click(strength, size = 1, pan = 0) {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx, t = ctx.currentTime;
    if (t - this.lastClick < 0.012 && strength < 4) return;
    this.lastClick = t;
    const a = Math.min(1, Math.pow(strength / 20, 0.8));
    if (a < 0.01) return;
    const out = ctx.createGain(); out.gain.value = 0.55 * a;
    const p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.9, Math.min(0.9, pan));
    out.connect(p); p.connect(this.master);
    this.burst(t, { f: 3800 / Math.sqrt(size), q: 1.2, gain: 0.8, dec: 0.012, rate: 1 + Math.random(), out });
    const base = (2300 + 400 * Math.random()) / Math.pow(size, 0.6);
    for (const [k, amp, dec] of [[1, 0.35, 0.07], [2.76, 0.2, 0.045], [5.4, 0.12, 0.03]])
      this.tone(t, base * k * (1 + 0.01 * Math.random()), { gain: amp, dec, out });
  }
  // a marble against the skirting board: a dry wooden knock and a little glass
  wall(strength, pan = 0) {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx, t = ctx.currentTime, a = Math.min(1, strength / 25);
    if (a < 0.03) return;
    const out = ctx.createGain(); out.gain.value = a;
    const p = ctx.createStereoPanner(); p.pan.value = pan; out.connect(p); p.connect(this.master);
    this.burst(t, { f: 760, q: 5, gain: 0.5, dec: 0.05, out });
    this.tone(t, 520, { gain: 0.18, dec: 0.045, out });
    this.click(strength * 0.4, 1, pan);
  }
  // the floor shaken: a heavy, low knock (a foot stamping, a marble landing from a height)
  thud(strength, pan = 0) {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx, t = ctx.currentTime, a = Math.min(1, strength / 30);
    if (a < 0.02) return;
    const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(this.master);
    this.tone(t, 120, { gain: 0.4 * a, dec: 0.16, f1: 60, out: p });
    this.burst(t, { f: 380, q: 1.5, gain: 0.25 * a, dec: 0.06, out: p });
  }
  // a soft chalk tap for the interface
  tap(v = 0.3) {
    if (!this.ctx || !this.on) return;
    this.burst(this.ctx.currentTime, { f: 1800, q: 0.8, gain: 0.25 * v, dec: 0.05 });
  }
  chime(up = true) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    const notes = up ? [523.3, 659.3, 784.0, 1046.5] : [392.0, 329.6];
    notes.forEach((f, k) => this.tone(t + 0.12 * k, f, { type: 'triangle', gain: 0.12, att: 0.02, dec: 0.9 }));
  }
  // one note of a rising scale: the k-th marble won in one shot
  note(k = 0) {
    if (!this.ctx || !this.on) return;
    const f = [659.3, 784.0, 1046.5, 1318.5, 1568.0][Math.min(4, k)];
    const t = this.ctx.currentTime;
    this.tone(t, f, { type: 'triangle', gain: 0.13, att: 0.01, dec: 0.7 });
    this.tone(t, 2 * f, { gain: 0.04, att: 0.01, dec: 0.3 });
  }
  // the thumb flicking a marble: the nail ticks on the glass and the glass rings
  flick(power = 0.5) {
    if (!this.ctx || !this.on) return;
    this.tone(this.ctx.currentTime, 1250, { gain: 0.05 + 0.06 * power, dec: 0.02 });
    this.click(5 + 9 * power, 0.9, 0);
  }
  // a marble dropping into a hole in the floor: a hollow knock and a short rattle against its sides
  drop(strength = 0.6) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    this.tone(t, 330, { gain: 0.3 * strength + 0.1, dec: 0.16, f1: 210 });
    this.burst(t, { f: 900, q: 3, gain: 0.2, dec: 0.05 });
    for (let k = 0; k < 3; k++) setTimeout(() => this.click(9 - 2.5 * k, 0.8, 0), 70 + 60 * k + 20 * Math.random());
  }
  // marbles poured into a pile: a few bright clinks
  collect(n = 1) {
    if (!this.ctx || !this.on) return;
    const m = Math.min(5, 2 + n);
    for (let k = 0; k < m; k++) setTimeout(() => this.click(7 + 5 * Math.random(), 0.7, (Math.random() - 0.5) * 0.4), 45 * k + 25 * Math.random());
  }
  // a turn begins: two taps on a wooden block, high for a person, low for a classmate
  turn(high = true) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime, f = high ? 1180 : 820;
    for (const [k, ff] of [[0, f], [1, f * 1.26]]) {
      this.tone(t + 0.11 * k, ff, { gain: 0.1, dec: 0.06 });
      this.burst(t + 0.11 * k, { f: ff, q: 6, gain: 0.08, dec: 0.03 });
    }
  }
  // caught cheating: a short blast on the teacher's whistle
  whistle() {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 2650;
    const vib = ctx.createOscillator(); vib.frequency.value = 34;
    const vg = ctx.createGain(); vg.gain.value = 140; vib.connect(vg); vg.connect(o.frequency);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.03);
    g.gain.setValueAtTime(0.09, t + 0.32); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    o.connect(g); g.connect(this.master); o.start(t); vib.start(t); o.stop(t + 0.45); vib.stop(t + 0.45);
    this.burst(t, { f: 2600, q: 2, gain: 0.05, dec: 0.4 });
  }
  // blowing on a marble: breath through the lips, as long as it lasts
  breath(on) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    if (on && !this.breathSrc && this.on) {
      const n = ctx.createBufferSource(); n.buffer = this.noise; n.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 0.7;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.12);
      n.connect(bp); bp.connect(g); g.connect(this.master); n.start(t);
      this.breathSrc = { n, g };
    } else if (!on && this.breathSrc) {
      const { n, g } = this.breathSrc; this.breathSrc = null;
      g.gain.setTargetAtTime(0.0001, t, 0.05); n.stop(t + 0.3);
    }
  }
  // the school bell: a hammer beating a small bell twenty times a second
  bell(seconds = 1.8) {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const out = ctx.createGain(); out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.09, t + 0.04); out.gain.setValueAtTime(0.09, t + seconds - 0.25);
    out.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200;
    const am = ctx.createGain(); am.gain.value = 0.5;
    const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 19;
    const lg = ctx.createGain(); lg.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain);
    for (const [f, a] of [[1180, 0.5], [2830, 0.3], [4410, 0.16], [1740, 0.2]]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.value = a; o.connect(g); g.connect(am); o.start(t); o.stop(t + seconds + 0.05);
    }
    am.connect(lp); lp.connect(out); out.connect(this.master); lfo.start(t); lfo.stop(t + seconds + 0.05);
  }
}
