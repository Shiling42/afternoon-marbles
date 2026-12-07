// What a marble looks like.  The ordinary marbles are twenty-one kinds of about 2000, drawn as in the web viewer
// Marbles (repository marbles, main.js):
// cat's eyes, tinted clear glass, glass with bubbles, frosted glass, pearl-coated balls, a laser-plated ball, dark blue
// glass with gold flakes, and milky glass with coloured ribbons.  The shooters are the game's own.  Every marble has a
// shadow from the sun, the light its glass focuses into that shadow (none for the opaque ones), and a soft contact
// shadow.  Floor coordinates (x, y) map to the local axes (x, height, -y) of the world group.
import * as THREE from 'three';

const RAINBOW = [[0.92, 0.12, 0.08], [0.98, 0.72, 0.05], [0.10, 0.45, 0.90], [0.10, 0.65, 0.30]];
// att: colour (linear) of the glass after one diameter; core: sRGB colours of the leaves of a cat's eye; base: sRGB
// colour of an opaque ball; flake: colour of the gold flakes; ribbons: colours of the milky marble's three ribbons
export const KINDS = {
  blue_cat:    { name: '蓝猫眼',   type: 'cat',     att: [0.36, 0.49, 0.94], core: [[0.03, 0.15, 0.82]] },
  amber_cat:   { name: '琥珀猫眼', type: 'cat',     att: [0.99, 0.81, 0.50], core: [[0.98, 0.40, 0.02]] },
  red_cat:     { name: '红猫眼',   type: 'cat',     att: [0.90, 0.97, 0.93], core: [[0.86, 0.07, 0.05]] },
  green_cat:   { name: '绿猫眼',   type: 'cat',     att: [0.90, 0.97, 0.93], core: [[0.04, 0.56, 0.24]] },
  yellow_cat:  { name: '黄猫眼',   type: 'cat',     att: [0.90, 0.97, 0.93], core: [[0.99, 0.80, 0.05]] },
  purple_cat:  { name: '紫猫眼',   type: 'cat',     att: [0.90, 0.97, 0.93], core: [[0.50, 0.13, 0.76]] },
  tri_cat:     { name: '三色猫眼', type: 'cat',     att: [0.90, 0.97, 0.93], core: [[0.88, 0.09, 0.06], [0.99, 0.78, 0.04], [0.07, 0.30, 0.88]] },
  cobalt:      { name: '钴蓝',     type: 'clear',   att: [0.16, 0.30, 0.90] },
  emerald:     { name: '翠绿',     type: 'clear',   att: [0.30, 0.80, 0.40] },
  tea:         { name: '茶色',     type: 'clear',   att: [0.80, 0.48, 0.18] },
  rose:        { name: '玫红',     type: 'clear',   att: [0.92, 0.25, 0.40] },
  aqua:        { name: '水蓝',     type: 'clear',   att: [0.50, 0.86, 0.94] },
  lilac:       { name: '淡紫',     type: 'clear',   att: [0.70, 0.48, 0.92] },
  bubbles:     { name: '气泡',     type: 'bubbles', att: [0.94, 0.97, 0.96] },
  frosted:     { name: '磨砂',     type: 'frost',   att: [0.86, 0.93, 0.97] },
  pearl_white: { name: '珍珠白',   type: 'pearl',   base: [0.96, 0.95, 0.92] },
  pearl_pink:  { name: '珍珠粉',   type: 'pearl',   base: [0.96, 0.70, 0.76] },
  pearl_mint:  { name: '薄荷珍珠', type: 'pearl',   base: [0.66, 0.90, 0.80] },
  laser:       { name: '镭射',     type: 'laser',   base: [0.82, 0.82, 0.86] },
  galaxy:      { name: '星空',     type: 'galaxy',  att: [0.10, 0.12, 0.40], flake: [0.98, 0.78, 0.30] },
  milky:       { name: '奶白旋纹', type: 'milky',   base: [0.94, 0.93, 0.90], ribbons: [[0.86, 0.12, 0.10], [0.10, 0.35, 0.85], [0.98, 0.72, 0.08]] },
  // the shooters
  shooter: { name: '红心', type: 'cat', att: [0.97, 0.97, 0.96], core: [[0.86, 0.06, 0.04]] },
  bluehrt: { name: '蓝心', type: 'cat', att: [0.95, 0.97, 0.99], core: [[0.05, 0.22, 0.78]] },
  big:     { name: '大炮', type: 'cat', att: [0.90, 0.94, 0.98], core: [[0.12, 0.32, 0.80]], leaves: 4 },
  rainbow: { name: '七彩', type: 'cat', att: [0.97, 0.97, 0.96], core: RAINBOW, leaves: 4 },
  steel:   { name: '钢珠', type: 'steel' },
  glow:    { name: '夜光', type: 'cat', att: [0.88, 0.99, 0.93], core: [[0.25, 1.0, 0.62]], glow: 1.6 },
};
// how big and how heavy each shooter is, against an ordinary marble
export const SHOOTERS = {
  shooter: { r: 0.95, density: 1 },
  bluehrt: { r: 0.95, density: 1 },
  big:     { r: 1.25, density: 1 },
  rainbow: { r: 0.95, density: 1 },
  steel:   { r: 0.78, density: 3.1 },
  glow:    { r: 0.95, density: 1 },
};
export const ORDINARY = Object.keys(KINDS).filter((k) => !SHOOTERS[k]);
// the twenty-one marbles of free play in the viewer's order: the two at the ends of the red arrow keep the viewer's
// blue and amber, the other nineteen are all different
export const LAYOUT = ['blue_cat', 'amber_cat', 'aqua', 'galaxy', 'pearl_pink', 'rose', 'yellow_cat', 'bubbles', 'emerald', 'red_cat',
  'tea', 'milky', 'pearl_mint', 'laser', 'green_cat', 'lilac', 'purple_cat', 'frosted', 'pearl_white', 'tri_cat', 'cobalt'];
// how common each kind is in a bag from the shop: cat's eyes and tinted glass often, the fancy ones now and then
const WEIGHT = { cat: 3, clear: 2, bubbles: 1.4, frost: 1.4, pearl: 1, laser: 0.45, galaxy: 0.45, milky: 0.45 };
const weight = (k) => (k === 'tri_cat' ? 0.8 : WEIGHT[KINDS[k].type] || 1);
export function randomKind() {
  let u = Math.random() * ORDINARY.reduce((s, k) => s + weight(k), 0);
  for (const k of ORDINARY) { u -= weight(k); if (u <= 0) return k; }
  return ORDINARY[0];
}
// the kinds of the first version of the game, for bags saved then
export const LEGACY = { amber: 'amber_cat', blue: 'blue_cat', jade: 'pearl_mint', clear: 'bubbles', green: 'green_cat', yellow: 'yellow_cat', purple: 'purple_cat' };

const lin = (c) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace);
const srgb = (c) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
const randomDir = () => { const u = 2 * Math.random() - 1, a = 2 * Math.PI * Math.random(), s = Math.sqrt(1 - u * u); return new THREE.Vector3(s * Math.cos(a), s * Math.sin(a), u); };
const randomTurn = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28));

// ---------------------------------------------------------------- materials
// a smooth grey pattern that wraps around a sphere: the thickness of the pearly and the laser coatings
let COATING = null;
function coating() {
  if (COATING) return COATING;
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H);
  let seed = 2000;
  const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const waves = Array.from({ length: 9 }, () => [1 + Math.floor(rng() * 5), 1 + 4 * rng(), 2 * Math.PI * rng(), 0.4 + 0.6 * rng()]);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = i / W, v = j / H;
    let s = 0, n = 0;
    for (const [ku, kv, ph, a] of waves) { s += a * Math.sin(2 * Math.PI * ku * u + Math.PI * kv * v + ph + 1.7 * Math.sin(3 * Math.PI * v + ph)); n += a; }
    const val = Math.round(255 * (0.5 + 0.5 * s / n * 1.6)), k = 4 * (j * W + i);
    img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.max(0, Math.min(255, val)); img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  COATING = new THREE.CanvasTexture(c); COATING.colorSpace = THREE.NoColorSpace; COATING.wrapS = THREE.RepeatWrapping;
  return COATING;
}
// clear glass: the browser treats it as a slab of the given thickness; the absorption is scaled so that the tint
// equals that of the whole marble
const glassMat = (r, K) => new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0, transmission: 1, ior: 1.5,
  thickness: 0.8 * r, attenuationColor: lin(K.att), attenuationDistance: 0.8 * r, specularIntensity: 1, envMapIntensity: 0.9 });
const frostMat = (r, K) => new THREE.MeshPhysicalMaterial({ color: srgb([0.86, 0.92, 0.97]), metalness: 0, roughness: 0.36, transmission: 0.8,
  ior: 1.5, thickness: 0.8 * r, attenuationColor: lin(K.att), attenuationDistance: 0.8 * r, sheen: 0.45, sheenColor: new THREE.Color(1, 1, 1),
  sheenRoughness: 0.5, envMapIntensity: 1.2 });
// a pearly coat: a little metallic lustre and a play of colour that changes over the ball
function pearlMat(K) {
  const c = srgb(K.base);
  return new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.24, metalness: 0.22, clearcoat: 1, clearcoatRoughness: 0.035,
    sheen: 0.5, sheenColor: c.clone().lerp(new THREE.Color(1, 1, 1), 0.75), sheenRoughness: 0.35, iridescence: 0.8, iridescenceIOR: 1.3,
    iridescenceThicknessRange: [300, 760], iridescenceThicknessMap: coating(), envMapIntensity: 1.9 });
}
const laserMat = (K) => new THREE.MeshPhysicalMaterial({ color: srgb(K.base), metalness: 1, roughness: 0.12, iridescence: 1, iridescenceIOR: 1.8,
  iridescenceThicknessRange: [120, 1000], iridescenceThicknessMap: coating(), clearcoat: 0.5, clearcoatRoughness: 0.03, envMapIntensity: 2.3 });
// milky glass with three coloured ribbons that twist around the marble and meet at its two poles
function milkyMat(r, K) {
  const m = new THREE.MeshPhysicalMaterial({ color: srgb(K.base), roughness: 0.22, metalness: 0, transmission: 0.3, thickness: 1.6 * r, ior: 1.5,
    attenuationColor: lin([0.9, 0.88, 0.84]), attenuationDistance: 0.7 * r, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.1 });
  const rib = K.ribbons.map(srgb), seed = 1.7 + 10 * Math.random();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { rib0: { value: rib[0] }, rib1: { value: rib[1] }, rib2: { value: rib[2] }, rseed: { value: seed } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vLocal; uniform vec3 rib0; uniform vec3 rib1; uniform vec3 rib2; uniform float rseed;
      vec3 swirl(vec3 p, vec3 base) {
        vec3 q = p + 0.28 * vec3(sin(2.9 * p.y + rseed), sin(3.4 * p.z + 1.7 * rseed), sin(3.1 * p.x + 0.6 * rseed));
        float k = (atan(q.y, q.x) + 2.2 * q.z) * 3.0 / 6.2831853;       // three ribbons, twisted along the axis
        float f = fract(k + 0.5) - 0.5;
        float band = smoothstep(0.24, 0.12, abs(f));
        float id = mod(floor(k + 0.5), 3.0);
        vec3 c = id < 0.5 ? rib0 : (id < 1.5 ? rib1 : rib2);
        c *= 0.8 + 0.2 * sin(55.0 * f + 9.0 * q.z);                      // pulled streaks inside a ribbon
        return mix(base, c, 0.92 * band);
      }`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = swirl(normalize(vLocal), diffuseColor.rgb);');
  };
  m.customProgramCacheKey = () => 'milky';
  return m;
}
// the core of a cat's eye: thin leaves that meet on an axis and twist along it, deeper at the axis, streaked along
// the leaf and paler where it thins out
function coreGeometry(r, leaves, colors) {
  const ns = 72, nt = 10, Lh = 0.68 * r, Wd = (leaves > 3 ? 0.3 : 0.34) * r, twist = THREE.MathUtils.degToRad(210);
  const pos = [], leaf = [], col = [], idx = [];
  for (let j = 0; j < leaves; j++) {
    const base = pos.length / 3, c = srgb(colors[j % colors.length]);
    for (let a = 0; a < ns; a++) {
      const s = -1 + 2 * a / (ns - 1);
      const rho = Wd * Math.pow(Math.max(Math.cos(0.5 * Math.PI * s), 0), 0.75);
      const ph = 2 * Math.PI * j / leaves + 0.5 * twist * s;
      for (let b = 0; b < nt; b++) {
        const t = b / (nt - 1);
        pos.push(t * rho * Math.cos(ph), Lh * s, t * rho * Math.sin(ph));
        leaf.push(t, 0.5 * (s + 1));
        col.push(c.r, c.g, c.b);
      }
    }
    for (let a = 0; a < ns - 1; a++) for (let b = 0; b < nt - 1; b++) {
      const i = base + a * nt + b;
      idx.push(i, i + 1, i + nt + 1, i, i + nt + 1, i + nt);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('leaf', new THREE.Float32BufferAttribute(leaf, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function coreMat(glow) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.coreGlow = { value: glow };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 leaf; varying vec2 vLeaf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = leaf;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLeaf; uniform float coreGlow;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float edge = vLeaf.x;
        diffuseColor.rgb *= mix(0.86, 1.0, smoothstep(0.1, 0.9, edge)) * (0.86 + 0.14 * sin(46.0 * edge + 3.0 * sin(21.0 * vLeaf.y)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.9), 0.35 * smoothstep(0.65, 1.0, edge));`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * coreGlow;');
  };
  m.customProgramCacheKey = () => 'core';
  return m;
}
// small bubbles caught in the glass; they shine like silver
function bubbles(r) {
  const N = 48, M = new THREE.Matrix4(), s = new THREE.Vector3();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.05, envMapIntensity: 2.2 });
  const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), mat, N);
  for (let i = 0; i < N; i++) {
    const size = r * (0.01 + 0.045 * Math.random() ** 3);
    const p = randomDir().multiplyScalar((0.85 * r - 1.5 * size) * Math.cbrt(Math.random()));
    s.set(size, size, size * (1 + 1.2 * Math.random() * Math.random()));
    inst.setMatrixAt(i, M.compose(p, randomTurn(), s));
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  return inst;
}
// flakes of gold in dark blue glass; their colour is raised by what the glass takes away, so that they keep it
function flakes(r, K) {
  const N = 420, M = new THREE.Matrix4(), s = new THREE.Vector3();
  const gold = srgb(K.flake), att = K.att;
  const seen = new THREE.Color(gold.r / att[0], gold.g / att[1], gold.b / att[2]);
  const mat = new THREE.MeshStandardMaterial({ color: gold, metalness: 1, roughness: 0.18, emissive: seen, emissiveIntensity: 0.4,
    envMapIntensity: 1.5, side: THREE.DoubleSide });
  const geo = new THREE.OctahedronGeometry(1, 0); geo.scale(1, 1, 0.15);
  const inst = new THREE.InstancedMesh(geo, mat, N);
  for (let i = 0; i < N; i++) {
    const size = r * (0.007 + 0.017 * Math.random() ** 3);
    inst.setMatrixAt(i, M.compose(randomDir().multiplyScalar(0.88 * r * Math.cbrt(Math.random())), randomTurn(), s.set(size, size, size)));
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  return inst;
}
// the light a marble focuses into its shadow takes the tint of its glass; opaque balls focus none
function spotOf(K) {
  const t = K.type;
  if (t === 'steel' || t === 'pearl' || t === 'laser') return { color: [0, 0, 0], gain: 0 };
  const a = K.att || [0.94, 0.93, 0.9], m = Math.max(...a);
  const color = a.map((v) => 0.3 + 0.7 * v / m);
  const gain = t === 'milky' ? 0.25 : t === 'frost' ? 0.55 : Math.min(1, 0.35 + m);
  return { color, gain };
}

function radialTexture(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, a] of stops) gr.addColorStop(o, `rgba(255,255,255,${a})`);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace;
  return t;
}
const AO_TEX = radialTexture([[0, 0.75], [0.35, 0.45], [0.7, 0.12], [1, 0]]);

const spotMaterial = (color) => new THREE.ShaderMaterial({
  uniforms: { color: { value: color }, intensity: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 color; uniform float intensity; varying vec2 vUv;
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float core = exp(-dot(p - vec2(0.0, 0.18), (p - vec2(0.0, 0.18)) * vec2(10.0, 7.0)));   // the focus, toward the marble
      float glow = exp(-dot(p, p) * 2.6) * 0.45;
      float fringe = exp(-pow((length(p) - 0.62) / 0.16, 2.0)) * 0.12;
      vec3 c = color * (1.7 * core + glow) + vec3(0.9, 0.55, 1.0) * fringe * 0.5;              // a faint coloured fringe
      gl_FragColor = vec4(c * intensity * smoothstep(1.0, 0.7, length(p)), 1.0);
    }`,
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
});

export class MarbleView {
  constructor(ball, kind, parent, sunTravel) {
    this.ball = ball;
    this.parent = parent;
    this.kindName = kind;
    const K = KINDS[kind] || KINDS.bubbles, type = K.type || 'cat', r = ball.r;
    this.group = new THREE.Group();
    this.spin = new THREE.Group();
    this.group.add(this.spin);
    this.glass = type === 'steel' ? new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: 1.0, roughness: 0.14, envMapIntensity: 1.25 })
      : type === 'pearl' ? pearlMat(K) : type === 'laser' ? laserMat(K) : type === 'milky' ? milkyMat(r, K) : type === 'frost' ? frostMat(r, K)
      : glassMat(r, K);
    this.sphere = new THREE.Mesh(new THREE.SphereGeometry(r, 72, 48), this.glass);
    this.sphere.castShadow = true;
    this.spin.add(this.sphere);
    if (type === 'cat') {
      this.coreMat = coreMat(K.glow || 0.32);
      this.core = new THREE.Mesh(coreGeometry(r, K.leaves || 3, K.core), this.coreMat);
      this.spin.add(this.core);
    } else if (type === 'bubbles') { this.inner = bubbles(r); this.spin.add(this.inner); }
    else if (type === 'galaxy') { this.inner = flakes(r, K); this.spin.add(this.inner); }
    // a random tilt of the inside, as in a marble that has stopped rolling
    this.spin.quaternion.copy(randomTurn());
    parent.add(this.group);
    // contact shadow
    this.ao = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: AO_TEX, color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
    this.ao.rotation.x = -Math.PI / 2;
    this.ao.scale.set(2.3 * r, 2.3 * r, 1);
    parent.add(this.ao);
    // the light the marble focuses into its shadow
    const S = spotOf(K);
    this.spotGain = S.gain;
    this.spot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), spotMaterial(new THREE.Color().setRGB(...S.color, THREE.LinearSRGBColorSpace)));
    this.spot.rotation.order = 'YXZ';
    parent.add(this.spot);
    this.sunTravel = sunTravel;                        // horizontal direction of the light on the floor, and its slope
    this.tmp = new THREE.Quaternion();
    this.axis = new THREE.Vector3();
    this.flight = null;                                // flying to a pile: {x0, y0, x1, y1, t, T, h, done}
    this.parked = null;                                // resting in a pile while the ball takes no part
    this.scale = 1;
  }
  // an arc through the air to (x, y), landing after T seconds; the ball itself takes no further part
  flyTo(x, y, T = 0.8, h = 3, done = null) {
    const b = this.ball;
    this.flight = { x0: b.x, y0: b.y, z0: b.z - b.sink, x1: x, y1: y, t: 0, T, h, done };
    b.active = false;
  }
  park(x, y) { this.parked = { x, y }; this.flight = null; }
  get shown() { return this.ball.active || this.flight || this.parked; }
  update(dt, sunAt, strength) {
    const b = this.ball;
    const vis = !!this.shown && this.scale > 0.001;
    this.group.visible = this.ao.visible = this.spot.visible = vis;
    if (!vis) return;
    let x = b.x, y = b.y, z = b.z - b.sink, w = 1;
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(f.T, f.t + dt);
      const s = f.t / f.T;
      x = f.x0 + (f.x1 - f.x0) * s; y = f.y0 + (f.y1 - f.y0) * s; z = f.z0 * (1 - s) + 4 * f.h * s * (1 - s);
      this.spinBy(-(f.y1 - f.y0) / f.T / b.r, (f.x1 - f.x0) / f.T / b.r, 0, dt);
      if (f.t >= f.T) { this.park(f.x1, f.y1); if (f.done) f.done(); }
    } else if (this.parked) { x = this.parked.x; y = this.parked.y; z = 0; }
    this.group.position.set(x, b.r + z, -y);
    this.group.scale.setScalar(this.scale);
    if (!this.flight && !this.parked) this.spinBy(b.wx, b.wy, b.wz, dt);
    // the contact shadow fades as the marble leaves the floor or sinks into a hole
    const lift = Math.max(0, z);
    w = Math.max(0, 1 - lift / (3 * b.r)) * (z < -0.25 * b.r ? 0 : 1);
    this.ao.visible = w > 0.01;
    this.ao.position.set(x, 0.004, -y);
    this.ao.material.opacity = 0.55 * w * this.scale;
    // light spot: where the ray through the centre meets the floor, stretched along the light
    const T = this.sunTravel;
    const L = (b.r + z) / T.slope;                      // horizontal run from the centre to the floor
    const cx = x + T.x * L, cy = y + T.y * L;
    const s = this.spotGain <= 0 || z < -0.2 * b.r ? 0 : sunAt(cx, cy) * this.spotGain;
    this.spot.visible = s > 0.02;
    if (this.spot.visible) {
      this.spot.position.set(cx, 0.006, -cy);
      this.spot.rotation.set(-Math.PI / 2, 0, 0);
      this.spot.rotation.z = Math.atan2(-T.y, T.x) - Math.PI / 2;
      this.spot.rotation.y = 0;
      const k = 1 + 0.6 * lift / b.r;                    // a marble in the air focuses a larger, fainter spot
      this.spot.scale.set(0.95 * b.r * k, 0.95 * b.r / T.slope * 0.5 * k, 1);
      this.spot.material.uniforms.intensity.value = strength * s * this.scale / (k * k);
    }
  }
  // roll: the floor's angular velocity (wx, wy, wz) is (wx, wz, -wy) in the local axes
  spinBy(fx, fy, fz, dt) {
    const wx = fx, wy = fz, wz = -fy, w = Math.hypot(wx, wy, wz);
    if (w > 1e-6) {
      this.axis.set(wx / w, wy / w, wz / w);
      this.tmp.setFromAxisAngle(this.axis, w * dt);
      this.spin.quaternion.premultiply(this.tmp);
    }
  }
  dispose() {
    const parent = this.parent;
    parent.remove(this.group); parent.remove(this.ao); parent.remove(this.spot);
    this.sphere.geometry.dispose(); this.glass.dispose();
    if (this.core) { this.core.geometry.dispose(); this.coreMat.dispose(); }
    if (this.inner) { this.inner.geometry.dispose(); this.inner.material.dispose(); this.inner.dispose(); }
    this.spot.material.dispose(); this.ao.material.dispose();
  }
}

// a small picture of a marble for the interface (CSS)
export function swatch(kind, size = 22) {
  const K = KINDS[kind] || KINDS.bubbles, type = K.type || 'cat';
  const el = document.createElement('span');
  el.className = 'mb';
  el.style.width = el.style.height = `${size}px`;
  const rgb = (c, a = 1) => `rgba(${c.map((v) => Math.round(255 * Math.min(1, Math.max(0, v)))).join(',')},${a})`;
  const hl = 'radial-gradient(circle at 34% 28%, rgba(255,255,255,0.95) 0 9%, rgba(255,255,255,0) 22%)';
  const glass = (a) => `radial-gradient(circle at 50% 50%, ${rgb(a, 0.55)} 0 55%, ${rgb(a.map((v) => v * 0.7), 0.9)} 100%)`;
  const dots = (pts, c) => pts.map(([x, y, s]) => `radial-gradient(circle at ${x}% ${y}%, ${c} 0 ${s}%, rgba(0,0,0,0) ${s + 3}%)`);
  let layers;
  if (type === 'steel') layers = ['radial-gradient(circle at 34% 30%, #fff 0 10%, #d8dade 22%, #7d8288 62%, #3d4146 100%)'];
  else if (type === 'cat') {
    const cs = K.core;
    const core = cs.length > 1
      ? `conic-gradient(from 20deg at 52% 54%, ${cs.map((c, i) => `${rgb(c)} ${(100 * i / cs.length).toFixed(0)}% ${(100 * (i + 1) / cs.length).toFixed(0)}%`).join(', ')})`
      : `radial-gradient(ellipse 34% 46% at 52% 54%, ${rgb(cs[0])} 0 45%, ${rgb(cs[0], 0)} 100%)`;
    layers = cs.length > 1 ? [hl, `radial-gradient(circle at 52% 54%, rgba(0,0,0,0) 0 30%, ${rgb(K.att, 0.85)} 38%)`, core]
      : [hl, core, glass(K.att)];
  } else if (type === 'clear') layers = [hl, glass(K.att)];
  else if (type === 'bubbles') layers = [hl, ...dots([[62, 40, 5], [40, 64, 4], [66, 70, 3], [48, 46, 3], [30, 44, 2]], 'rgba(255,255,255,0.95)'), glass(K.att)];
  else if (type === 'frost') layers = ['radial-gradient(circle at 38% 32%, rgba(255,255,255,0.75) 0 16%, rgba(255,255,255,0) 48%)', 'radial-gradient(circle, rgba(226,236,244,0.95) 0 60%, rgba(170,188,204,0.95) 100%)'];
  else if (type === 'pearl') layers = [hl, 'radial-gradient(circle at 64% 70%, rgba(255,214,240,0.45) 0 12%, rgba(255,255,255,0) 40%)', 'radial-gradient(circle at 30% 70%, rgba(200,255,236,0.35) 0 10%, rgba(255,255,255,0) 36%)', `radial-gradient(circle at 42% 38%, ${rgb(K.base)} 0 50%, ${rgb(K.base.map((v) => v * 0.72))} 100%)`];
  else if (type === 'laser') layers = [hl, 'radial-gradient(circle, rgba(0,0,0,0) 0 55%, rgba(40,40,60,0.45) 100%)', 'conic-gradient(from 40deg, #f7b6cc, #b5d6ff, #c3f3d2, #fff1ae, #e3bfff, #f7b6cc)'];
  else if (type === 'galaxy') layers = [hl, ...dots([[60, 42, 3], [40, 60, 2], [66, 66, 2], [46, 34, 2], [32, 48, 2], [54, 72, 2]], rgb(K.flake)), 'radial-gradient(circle, #24306e 0 55%, #0d1238 100%)'];
  else if (type === 'milky') layers = [hl, `conic-gradient(from 10deg, ${K.ribbons.map((c, i) => `rgba(0,0,0,0) ${33 * i}% ${33 * i + 18}%, ${rgb(c, 0.9)} ${33 * i + 18}% ${33 * i + 26}%`).join(', ')}, rgba(0,0,0,0) 99%)`, `radial-gradient(circle at 42% 38%, ${rgb(K.base)} 0 55%, ${rgb(K.base.map((v) => v * 0.78))} 100%)`];
  el.style.background = layers.join(',');
  if (K.glow) el.style.boxShadow = `0 0 6px ${rgb(K.core[0], 0.8)}, inset -2px -3px 5px rgba(0,0,0,0.25)`;
  return el;
}
