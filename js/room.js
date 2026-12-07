// The classroom: baked walls and ceiling (linear light), aluminium windows, the sky outside, the terrazzo floor
// drawn by a shader (chips at any distance, chalk with grain, the window light that the marbles can shadow,
// and the baked light of the room), sunbeams with dust, and the sun that casts the marbles' shadows.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const lin = (c) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace);

export async function buildRoom({ scene, world, renderer, chalk }) {
  const info = await (await fetch('assets/room.json')).json();
  const R = info.room;
  // baked light, stored as sRGB-encoded fractions of a scale per map (room.json: tex_scale)
  const tl = new THREE.TextureLoader();
  const retry = async (f, n = 4) => { for (let k = 0; ; k++) { try { return await f(); } catch (e) { if (k >= n) throw e; await new Promise((r) => setTimeout(r, 400 * (k + 1))); } } };
  const loadPNG = (n) => retry(() => tl.loadAsync(`assets/tex/${n}.png`)).then((t) => { t.colorSpace = THREE.SRGBColorSpace; return t; });
  const [amb, back, right, front, left, ceiling] = await Promise.all(['ambient', 'back', 'right', 'front', 'left', 'ceiling'].map(loadPNG));
  const sunTex = await retry(() => new THREE.TextureLoader().loadAsync('assets/tex/sun.png'));
  sunTex.colorSpace = THREE.NoColorSpace;
  sunTex.anisotropy = 8;
  // the window light on the floor, also read on the CPU for the marbles' light spots (at most 1200 pixels wide,
  // which is plenty for a light spot and keeps the copy small)
  const sm = info.sun_map;
  const sunCanvas = document.createElement('canvas');
  const shrink = Math.min(1, 1200 / sunTex.image.width);
  sunCanvas.width = Math.round(sunTex.image.width * shrink); sunCanvas.height = Math.round(sunTex.image.height * shrink);
  const sctx = sunCanvas.getContext('2d', { willReadFrequently: true });
  sctx.drawImage(sunTex.image, 0, 0, sunCanvas.width, sunCanvas.height);
  const sunData = sctx.getImageData(0, 0, sunCanvas.width, sunCanvas.height).data;
  const sunAt = (x, y) => {
    const u = (x - sm.x0) / (sm.x1 - sm.x0), v = 1 - (y - sm.y0) / (sm.y1 - sm.y0);
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return 0;
    const i = (Math.floor(v * sunCanvas.height) * sunCanvas.width + Math.floor(u * sunCanvas.width)) * 4;
    return (sunData[i] + sunData[i + 1] + sunData[i + 2]) / 765;
  };

  // walls, ceiling and windows
  const gltf = await retry(() => new GLTFLoader().loadAsync('assets/room.glb'));
  const bakes = { back, right, front, left, ceiling };
  const mats = {
    left_out: new THREE.MeshStandardMaterial({ color: 0x8c877d, roughness: 0.9 }),
    reveal: new THREE.MeshStandardMaterial({ color: lin(info.wall_white), roughness: 0.9 }),
    sills: new THREE.MeshStandardMaterial({ color: lin(info.sill_color), roughness: 0.32 }),
    frames: new THREE.MeshStandardMaterial({ color: lin(info.alu_color), metalness: 1.0, roughness: 0.3 }),
    locks: new THREE.MeshStandardMaterial({ color: 0x9c988f, metalness: 1.0, roughness: 0.25 }),
    gaskets: new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.6 }),
    glass: new THREE.MeshPhysicalMaterial({ color: lin(info.glass_tint), metalness: 0, roughness: 0.02, transmission: 1, thickness: 0.02, ior: 1.52, side: THREE.DoubleSide }),
  };
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    if (bakes[o.name]) {
      const t = bakes[o.name];
      t.flipY = false;                                                          // glTF texture coordinates
      const k = info.tex_scale[o.name];
      o.material = new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(k, k, k), side: THREE.DoubleSide });
    } else o.material = mats[o.name] || mats.left_out;
  });
  world.add(gltf.scene);

  // the sky outside the windows
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { low: { value: lin(info.sky_low) }, high: { value: lin(info.sky_high) }, z0: { value: info.sky_z[0] }, z1: { value: info.sky_z[1] } },
    vertexShader: 'varying float vZ; void main() { vZ = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 low, high; uniform float z0, z1; varying float vZ; void main() { gl_FragColor = vec4(mix(low, high, smoothstep(z0, z1, vZ)), 1.0); }',
    side: THREE.DoubleSide, fog: false,
  });
  const skyGeo = new THREE.PlaneGeometry(600, 200); skyGeo.rotateY(Math.PI / 2); skyGeo.translate(-R.xl - 12, 60, 0);
  world.add(new THREE.Mesh(skyGeo, skyMat));

  // the floor
  const chips = info.tz_chips;
  const tot = chips.reduce((s, c) => s + c[0], 0);
  let acc = 0;
  const edges = chips.map((c) => (acc += c[0] / tot));
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.34, metalness: 0, envMapIntensity: 0.55 });
  const U = {
    chalkTex: { value: chalk.texture }, chalkRect: { value: new THREE.Vector4(chalk.x0, chalk.x1, chalk.y0, chalk.y1) },
    sunTex: { value: sunTex }, sunRect: { value: new THREE.Vector4(sm.x0, sm.x1, sm.y0, sm.y1) },
    ambTex: { value: amb }, ambScale: { value: info.tex_scale.ambient }, roomRect: { value: new THREE.Vector4(-R.xl, R.xr, -R.yf, R.yb) },
    tzMatrix: { value: lin(info.tz_matrix) }, tzScale: { value: info.tz_scale }, tzFill: { value: info.tz_fill },
    tzCols: { value: chips.map((c) => lin(c[1])) }, tzEdges: { value: edges },
    chalkWhite: { value: lin(info.chalk_color) }, chalkRed: { value: lin(info.chalk_red) },
    debug: { value: Number(new URLSearchParams(location.search).get('debug') || 0) },
    holes: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) }, nHoles: { value: 0 },
    sunH: { value: new THREE.Vector2(info.sun[0], info.sun[1]).normalize() },
  };
  floorMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFloor;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloor = vec2(position.x, -position.z);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vFloor;
      uniform sampler2D chalkTex, sunTex, ambTex;
      uniform vec4 chalkRect, sunRect, roomRect;
      uniform vec3 tzMatrix, tzCols[6], chalkWhite, chalkRed;
      uniform float tzEdges[6], tzScale, tzFill, debug, ambScale, nHoles;
      uniform vec4 holes[6];
      uniform vec2 sunH;
      vec2 hash2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
      float hash1(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 15731.743); }
      // Voronoi: distance to the cell's edge and the cell's id
      vec2 cellOf(vec2 x, out vec2 id) {
        vec2 n = floor(x), f = fract(x), mg, mr; float md = 8.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec2 g = vec2(float(i), float(j)), o = hash2(n + g), r = g + o - f; float d = dot(r, r);
          if (d < md) { md = d; mr = r; mg = g; }
        }
        float ed = 8.0;
        for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
          vec2 g = mg + vec2(float(i), float(j)), o = hash2(n + g), r = g + o - f;
          if (dot(mr - r, mr - r) > 1e-5) ed = min(ed, dot(0.5 * (mr + r), normalize(r - mr)));
        }
        id = n + mg;
        return vec2(sqrt(md), ed);
      }
      vec3 chipColour(float u) {
        vec3 c = tzCols[5];
        for (int k = 4; k >= 0; k--) if (u < tzEdges[k]) c = tzCols[k];
        return c;
      }
      vec3 paletteMean() { vec3 m = vec3(0.0); float prev = 0.0; for (int k = 0; k < 6; k++) { m += tzCols[k] * (tzEdges[k] - prev); prev = tzEdges[k]; } return m; }
      vec3 terrazzo(vec2 p) {
        vec3 mean = mix(tzMatrix, paletteMean(), 0.55);
        vec2 sp = p * 140.0;
        float spx = length(fwidth(sp));
        vec3 col = tzMatrix * mix(0.94 + 0.12 * hash1(floor(sp)), 1.0, smoothstep(0.7, 1.6, spx));   // cement with fine sand
        for (int layer = 0; layer < 2; layer++) {
          float sc = layer == 0 ? tzScale : tzScale * 2.7;
          float fill = layer == 0 ? tzFill : tzFill * 0.8;
          vec2 q = p * sc + float(layer) * vec2(3.1, 5.3);
          float px = length(fwidth(q));                                      // cell size against the pixel
          vec2 id; vec2 v = cellOf(q, id);
          vec2 h = hash2(id + 17.0 * float(layer));
          float gap = 0.05 + 0.16 * h.y;
          float isChip = step(h.x, fill) * smoothstep(gap - px * 0.35, gap + px * 0.35, v.y);
          vec3 cc = chipColour(fract(h.x * 7.13 + h.y * 3.7));
          col = mix(col, cc, isChip);
          col = mix(col, mean, smoothstep(0.9, 2.2, px));                    // far away: the average colour
        }
        return col;
      }
      float chalkCover(float d, vec2 p) {
        vec2 q = p * 160.0;
        float px = length(fwidth(q));
        float t = hash1(floor(q));
        float noise = hash1(floor(p * 40.0)) * 0.5 + 0.5 * hash1(floor(p * 13.0));
        float g = d * 0.82 * (0.75 + 0.5 * noise);
        float c = smoothstep(t - 0.06, t + 0.06, g);
        return mix(c, clamp(g, 0.0, 1.0), smoothstep(0.6, 1.6, px));
      }
    `).replace('#include <map_fragment>', `#include <map_fragment>
      vec3 tz = terrazzo(vFloor);
      vec2 cu = (vFloor - chalkRect.xz) / (chalkRect.yw - chalkRect.xz);
      vec4 ch = (cu.x > 0.0 && cu.x < 1.0 && cu.y > 0.0 && cu.y < 1.0) ? texture2D(chalkTex, cu) : vec4(0.0);
      float cw = chalkCover(ch.r, vFloor), cr = chalkCover(ch.g, vFloor + 7.7);
      tz = mix(tz, chalkWhite, cw);
      tz = mix(tz, chalkRed, cr);
      // holes dug in the floor: darker toward the bottom, a worn rim, the wall nearest the sun in shadow
      float holeSun = 1.0;
      for (int k = 0; k < 6; k++) {
        if (float(k) >= nHoles) break;
        vec4 hh = holes[k];
        vec2 q = vFloor - hh.xy; float d = length(q), R = hh.z;
        float px = max(fwidth(d), 1e-4);
        float inside = 1.0 - smoothstep(R - px, R + px, d);
        float rim = exp(-pow((d - R - 0.05) / 0.07, 2.0));
        tz = mix(tz, tz * 1.18 + 0.015, rim * 0.6);
        if (inside > 0.0) {
          // a dark bottom and a steep wall; the wall away from the window faces the sun and catches it
          float u = d / R, side = dot(q / max(d, 1e-4), sunH);
          float wall = smoothstep(0.5, 0.97, u);
          vec3 pit = mix(vec3(0.045, 0.042, 0.038), tzMatrix * mix(0.3, 0.85, smoothstep(0.3, -0.8, side)), wall);
          tz = mix(tz, pit, inside);
          holeSun = min(holeSun, mix(1.0, smoothstep(0.15, -0.65, side) * wall, inside));
          cw *= 1.0 - inside; cr *= 1.0 - inside;
        }
      }
      diffuseColor.rgb = tz;
      float chalkAmount = max(cw, cr);
      vec2 su = (vFloor - sunRect.xz) / (sunRect.yw - sunRect.xz);
      vec3 sunMask = texture2D(sunTex, su).rgb * holeSun;
      vec2 au = (vFloor - roomRect.xz) / (roomRect.yw - roomRect.xz);
      vec3 ambient = texture2D(ambTex, au).rgb * ambScale;
      if (debug > 0.5) { diffuseColor.rgb = debug < 1.5 ? sunMask : ambient * 3.0; }
    `).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, chalkAmount);')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );',
        'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= sunMask;'))
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nirradiance += PI * ambient;\niblIrradiance *= 0.0;');
  };
  const floorGeo = new THREE.PlaneGeometry(R.xl + R.xr, R.yf + R.yb);
  floorGeo.rotateX(-Math.PI / 2);
  floorGeo.translate((R.xr - R.xl) / 2, 0, -(R.yb - R.yf) / 2);
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = true;
  world.add(floor);

  // the sun: lights the floor through the window mask, the marbles and the frames; casts the marbles' shadows
  const sd = info.sun;                                          // toward the sun, floor axes
  const sunDirLocal = new THREE.Vector3(sd[0], sd[2], -sd[1]).normalize();
  const sun = new THREE.DirectionalLight(lin(info.sun_color), info.sun_strength);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 3;
  const sc = sun.shadow.camera;
  sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 160;
  world.add(sun); world.add(sun.target);
  const sunTravel = { x: -sd[0] / Math.hypot(sd[0], sd[1]), y: -sd[1] / Math.hypot(sd[0], sd[1]), slope: sd[2] / Math.hypot(sd[0], sd[1]) };
  const aimSun = (cx, cy) => {                                  // keep the shadow map over the play area
    sun.target.position.set(cx, 0, -cy);
    sun.position.copy(sun.target.position).addScaledVector(sunDirLocal, 80);
  };
  aimSun(4, 4);

  // sunbeams and the dust in them
  const travel = sunDirLocal.clone().negate();
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { color: { value: lin(info.sun_color) }, strength: { value: 0.016 }, travel: { value: travel.clone().multiply(world.scale) } },
    vertexShader: 'attribute float along; varying float vAlong; varying vec3 vWorld; void main() { vAlong = along; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 color; uniform float strength; uniform vec3 travel; varying float vAlong; varying vec3 vWorld;
      void main() { vec3 view = normalize(vWorld - cameraPosition); float g = 0.5, c = dot(view, -normalize(travel));
        float ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) / 3.0;
        gl_FragColor = vec4(color * strength * ph * exp(-3.0 * vAlong), 1.0); }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const pos = [], along = [], idx = [];
  for (const [y0, y1, z0, z1] of info.panes) {
    const ring = [[y0, z0], [y1, z0], [y1, z1], [y0, z1]].map(([y, z]) => new THREE.Vector3(-R.xl, z, -y));
    const base = pos.length / 3;
    for (const p of ring) { pos.push(p.x, p.y, p.z); along.push(0); }
    for (const p of ring) { const q = p.clone().addScaledVector(travel, 70); pos.push(q.x, q.y, q.z); along.push(1); }
    for (let k = 0; k < 4; k++) { const a = base + k, b = base + (k + 1) % 4; idx.push(a, b, b + 4, a, b + 4, a + 4); }
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  bg.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  bg.setIndex(idx);
  const beams = new THREE.Mesh(bg, beamMat);
  beams.renderOrder = 10;
  world.add(beams);
  // dust: specks drifting in the room, bright only where the sun passes
  const N = 900, dp = new Float32Array(N * 3), dl = new Float32Array(N), seeds = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    dp[3 * i] = -R.xl + Math.random() * 40; dp[3 * i + 1] = 0.5 + Math.random() * 16; dp[3 * i + 2] = -(-20 + Math.random() * 60);
    seeds[i] = Math.random() * 100;
  }
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  dg.setAttribute('lit', new THREE.BufferAttribute(dl, 1));
  const dustMat = new THREE.ShaderMaterial({
    uniforms: { color: { value: lin(info.sun_color) }, px: { value: renderer.getPixelRatio() } },
    vertexShader: 'attribute float lit; varying float vLit; uniform float px; void main() { vLit = lit; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = px * 70.0 / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 color; varying float vLit; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float a = exp(-dot(p, p) * 3.5); gl_FragColor = vec4(color * a * vLit * 0.9, 1.0); }',
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const dust = new THREE.Points(dg, dustMat);
  world.add(dust);
  const panes = info.panes;
  const litAt = (x, y, z) => {                                  // is the point in a sunbeam? (local axes)
    const fy = -z, s = (x + R.xl) / -sd[0];
    if (s <= 0) return 0;
    const qy = fy + s * sd[1], qz = y + s * sd[2];
    for (const p of panes) if (qy > p[0] && qy < p[1] && qz > p[2] && qz < p[3]) return 1;
    return 0;
  };
  let dustT = 0;
  const updateDust = (dt) => {
    dustT += dt;
    for (let i = 0; i < N; i++) {
      const s = seeds[i];
      dp[3 * i] += 0.05 * Math.sin(dustT * 0.13 + s) * dt;
      dp[3 * i + 1] += (0.03 * Math.sin(dustT * 0.11 + 1.7 * s) - 0.008) * dt;
      dp[3 * i + 2] += 0.05 * Math.cos(dustT * 0.09 + 2.3 * s) * dt;
      if (dp[3 * i + 1] < 0.3) dp[3 * i + 1] = 16;
      const target = litAt(dp[3 * i], dp[3 * i + 1], dp[3 * i + 2]) * (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(dustT * 0.7 + s)));
      dl[i] += (target - dl[i]) * Math.min(1, dt * 3);
    }
    dg.attributes.position.needsUpdate = true; dg.attributes.lit.needsUpdate = true;
  };

  // fog toward the haze of the afternoon
  scene.fog = new THREE.Fog(lin(info.haze), 18, 520);
  scene.background = lin(info.haze);

  // reflections: the room seen from its middle
  const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
  const cubeCam = new THREE.CubeCamera(0.1, 600, cubeRT);
  cubeCam.position.set(-4, 2, -6);
  scene.add(cubeCam);
  cubeCam.update(renderer, scene);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromCubemap(cubeRT.texture).texture;

  const setHoles = (list) => {                                    // [{x, y, R}], at most six
    U.nHoles.value = Math.min(6, list.length);
    list.slice(0, 6).forEach((h, k) => U.holes.value[k].set(h.x, h.y, h.R, 0));
  };
  return { info, floor, sun, sunAt, sunTravel, aimSun, updateDust, setHoles, uniforms: U };
}
