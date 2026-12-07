// Small effects that make a hit feel like a hit: a glint of sunlight where two marbles meet, words in chalk that
// rise from the floor, and a shake of the camera.
import * as THREE from 'three';

function glintTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const core = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  core.addColorStop(0, 'rgba(255,255,255,1)'); core.addColorStop(0.12, 'rgba(255,255,255,0.7)');
  core.addColorStop(0.35, 'rgba(255,255,255,0.12)'); core.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = core; g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'lighter';
  for (const [a, w] of [[0, 1], [Math.PI / 2, 1], [Math.PI / 4, 0.45], [-Math.PI / 4, 0.45]]) {
    g.save(); g.translate(64, 64); g.rotate(a);
    const ray = g.createLinearGradient(-64, 0, 64, 0);
    ray.addColorStop(0, 'rgba(255,255,255,0)'); ray.addColorStop(0.5, `rgba(255,255,255,${0.9 * w})`); ray.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = ray; g.fillRect(-64, -1.6 * w, 128, 3.2 * w);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function puffTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(0.5, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class FX {
  constructor({ scene, camera, toScene }) {
    this.scene = scene; this.camera = camera; this.toScene = toScene;
    this.tex = glintTexture(); this.puffTex = puffTexture();
    this.glints = []; this.puffs = [];
    this.layer = document.getElementById('pops');
    this.pops = [];
    this.amp = 0; this.off = new THREE.Vector3(); this.tmp = new THREE.Vector3();
  }
  // a flash of sunlight at a point (floor axes, height z), size in units
  glint(x, y, z, size = 1, color = 0xfff0d0) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, color, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true }));
    s.position.copy(this.toScene(x, y, z));
    s.renderOrder = 20;
    s.material.rotation = Math.random() * 0.8;
    this.scene.add(s);
    this.glints.push({ s, t: 0, T: 0.22, size });
  }
  // a breath of air leaving a point of the floor, outward
  puff(x, y) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.puffTex, color: 0xfffaf0, depthWrite: false, transparent: true, opacity: 0 }));
    const a = Math.random() * 6.283, v = 1.5 + Math.random() * 2.5;
    s.position.copy(this.toScene(x, y, 0.5 + Math.random() * 0.4));
    s.renderOrder = 19;
    this.scene.add(s);
    this.puffs.push({ s, t: 0, T: 0.55, vx: v * Math.cos(a), vy: v * Math.sin(a), x, y });
  }
  // words that rise from a point on the floor
  pop(text, x, y, { z = 1.2, size = 30, color = '#f6f1e2', T = 1.3, rise = 46, cls = '' } = {}) {
    const el = document.createElement('div');
    el.className = 'pop ' + cls; el.textContent = text;
    el.style.fontSize = `${size}px`; el.style.color = color;
    this.layer.appendChild(el);
    this.pops.push({ el, x, y, z, t: 0, T, rise });
  }
  shake(a) { this.amp = Math.min(0.5, Math.max(this.amp, a)); }
  // remove the shake before the controls move the camera, put the new one on after
  unshake() { this.camera.position.sub(this.off); this.off.set(0, 0, 0); }
  update(dt) {
    for (const g of this.glints) {
      g.t += dt;
      const u = g.t / g.T, k = u < 0.18 ? u / 0.18 : Math.max(0, 1 - (u - 0.18) / 0.82);
      g.s.scale.setScalar(g.size * (0.6 + 0.8 * Math.sqrt(u)));
      g.s.material.opacity = k;
      if (g.t >= g.T) { this.scene.remove(g.s); g.s.material.dispose(); }
    }
    this.glints = this.glints.filter((g) => g.t < g.T);
    for (const p of this.puffs) {
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const u = p.t / p.T;
      p.s.position.copy(this.toScene(p.x, p.y, p.s.position.y + 0.4 * dt));
      p.s.scale.setScalar(0.5 + 1.6 * u);
      p.s.material.opacity = 0.22 * Math.sin(Math.PI * Math.min(1, u));
      if (p.t >= p.T) { this.scene.remove(p.s); p.s.material.dispose(); }
    }
    this.puffs = this.puffs.filter((p) => p.t < p.T);
    const W = window.innerWidth, H = window.innerHeight;
    for (const p of this.pops) {
      p.t += dt;
      const u = p.t / p.T;
      this.tmp.copy(this.toScene(p.x, p.y, p.z)).project(this.camera);
      const sx = (this.tmp.x * 0.5 + 0.5) * W, sy = (-this.tmp.y * 0.5 + 0.5) * H - p.rise * (1 - Math.pow(1 - Math.min(1, u * 1.4), 3));
      const a = u < 0.12 ? u / 0.12 : u > 0.7 ? Math.max(0, 1 - (u - 0.7) / 0.3) : 1;
      p.el.style.transform = `translate(-50%, -50%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) scale(${(0.85 + 0.15 * Math.min(1, u * 5)).toFixed(3)})`;
      p.el.style.opacity = a.toFixed(3);
      if (p.t >= p.T) p.el.remove();
    }
    this.pops = this.pops.filter((p) => p.t < p.T);
    if (this.amp > 0.001) {
      this.off.set((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2).multiplyScalar(this.amp);
      this.camera.position.add(this.off);
      this.amp *= Math.exp(-dt * 14);
    } else this.amp = 0;
  }
  clear() {
    for (const p of this.pops) p.el.remove();
    this.pops = [];
  }
}
