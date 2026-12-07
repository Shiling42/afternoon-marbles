// 午后弹珠: glass marbles on the terrazzo floor of a sunlit classroom.  Press on your marble, pull back, let go.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { World, Ball } from './physics.js';
import { MarbleView, KINDS, SHOOTERS, ORDINARY, swatch } from './marbles.js';
import { Chalk } from './chalk.js';
import { Sound } from './audio.js';
import { FX } from './fx.js';
import { Pouch, FOES } from './pouch.js';
import { buildRoom } from './room.js';
import { CameraRig, deg } from './camera.js';
import { AimViz, predict } from './aimviz.js';
import { FreeMode } from './modes/free.js';
import { RingMode } from './modes/ring.js';
import { TigerMode } from './modes/tiger.js';

const Q = new URLSearchParams(location.search);

// ---------------------------------------------------------------- renderer, scene, post
// picture quality: how many pixels are drawn against the screen's own (above 1, the picture is drawn larger and
// shrunk, which smooths the edges); the choice is kept in the browser
const QUALITY = [['流畅', 0.75], ['标准', 1], ['高清', 1.5], ['超清', 2]];
let quality = Math.max(0, Math.min(3, Number(Q.get('q') ?? localStorage.getItem('afternoon-marbles-quality') ?? 1) || 0));
const pixelRatio = () => {
  const want = Math.min(window.devicePixelRatio || 1, 2) * QUALITY[quality][1];
  return Math.max(0.5, Math.min(want, Math.sqrt(16e6 / (window.innerWidth * window.innerHeight))));   // at most 16 million pixels
};
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!Q.get('tick') });
renderer.setPixelRatio(pixelRatio());
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const world = new THREE.Group();          // floor axes (x, y) become local (x, -y); mirrored as in the picture
world.scale.x = -1;
scene.add(world);
const toScene = (x, y, z = 0) => new THREE.Vector3(-x, z, -y);

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 800);

const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.6, 1.1);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, grain: { value: 0.035 }, vignette: { value: 0.32 }, chroma: { value: 1.12 }, contrast: { value: 1.05 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, grain, vignette, chroma, contrast; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, chroma);
      c = (c - 0.5) * contrast + 0.5;
      c += vec3(0.014, 0.004, -0.014) * (l - 0.45) * 2.0;
      vec2 p = vUv - 0.5; c *= 1.0 - vignette * dot(p, p) * 1.5;
      float n = fract(sin(dot(floor(gl_FragCoord.xy) + fract(time) * 97.0, vec2(12.9898, 78.233))) * 43758.5453);
      c += (n - 0.5) * grain * (0.5 + 0.5 * (1.0 - abs(l - 0.5) * 2.0));
      gl_FragColor = vec4(c, 1.0);
    }`,
});
composer.addPass(grade);
let cam = null;
function resize() {
  const w = window.innerWidth, h = window.innerHeight, pr = pixelRatio();
  if (pr !== renderer.getPixelRatio()) { renderer.setPixelRatio(pr); composer.setPixelRatio(pr); }
  grade.uniforms.grain.value = quality >= 2 ? 0.018 : 0.03;         // finer pictures, finer grain
  renderer.setSize(w, h); composer.setSize(w, h);
  bloom.resolution.set(w / 2, h / 2);
  camera.aspect = w / h;
  // keep the width of the view on wide screens, the height on tall ones
  const tanH = Math.tan(THREE.MathUtils.degToRad(31));
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.min(tanH / camera.aspect, Math.tan(THREE.MathUtils.degToRad(29)))));
  camera.updateProjectionMatrix();
  if (cam) { cam.baseFov = camera.fov; cam.frameOffset(true); }
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- the game
const chalk = new Chalk();
const sound = new Sound();
const room = await buildRoom({ scene, world, renderer, chalk });
const RM = room.info.room;
const phys = new World({ bounds: { x0: -RM.xl, x1: RM.xr, y0: -RM.yf, y1: RM.yb } });
const views = [];
const fx = new FX({ scene, camera, toScene });
const pouch = new Pouch();
const tweens = [];
const $ = (id) => document.getElementById(id);
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitP = new THREE.Vector3();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const floorAt = (clientX, clientY) => {                  // pointer -> floor (x, y)
  ndc.set(clientX / window.innerWidth * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.ray.intersectPlane(groundPlane, hitP);
  if (!hit) return null;
  const l = world.worldToLocal(hitP.clone());
  return [l.x, -l.z];
};
// the picture is centred in the space right of the board (wide screens, board open)
const boardOffset = () => {
  const el = $('board');
  if (window.innerWidth <= 700 || el.classList.contains('small') || document.body.classList.contains('pure')) return 0;
  return 0.5 * el.getBoundingClientRect().right;
};
cam = new CameraRig({ camera, toScene, floorAt, room: { x0: -RM.xl, x1: RM.xr, y0: -RM.yf, y1: RM.yb, h: RM.h }, offset: boardOffset });

const game = {
  THREE, scene, world, camera, cam, phys, chalk, sound, room, views, toScene, fx, pouch, Q,
  timeScale: 1, home: null,
  addMarble(x, y, kind = 'bubbles', o = {}) {
    const S = SHOOTERS[kind];
    const r = o.r ?? (S ? S.r : 0.8), density = o.density ?? (S ? S.density : 1);
    const b = phys.add(new Ball({ x, y, z: o.z || 0, r, density, kind }));
    b.data = o.data || {};
    views.push(new MarbleView(b, kind, world, room.sunTravel));
    return b;
  },
  clearMarbles() {
    for (const v of views) v.dispose();
    views.length = 0; phys.clear(); room.setHoles([]);
    phys.heat = 0; phys.field = null; phys.muRoll = 0.03; phys.muSlide = 0.2; phys.eWall = 0.55; phys.gamma = 0.6; phys.eBall = 0.93;
    game.timeScale = 1;
  },
  view(b) { return views[b.id]; },
  flyTo(pos, target, time = 1.2) { cam.lookFrom(pos, target, time); },       // floor axes
  // the mode's own view: a point of the floor seen from the near side, at a distance and a height (degrees)
  frame(cx, cy, dist, elev = 40) {
    game.home = { t: [cx, cy], yaw: -Math.PI / 2, pitch: deg(elev), dist, lift: 0 };
    cam.set(game.home, 1.4);
    markView('home');
  },
  toast(text, ms = 2200) {
    const el = $('toast'); el.textContent = text; el.style.opacity = 1;
    clearTimeout(game._toast); game._toast = setTimeout(() => (el.style.opacity = 0), ms);
  },
  hint(text) { $('status').textContent = text; },
  rule(text) { $('rule').textContent = text; },
  score(html) { $('score').innerHTML = html; $('score').style.display = html ? '' : 'none'; },
  say(name, text) {
    const el = $('say'); el.innerHTML = ''; if (!text) return;
    const n = document.createElement('b'); n.textContent = `${name}：`; el.appendChild(n); el.appendChild(document.createTextNode(`「${text}」`));
    el.style.opacity = 1; clearTimeout(game._say); game._say = setTimeout(() => (el.style.opacity = 0.0), 3800);
  },
  actions(list) {
    const el = $('actions'); el.innerHTML = '';
    for (const [label, fn] of list) {
      const b = document.createElement('button'); b.textContent = label; b.onclick = () => { sound.start(); sound.tap(); fn(); };
      el.appendChild(b);
    }
  },
  floorAt,
  screenOf(x, y, z = 0) {
    const v = toScene(x, y, z).project(camera);
    return [(v.x * 0.5 + 0.5) * window.innerWidth, (-v.y * 0.5 + 0.5) * window.innerHeight];
  },
  speedOf(p) { const vmax = mode && mode.vmax || 30; return 1.5 + (vmax - 1.5) * Math.pow(p, 1.6); },
  shoot(b, dir, power) {
    const v = game.speedOf(power);
    b.push(dir[0] * v, dir[1] * v);
    sound.flick(power);
    fx.shake(0.03 + 0.07 * power);
    aim.ball = null; aim.ai = false; aim.dir = null;
    viz.follow(b);
    mode.onShot && mode.onShot(b, v, power);
  },
  // the opponent takes aim where everyone can see it: the arrow swings in, the power rises, a short pause
  async aimAnim(b, ang, power, T = 0.9) {
    const fast = Q.get('fast') ? 0.15 : 1;
    const a0 = ang + (Math.random() < 0.5 ? -1 : 1) * (0.35 + 0.5 * Math.random());
    aim.ball = b; aim.ai = true; aim.to = null;
    await game.tween(T * fast, (t) => {
      if (aim.ball !== b || !aim.ai) return;              // the aim was taken away (caught cheating)
      const e = 1 - Math.pow(1 - t, 3), wob = Math.sin(t * 9) * 0.04 * (1 - t);
      const a = a0 + (ang - a0) * e + wob;
      aim.dir = [Math.cos(a), Math.sin(a)]; aim.power = power * Math.min(1, t * 1.25);
    });
    if (aim.ball !== b || !aim.ai) return;
    aim.dir = [Math.cos(ang), Math.sin(ang)]; aim.power = power;
    await game.wait(0.3 * fast);
  },
  // drop whatever the pointer was doing (caught cheating, a turn taken away)
  cancelAim() {
    aim.ball = null; aim.ai = false; aim.dir = null; aim.to = null;
    if (press.kind === 'aim' || press.kind === 'nudge') press.kind = 'none';
  },
  tween(T, fn) { return new Promise((res) => tweens.push({ t: 0, T: Math.max(1e-3, T), fn, res })); },
  wait(T) { return game.tween(T, () => {}); },
  hitStop(s) { if (clockT - lastStop > 0.3) { stopT = Math.max(stopT, s); lastStop = clockT; } },
  slowMo(f, s) { slowTo = f; slowT = Math.max(slowT, s); },
  busy() { return aim.ai; },
  log() {},
};
let clockT = 0, stopT = 0, lastStop = -9, slowF = 1, slowTo = 1, slowT = 0;
const cheats = () => (mode && mode.cheats && !mode.dead ? mode.cheats : null);

// ---------------------------------------------------------------- aiming: press on your marble, pull back, let go
const aim = { ball: null, to: null, power: 0, dir: null, ai: false, scr: null, fine: null };
const viz = new AimViz(world);
const stripVS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const WHITE = new THREE.Color(1.4, 1.35, 1.25), RED = new THREE.Color(1.5, 0.42, 0.3), BLUE = new THREE.Color(0.45, 0.7, 1.6);
const ringMat = (base) => new THREE.ShaderMaterial({
  uniforms: { p: { value: 0 }, color: { value: WHITE.clone() }, base: { value: base }, time: { value: 0 }, pulse: { value: 0 } },
  vertexShader: stripVS,
  fragmentShader: `uniform float p, base, time, pulse; uniform vec3 color; varying vec2 vUv;
    void main() {
      vec2 q = vUv * 2.0 - 1.0; float r = length(q);
      float ring = smoothstep(0.74, 0.79, r) * (1.0 - smoothstep(0.93, 0.98, r));
      float a = atan(q.x, -q.y) / 6.2831853 + 0.5;
      float fill = step(a, p);
      vec3 c = mix(color, vec3(1.6, 0.55, 0.25), smoothstep(0.55, 1.0, p) * fill);
      float pl = 1.0 - pulse * (0.5 + 0.5 * sin(time * 4.0));
      gl_FragColor = vec4(c, ring * (base * pl + (1.0 - base) * fill));
    }`,
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
});
const discGeo = new THREE.PlaneGeometry(1, 1); discGeo.rotateX(-Math.PI / 2);
const gauge = new THREE.Mesh(discGeo, ringMat(0.18)); world.add(gauge);
const marker = new THREE.Mesh(discGeo, ringMat(0.5)); marker.material.uniforms.pulse.value = 1; world.add(marker);
// the pivot of the view while you turn it, and the circle it turns on
const pivotDot = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.34, 32), new THREE.MeshBasicMaterial({ color: WHITE.clone(), transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
const pivotCircle = new THREE.Mesh(new THREE.RingGeometry(0.96, 1.0, 96), new THREE.MeshBasicMaterial({ color: WHITE.clone(), transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
for (const m of [pivotDot, pivotCircle]) { m.rotation.x = -Math.PI / 2; world.add(m); }
for (const m of [gauge, marker, pivotDot, pivotCircle]) { m.visible = false; m.renderOrder = 5; }

let pred = null, predKey = '', predAt = 0;
function prediction(b, dir, power, full) {
  const key = `${b.id}|${b.x.toFixed(3)}|${b.y.toFixed(3)}|${dir[0].toFixed(4)}|${dir[1].toFixed(4)}|${power.toFixed(3)}|${full}`;
  const now = performance.now();
  if (key !== predKey && (!full || now - predAt > 60 || !pred || !pred.all)) {
    predKey = key; predAt = now;
    pred = predict(phys, b, dir, game.speedOf(power), { full });
  }
  return pred;
}
let phase = 0;
function updateAim(dt) {
  const b = aim.ball;
  phase += dt * 0.9;
  // the marble whose turn it is
  const mb = mode && mode.marked ? mode.marked() : null;
  marker.visible = !!(mb && mb.active && !b);
  if (marker.visible) {
    marker.position.set(mb.x, 0.025, -mb.y); marker.scale.setScalar(2 * (mb.r + 0.5));
    marker.material.uniforms.color.value.copy(mode.markColor === 'red' ? RED : mode.markColor === 'blue' ? BLUE : WHITE);
    marker.material.uniforms.time.value += dt;
  }
  gauge.visible = !!b;
  if (!b) { viz.hide(); return; }
  gauge.material.uniforms.color.value.copy(aim.ai ? RED : WHITE);
  gauge.position.set(b.x, 0.03, -b.y); gauge.scale.setScalar(2 * (b.r + 0.55));
  gauge.material.uniforms.p.value = aim.power;
  const c = cheats(), eye = !aim.ai && c && c.eye;
  const show = aim.dir && aim.power > 0.01 && mode.preview !== false;
  const P = show ? prediction(b, aim.dir, aim.power, !!eye) : null;
  viz.show(b, aim.dir, aim.power, P, aim.ai ? null : aim.to, { ai: aim.ai, phase: phase * 0.6, eye: !!eye });
  if (eye && P) viz.showEye(P, b, phase * 0.6);
}
const pullRange = () => 0.36 * Math.min(window.innerWidth, window.innerHeight);

// ---------------------------------------------------------------- the pointer
// one press at a time: aiming, nudging (a cheat), blowing (a cheat), carrying a marble along a line (the mode),
// or moving the view; two fingers move the view too (pinch to come closer, twist to turn)
const press = { id: null, kind: null };
const touches = new Map();
let touched = false, lastPtr = null, keyBlow = false, pinch = null;
function pickMarble(e) {                                // the nearest marble you may shoot, by its picture on the screen
  let best = null, bd = 1e9;
  for (const b of phys.balls) {
    if (!b.active || !mode.canShoot(b)) continue;
    const [sx, sy] = game.screenOf(b.x, b.y, b.r);
    const rpx = Math.abs(game.screenOf(b.x + b.r, b.y, b.r)[0] - sx);
    const d = Math.hypot(sx - e.clientX, sy - e.clientY);
    if (d < Math.max(rpx * 1.5, 26) && d < bd) { bd = d; best = b; }
  }
  return best;
}
function startPinch() {
  const [a, b] = [...touches.values()];
  cam.end();
  pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), ang: Math.atan2(b[1] - a[1], b[0] - a[0]), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
  press.kind = 'pinch';
}
function movePinch() {
  if (touches.size < 2 || !pinch) return;
  const [a, b] = [...touches.values()];
  const d = Math.hypot(a[0] - b[0], a[1] - b[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const p0 = floorAt(...pinch.mid), p1 = floorAt(...mid);
  if (p0 && p1) { cam.t[0] += p0[0] - p1[0]; cam.t[1] += p0[1] - p1[1]; cam.clampT(); }
  if (d > 10 && pinch.d > 10) cam.zoom(pinch.d / d, mid[0], mid[1]);
  let da = ang - pinch.ang; da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI;
  cam.yaw -= da;                                        // the floor turns with the fingers
  cam.apply();
  pinch = { d, ang, mid };
}
const cv = renderer.domElement;
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointerdown', (e) => {
  sound.start();
  touched = e.pointerType === 'touch';
  lastPtr = [e.clientX, e.clientY];
  if (e.pointerType === 'touch') touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (press.id !== null) {
    if (press.kind === 'cam' && touches.size === 2) startPinch();
    return;
  }
  if (!mode) return;
  const own = (kind) => { press.id = e.pointerId; press.kind = kind; cv.setPointerCapture(e.pointerId); };
  const p = floorAt(e.clientX, e.clientY), c = cheats();
  if (e.button === 0 && !aim.ai) {
    if (c && c.armed === 'blow') {
      if (p && c.canBlow) { if (c.blowStart(p)) own('blow'); return; }
      c.armed = null; c.render();                       // no breath left: the press aims as usual
    }
    const best = pickMarble(e);
    if (best && c && (e.altKey || c.armed === 'nudge') && c.canNudge(best)) { if (c.nudgeBegin(best)) own('nudge'); return; }
    if (best) {
      aim.ball = best; aim.to = p; aim.power = 0; aim.dir = null; aim.fine = null;
      aim.scr = game.screenOf(best.x, best.y, best.r);
      own('aim'); sound.tap(0.25);
      return;
    }
    if (!e.shiftKey && p && mode.onFloorDown && mode.onFloorDown(p, e)) { own('drag'); return; }
  }
  own('cam');
  cam.begin(e.button === 0 && !e.shiftKey ? 'turn' : 'pan', e.clientX, e.clientY);
});
cv.addEventListener('pointermove', (e) => {
  lastPtr = [e.clientX, e.clientY];
  if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (press.kind === 'pinch') { movePinch(); return; }
  if (press.id !== null && e.pointerId !== press.id) return;
  const p = floorAt(e.clientX, e.clientY), c = cheats();
  if (keyBlow && c) c.blowMove(p);
  switch (press.kind) {
    case 'drag': if (p && mode.onFloorMove) mode.onFloorMove(p); return;
    case 'nudge': if (c) c.nudgeMove(p); return;
    case 'blow': if (c) c.blowMove(p); return;
    case 'cam': cam.move(e.clientX, e.clientY); return;
    case 'aim': break;
    case 'none': return;
    default: if (p && mode && mode.onHover) mode.onHover(p); return;
  }
  if (!aim.ball || aim.ai) return;
  if (p) aim.to = p;
  const b = aim.ball;
  const px = Math.hypot(e.clientX - aim.scr[0], e.clientY - aim.scr[1]);
  aim.power = Math.min(1, Math.max(0, (px - 14) / pullRange()));
  if (!p) return;
  const raw = Math.atan2(b.y - p[1], b.x - p[0]);       // the marble goes away from the finger
  if (e.shiftKey) {                                     // fine aim: the arrow follows the pointer at a fifth of the rate
    if (!aim.fine) aim.fine = { raw, ang: aim.dir ? Math.atan2(aim.dir[1], aim.dir[0]) : raw };
    let d = raw - aim.fine.raw; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
    const a = aim.fine.ang + d * 0.2; aim.dir = [Math.cos(a), Math.sin(a)];
  } else { aim.fine = null; aim.dir = [Math.cos(raw), Math.sin(raw)]; }
});
// let go of whatever the press was doing
function cancelPress() {
  const c = cheats();
  if (press.kind === 'drag') mode.onFloorUp && mode.onFloorUp();
  else if (press.kind === 'aim' && !aim.ai) { aim.ball = null; aim.to = null; aim.dir = null; }
  else if (press.kind === 'nudge' && c) c.nudgeCancel();
  else if (press.kind === 'blow' && c) c.blowEnd();
  else if (press.kind === 'cam') cam.end();
  if (press.id !== null) press.kind = 'none';
}
function release(e, shoot) {
  const wasTouch = touches.delete(e.pointerId);
  if (press.kind === 'pinch' || (press.kind === 'none' && wasTouch)) {
    if (touches.size === 0) { press.id = null; press.kind = null; pinch = null; }
    else press.kind = 'none';
    return;
  }
  if (press.id === null || e.pointerId !== press.id) return;
  const c = cheats();
  if (press.kind === 'aim' && shoot && aim.ball && !aim.ai && aim.power > 0.02 && aim.dir && mode.canShoot(aim.ball)) game.shoot(aim.ball, aim.dir, aim.power);
  else if (press.kind === 'nudge' && c) c.nudgeEnd();
  else if (press.kind === 'blow' && c) c.blowEnd();
  cancelPress();
  press.id = null; press.kind = null;
}
cv.addEventListener('pointerup', (e) => release(e, true));
cv.addEventListener('pointercancel', (e) => release(e, false));
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (e.ctrlKey) cam.zoom(Math.exp(e.deltaY * 0.01), e.clientX, e.clientY);         // a pinch on a trackpad
  else {
    cam.zoom(Math.exp(e.deltaY * 0.0012), e.clientX, e.clientY);
    if (e.deltaX) cam.yaw -= e.deltaX * 0.003;           // a sideways swipe turns the floor like a drag
  }
}, { passive: false });
cv.addEventListener('dblclick', (e) => {
  const p = floorAt(e.clientX, e.clientY);
  if (p) { cam.pivot(p); sound.tap(0.2); }
});
document.addEventListener('mousedown', (e) => { if (e.target.closest && e.target.closest('button')) e.preventDefault(); });   // buttons keep no focus: the space bar is for stamping
window.addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('[contenteditable="true"], input, textarea')) return;
  const k = e.key, c = cheats();
  if (k === 'Escape') cancelPress();
  else if (k === ' ') { e.preventDefault(); if (!e.repeat) { if (c) c.stomp(); else if (mode && mode.stomp) mode.stomp(); } }
  else if ((k === 'b' || k === 'B') && !e.repeat && c && press.id === null) { if (c.blowStart(lastPtr && floorAt(...lastPtr))) keyBlow = true; }
  else if ((k === 't' || k === 'T') && !e.repeat && c) c.toggleEye();
  else if ((k === 'c' || k === 'C') && !e.repeat && c) c.accuse();
  else if (/^[1-4]$/.test(k) && !e.repeat) view(VIEWS[Number(k) - 1][0]);
  else if ((k === 'f' || k === 'F') && !e.repeat && !e.metaKey && !e.ctrlKey) togglePure();
  else if (k === 'q' || k === 'Q') cam.set({ yaw: cam.yaw - Math.PI / 4 }, 0.45);
  else if (k === 'e' || k === 'E') cam.set({ yaw: cam.yaw + Math.PI / 4 }, 0.45);
  else if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); cam.spin = k === 'ArrowLeft' ? -1 : 1; }
  else if (k === 'ArrowUp' || k === 'ArrowDown') { e.preventDefault(); cam.tilt = k === 'ArrowUp' ? -1 : 1; }
  if (mode && mode.onKey) mode.onKey(e, true);
});
window.addEventListener('keyup', (e) => {
  const k = e.key;
  if ((k === 'b' || k === 'B') && keyBlow) { keyBlow = false; const c = cheats(); if (c) c.blowEnd(); }
  if (k === 'ArrowLeft' || k === 'ArrowRight') cam.spin = 0;
  if (k === 'ArrowUp' || k === 'ArrowDown') cam.tilt = 0;
});
window.addEventListener('blur', () => { cam.spin = cam.tilt = 0; if (keyBlow) { keyBlow = false; const c = cheats(); if (c) c.blowEnd(); } });

// ---------------------------------------------------------------- views: standing, from above, lying on the floor, the whole floor
const unit = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
const VIEWS = [['home', '站着看', '1'], ['top', '俯视', '2'], ['low', '趴下瞄', '3'], ['all', '看全场', '4']];
function view(kind) {
  if (!mode) return;
  const A = mode.area ? mode.area() : { c: [0, 2], r: 14 };
  const H = game.home || cam.state;
  const tanV = Math.tan(cam.baseFov * Math.PI / 360);
  if (kind === 'home') cam.set({ ...H, yaw: mode.homeYaw ? mode.homeYaw() : H.yaw }, 0.8);
  else if (kind === 'top') cam.set({ t: A.c, yaw: H.yaw, pitch: deg(89), dist: A.r / tanV * 1.05, lift: 0 }, 0.8);
  else if (kind === 'all') cam.set({ t: A.c, yaw: H.yaw, pitch: deg(55), dist: A.r / tanV * 1.5, lift: 0 }, 0.8);
  else if (kind === 'low') {
    // behind your marble, low, looking where it would go
    const b = aim.ball || (mode.marked && mode.marked()) || phys.balls.find((x) => x.active && mode.canShoot(x)) || phys.balls.find((x) => x.active);
    if (!b) return;
    let dir = aim.dir;
    if (!dir) { const L = mode.lookAt ? mode.lookAt(b) : A.c; dir = unit(L[0] - b.x, L[1] - b.y); }
    // the camera 7 behind the marble and 4 up: the marble sits low in the picture, the way ahead above it
    cam.set({ t: [b.x + dir[0] * 7.2, b.y + dir[1] * 7.2], yaw: Math.atan2(-dir[1], -dir[0]), pitch: deg(16), dist: 14.8, lift: 0 }, 0.8);
  }
  sound.tap(0.2);
  markView(kind);
}
function markView(kind) { for (const b of document.querySelectorAll('#views button[data-v]')) b.classList.toggle('on', b.dataset.v === kind); }
{
  const el = $('views');
  for (const [k, label, key] of VIEWS) {
    const b = document.createElement('button'); b.dataset.v = k; b.innerHTML = `${label}<small>${key}</small>`;
    b.onclick = () => { sound.start(); view(k); };
    el.appendChild(b);
  }
  const help = document.createElement('button'); help.textContent = '怎么转'; help.className = 'help';
  help.onclick = () => { sound.start(); sound.tap(); $('camhelp').style.display = $('camhelp').style.display === 'none' ? '' : 'none'; };
  el.appendChild(help);
  const qb = document.createElement('button'); qb.id = 'qbtn';
  qb.onclick = () => { sound.start(); sound.tap(); setQuality((quality + 1) % QUALITY.length); };
  el.appendChild(qb);
  const pb = document.createElement('button'); pb.innerHTML = '纯享<small>F</small>';
  pb.title = '全屏，只留画面；再按 F 或 Esc 退出';
  pb.onclick = () => { sound.start(); togglePure(); };
  el.appendChild(pb);
  showQuality();
}
function showQuality() {
  const qb = $('qbtn'); if (!qb) return;
  const w = Math.round(window.innerWidth * renderer.getPixelRatio()), h = Math.round(window.innerHeight * renderer.getPixelRatio());
  qb.innerHTML = `画质<small>${QUALITY[quality][0]}</small>`;
  qb.title = `点一下换画质：流畅、标准、高清、超清。现在画 ${w}×${h} 像素`;
}
function setQuality(k) {
  quality = k;
  try { localStorage.setItem('afternoon-marbles-quality', String(k)); } catch (e) { /* private browsing */ }
  resize(); showQuality();
  game.toast(`画质：${QUALITY[k][0]}`, 1200);
}
// 纯享: the whole screen for the picture, nothing else; F, the button or Esc leaves it
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
function togglePure(on = !document.body.classList.contains('pure')) {
  document.body.classList.toggle('pure', on);
  const root = document.documentElement;
  if (on && !fsEl()) { const r = root.requestFullscreen || root.webkitRequestFullscreen; if (r) Promise.resolve(r.call(root)).catch(() => {}); }
  if (!on && fsEl()) { const x = document.exitFullscreen || document.webkitExitFullscreen; if (x) Promise.resolve(x.call(document)).catch(() => {}); }
  if (on) game.toast('纯享：按 F 或 Esc 回来', 1600);
  setTimeout(() => { resize(); showQuality(); }, 60);
}
$('unpure').onclick = () => togglePure(false);
for (const ev of ['fullscreenchange', 'webkitfullscreenchange'])
  document.addEventListener(ev, () => { if (!fsEl() && document.body.classList.contains('pure')) togglePure(false); else { resize(); showQuality(); } });

// ---------------------------------------------------------------- menus
const MODES = { free: FreeMode, ring: RingMode, tiger: TigerMode };
let mode = null, modeName = null, foeId = Q.get('foe') || 'deskmate', duo = !!Q.get('duo');
function setMode(name, opts = {}) {
  if (mode && mode.stop) mode.stop();
  for (const tw of tweens) tw.res();
  tweens.length = 0;
  aim.ball = null; aim.ai = false; aim.dir = null;
  if (press.id !== null) press.kind = 'none';
  keyBlow = false; sound.breath(false);
  game.clearMarbles();
  chalk.clear();
  fx.clear();
  viz.hide(); viz.follow(null);
  game.score(''); game.say('', ''); game.hint(''); game.rule(''); game.home = null;
  modeName = name;
  mode = new MODES[name](game, { foe: foeId, duo, ...opts });
  for (const b of document.querySelectorAll('#modes button')) b.classList.toggle('on', b.dataset.mode === name);
  game.mode = mode;
  renderWho();
  mode.start();
  chalk.commit();
}
game.setMode = setMode;
game.restart = () => setMode(modeName);
// who you play with: a classmate (four of them, from shaky to steady), or two people at one mouse
function renderWho() {
  const m = mode && mode.match, who = $('who');
  who.style.display = m ? '' : 'none';
  who.innerHTML = '';
  for (const [k, label] of [[false, '跟同学玩'], [true, '两个人玩']]) {
    const b = document.createElement('button'); b.textContent = label; b.classList.toggle('on', duo === k);
    b.onclick = () => { sound.start(); sound.tap(); if (duo !== k) { duo = k; setMode(modeName); } };
    who.appendChild(b);
  }
  $('foes').style.display = m && !duo ? '' : 'none';
  $('duo').style.display = m && duo ? '' : 'none';
  renderFoes();
  if (duo) renderDuo();
}
function renderFoes() {
  const el = $('foes'); el.innerHTML = '';
  for (const f of FOES) {
    const b = document.createElement('button');
    b.textContent = f.name + (pouch.beaten(f.id) ? ' ✓' : '');
    b.title = f.blurb;
    b.classList.toggle('on', f.id === foeId);
    b.onclick = () => { sound.start(); sound.tap(); foeId = f.id; setMode(modeName); };
    el.appendChild(b);
  }
}
game.renderFoes = renderFoes;
// two people: click a name to change it, click a marble to change shooter
const DUO_SHOOTERS = ['shooter', 'bluehrt', 'big', 'rainbow', 'steel', 'glow'];
function renderDuo() {
  const el = $('duo'), D = pouch.duo; el.innerHTML = '';
  D.names.forEach((nm, k) => {
    const sw = swatch(D.kinds[k], 18); sw.title = '点一下换打手'; sw.classList.add('pick');
    sw.onclick = () => {
      const list = DUO_SHOOTERS.filter((s) => s === 'shooter' || s === 'bluehrt' || pouch.has(s));
      D.kinds[k] = list[(list.indexOf(D.kinds[k]) + 1) % list.length]; pouch.save(); sound.tap(); setMode(modeName);
    };
    const n = document.createElement('span'); n.textContent = nm; n.contentEditable = 'true'; n.className = 'nm'; n.title = '点一下改名字';
    n.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); n.blur(); } };
    n.onblur = () => {
      const v = n.textContent.trim().slice(0, 6) || (k ? '乙' : '甲');
      n.textContent = v; D.names[k] = v; pouch.save();
      if (mode && mode.duo) { mode.players[k].name = v; mode.board(); }
    };
    const pl = document.createElement('span'); pl.className = 'who'; pl.append(sw, n);
    el.appendChild(pl);
    if (k === 0) { const vs = document.createElement('span'); vs.className = 'vs'; vs.textContent = '对'; el.appendChild(vs); }
  });
  const reset = document.createElement('button'); reset.textContent = '比分清零';
  reset.onclick = () => { sound.tap(); D.wins = [0, 0]; D.games = 0; pouch.save(); if (mode && mode.duo) mode.board(); };
  el.appendChild(reset);
}
const modesEl = $('modes');
for (const [k, label] of [['free', '随便弹'], ['ring', '出圈'], ['tiger', '老虎洞']]) {
  const b = document.createElement('button'); b.textContent = label; b.dataset.mode = k;
  b.onclick = () => { sound.start(); sound.tap(); setMode(k); };
  modesEl.appendChild(b);
}
$('fold').onclick = (e) => {
  const bd = $('board'); bd.classList.toggle('small');
  e.target.textContent = bd.classList.contains('small') ? '展开' : '收起';
};
if (window.innerWidth <= 600) { $('board').classList.add('small'); $('fold').textContent = '展开'; }   // phones: the floor first
$('mute').onclick = (e) => { sound.start(); sound.setOn(!sound.on); e.target.textContent = sound.on ? '声音：开' : '声音：关'; };

// the bag of marbles
function renderPouch() {
  const bar = $('pouchbar'); bar.innerHTML = '';
  const t = document.createElement('span'); t.textContent = `弹珠袋 ${pouch.total} 颗 · 打手 `; bar.appendChild(t);
  bar.appendChild(swatch(pouch.shooter, 16));
  const n = document.createElement('span'); n.textContent = ` ${KINDS[pouch.shooter].name}`; bar.appendChild(n);
  const sheet = $('sheet');
  if (sheet.style.display === 'none') return;
  sheet.innerHTML = '';
  const h = document.createElement('h2'); h.textContent = `弹珠袋 · 集了 ${pouch.kinds} / ${ORDINARY.length} 种`; sheet.appendChild(h);
  const grid = document.createElement('div'); grid.className = 'grid';
  for (const k of ORDINARY) {
    const c = pouch.d.counts[k] || 0;
    const cell = document.createElement('div'); cell.className = 'cell' + (c ? '' : ' dim');
    cell.title = KINDS[k].name;
    cell.appendChild(swatch(k, 26));
    const l = document.createElement('div'); l.className = 'nm'; l.textContent = KINDS[k].name; cell.appendChild(l);
    const n = document.createElement('small'); n.textContent = c ? `×${c}` : '还没有'; cell.appendChild(n);
    grid.appendChild(cell);
  }
  sheet.appendChild(grid);
  const h2 = document.createElement('h2'); h2.textContent = '打手（点一下换上）'; sheet.appendChild(h2);
  const g2 = document.createElement('div'); g2.className = 'grid';
  const giver = Object.fromEntries(FOES.filter((f) => f.gift).map((f) => [f.gift, f.name]));
  for (const k of ['shooter', 'big', 'rainbow', 'steel', 'glow']) {
    const own = pouch.has(k);
    const cell = document.createElement('div'); cell.className = 'cell' + (own ? '' : ' dim') + (pouch.shooter === k ? ' on' : '');
    cell.appendChild(swatch(k, 26));
    const l = document.createElement('div'); l.textContent = own ? KINDS[k].name : `赢${giver[k]}得`; cell.appendChild(l);
    if (own) cell.onclick = () => { sound.tap(); pouch.shooter = k; renderPouch(); if (mode && mode.match) game.toast('下一局换上'); };
    g2.appendChild(cell);
  }
  sheet.appendChild(g2);
  const note = document.createElement('p');
  note.textContent = '猫眼、彩色玻璃常见，星空、镭射、奶白旋纹难得：赢同学、去小卖部都可能碰上。大炮又大又重，撞得狠；钢珠小而沉，最难挡。出圈每局各押六颗，赢的人把圈里剩下的也收走。两个人玩不押弹珠。';
  sheet.appendChild(note);
  const row = document.createElement('div'); row.className = 'row';
  if (pouch.total < 12) {
    const buy = document.createElement('button'); buy.textContent = '去小卖部买一袋';
    buy.onclick = () => { sound.collect(4); pouch.buy(10); renderPouch(); game.toast('五毛钱，十颗'); };
    row.appendChild(buy);
  }
  const close = document.createElement('button'); close.textContent = '收起来';
  close.onclick = () => { sound.tap(); sheet.style.display = 'none'; };
  row.appendChild(close);
  sheet.appendChild(row);
}
game.renderPouch = renderPouch;
$('pouchbar').onclick = () => { sound.start(); sound.tap(); const s = $('sheet'); s.style.display = s.style.display === 'none' ? '' : 'none'; renderPouch(); };
renderPouch();

const cam0 = room.info.camera;
cam.lookFrom(cam0.pos, cam0.target, 0);
setMode(Q.get('mode') || 'free');
window.game = game;
// test hooks: ?cam=px,py,pz,tx,ty,tz  and  ?shoot=angle,power,delay (the marble you may shoot)
if (Q.get('cam')) { const c = Q.get('cam').split(',').map(Number); setTimeout(() => game.flyTo([c[0], c[1], c[2]], [c[3], c[4], c[5]], 0.01), 1500); }
// ?view=top|low|all after 2.5 s
if (Q.get('view')) setTimeout(() => view(Q.get('view')), Number(Q.get('viewat') || 2.5) * 1000);
// ?aimshow=angle,power: hold an aim on the screen as if a finger were pulling;  ?pouch=1 opens the bag;  ?eye=1 with 天眼
if (Q.get('aimshow')) {
  const [ang, pw] = Q.get('aimshow').split(',').map(Number);
  setTimeout(() => {
    const b = phys.balls.find((x) => x.active && mode.canShoot(x));
    if (!b) return;
    if (Q.get('eye') && cheats()) cheats().toggleEye();
    const a = ang * Math.PI / 180, back = 2 + 6 * pw;
    aim.ball = b; aim.dir = [Math.cos(a), Math.sin(a)]; aim.power = pw; aim.to = [b.x - Math.cos(a) * back, b.y - Math.sin(a) * back];
  }, Number(Q.get('aimat') || 2.5) * 1000);
}
if (Q.get('pouch')) { $('sheet').style.display = ''; renderPouch(); }
if (Q.get('pure')) togglePure(true);                    // ?pure=1: the clean picture (no full screen without a key press)
// ?switch=tiger:3 changes the mode after so many seconds
if (Q.get('switch')) { const [m, t] = Q.get('switch').split(':'); setTimeout(() => setMode(m), Number(t) * 1000); }
// ?call=pour:3;stomp:5 calls a method of the mode (or cheat:stomp of the cheats) after so many seconds
if (Q.get('call')) for (const c of Q.get('call').split(';')) {
  const [f, t] = c.split(':');
  setTimeout(() => {
    if (f.startsWith('cheat.')) { const ch = cheats(); const k = f.slice(6); if (ch) { if (Q.get('away')) ch.state = 'away'; ch[k] && ch[k](); } }
    else if (f.startsWith('view.')) view(f.slice(5));
    else if (f.startsWith('quality.')) setQuality(Number(f.slice(8)));
    else if (mode[f]) mode[f]();
  }, Number(t) * 1000);
}
if (Q.get('shoot')) {
  const [ang, pw, delay] = Q.get('shoot').split(',').map(Number);
  setTimeout(() => {
    const b = phys.balls.find((x) => x.active && mode.canShoot(x));
    if (b) game.shoot(b, [Math.cos(ang * Math.PI / 180), Math.sin(ang * Math.PI / 180)], pw);
  }, (delay || 2) * 1000);
}

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
let restFor = 0, wasMoving = false, frameNo = 0, movingFor = 0;
const frame = (fixed) => {
  const dtReal = fixed || Math.min(clock.getDelta(), 1 / 30);
  frameNo++;
  clockT += dtReal;
  for (const tw of tweens.slice()) {
    tw.t = Math.min(tw.T, tw.t + dtReal); tw.fn(tw.t / tw.T);
    if (tw.t >= tw.T) { tweens.splice(tweens.indexOf(tw), 1); tw.res(); }
  }
  fx.unshake();
  cam.update(dtReal);
  // the pivot shows while you turn the view
  const dr = cam.drag;
  pivotDot.visible = !!(dr && dr.moved && dr.kind === 'turn');
  pivotCircle.visible = pivotDot.visible && dr.axis === 'yaw';
  if (pivotDot.visible) {
    const s = Math.max(0.6, cam.dist * 0.03);
    pivotDot.position.set(cam.t[0], 0.04, -cam.t[1]); pivotDot.scale.setScalar(s);
    pivotCircle.position.set(cam.t[0], 0.04, -cam.t[1]); pivotCircle.scale.setScalar(cam.dist * 0.28);
  }
  // slow motion and the short stop on a hard hit
  if (slowT > 0) { slowT -= dtReal; slowF += (slowTo - slowF) * Math.min(1, dtReal * 10); }
  else slowF += (1 - slowF) * Math.min(1, dtReal * 4);
  let ts = (game.timeScale || 1) * slowF;
  if (stopT > 0) { stopT -= dtReal; ts = 0; }
  const dt = dtReal * ts;
  if (dt > 0) phys.step(dt);
  for (const e of phys.events) {
    const [sx] = game.screenOf(e.x, e.y, 0.5);
    const pan = Math.max(-1, Math.min(1, sx / window.innerWidth * 2 - 1));
    if (e.type === 'ball') {
      sound.click(e.j / Math.sqrt(e.a.m * e.b.m) * 1.2 + e.v * 0.3, Math.max(e.a.r, e.b.r), pan);
      if (e.v > 3.5) fx.glint(e.x, e.y, e.z, 0.5 + Math.min(1.6, e.v * 0.07));
      if (e.v > 7) fx.shake(0.015 + Math.min(0.12, e.v * 0.005));
      if (e.v > 10) game.hitStop(0.035 + Math.min(0.045, (e.v - 10) * 0.004));
      if (e.v > 6 && touched && navigator.vibrate) navigator.vibrate(Math.min(35, 8 + e.v));
    } else if (e.type === 'wall') sound.wall(e.v * 2, pan);
    else if (e.type === 'floor') { sound.click(e.v * 0.5, e.a.r, pan); sound.thud(e.v * 0.6, pan); }
    else if (e.type === 'hole') sound.drop(Math.min(1, 0.4 + e.v * 0.1));
    else if (e.type === 'segment') sound.click(e.v * 0.6, 1.6, pan);
    mode.onEvent && mode.onEvent(e);
  }
  phys.events.length = 0;
  const moving = phys.moving;
  movingFor = moving ? movingFor + dtReal : 0;
  if (movingFor > 25 && mode.match) {                   // a safety net: stop everything rather than wait forever
    for (const b of phys.balls) { b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; b.z = 0; b.trapped = null; }
    movingFor = 0;
  }
  if (moving) { restFor = 0; wasMoving = true; } else if (wasMoving) {
    restFor += dtReal;
    if (restFor > 0.3) { wasMoving = false; mode.onRest && mode.onRest(); }
  }
  mode.update && mode.update(dt, dtReal);
  const c = cheats();
  if (c) c.update(dtReal);
  for (const v of views) v.update(v.flight ? dtReal : dt, room.sunAt, 2.2);
  updateAim(dtReal);
  viz.updateTrail(dtReal);
  room.updateDust(dtReal);
  fx.update(dtReal);
  grade.uniforms.time.value += dtReal;
  if (!skip || frameNo % skip === 0) composer.render(dtReal);
};
// test hook: ?tick=1 drives the loop from a timer at a fixed step (headless browsers run few animation frames);
// ?skip=k draws only every k-th frame
const skip = Number(Q.get('skip') || 0);
if (Q.get('tick')) {
  const show = (m) => { const el = document.createElement('pre'); el.style.cssText = 'position:fixed;right:8px;bottom:8px;max-width:60%;font:12px monospace;color:#fff;background:#a00c;padding:6px;white-space:pre-wrap;z-index:9'; el.textContent = m; document.body.appendChild(el); };
  let errs = 0;
  const logs = [], logEl = document.createElement('pre');
  logEl.id = 'testlog'; logEl.style.cssText = 'position:fixed;right:8px;top:8px;font:12px monospace;color:#fff;background:#0008;padding:6px;z-index:9;max-width:42%;white-space:pre-wrap';
  if (!Q.get('nolog')) document.body.appendChild(logEl);
  game.log = (m) => { logs.push(m); logEl.textContent = logs.slice(-22).join('\n'); };
  const snap = document.createElement('img');
  snap.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none';
  document.body.insertBefore(snap, document.getElementById('pops'));
  setInterval(() => {
    try { frame(1 / 60); } catch (e) { if (errs++ < 1) show(String(e.stack)); }
    if (frameNo % 30 === 0) snap.src = renderer.domElement.toDataURL('image/jpeg', 0.92);
  }, 16);
}
else renderer.setAnimationLoop(() => frame());
