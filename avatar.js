import * as THREE from "three";

/* =========================================================
   MORE AVATAR: THE LAST AIRBENDER NODS
   - a fluffy six-legged sky bison that drifts past the moon now and then
   - paper lanterns floating up from behind the hills
   - the four elements: type "water", "earth", "fire" or "air" to bend the
     scene; bend all four and you get a finale
   All drawn in code in the painted style of the rest of the scene.
   ========================================================= */

const CIRCLE = new THREE.CircleGeometry(1, 28);

/* ---------- sky bison (silhouette facing left) ---------- */
function makeBison() {
  const g = new THREE.Group();
  const D = new THREE.MeshBasicMaterial({ color: 0x16153a });
  const L = new THREE.MeshBasicMaterial({ color: 0x3d3676 });
  const blob = (x, y, rx, ry, z = 0) => {
    const rim = new THREE.Mesh(CIRCLE, L);
    rim.scale.set(rx, ry, 1); rim.position.set(x + 0.0016, y + 0.0016, z - 0.001);
    const m = new THREE.Mesh(CIRCLE, D);
    m.scale.set(rx, ry, 1); m.position.set(x, y, z);
    g.add(rim, m);
  };
  // big fluffy body
  blob(0, 0, 0.046, 0.022);
  for (let i = 0; i < 7; i++) blob(-0.036 + i * 0.012, 0.014 + Math.sin(i * 1.7) * 0.003, 0.011, 0.009);
  // head with a little flat nose
  blob(-0.05, 0.002, 0.017, 0.015);
  blob(-0.063, -0.003, 0.008, 0.006);
  // horns
  for (const dy of [0.012, 0.009]) {
    const horn = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.0028), D);
    horn.position.set(-0.044, dy + 0.004, 0.001);
    horn.rotation.z = -0.6;
    g.add(horn);
  }
  // six stubby legs
  const legs = [];
  for (let i = 0; i < 6; i++) {
    const leg = new THREE.Mesh(CIRCLE, D);
    leg.scale.set(0.005, 0.008, 1);
    leg.position.set(-0.03 + (i % 3) * 0.026 + (i > 2 ? 0.006 : 0), -0.02, i > 2 ? -0.002 : 0.001);
    g.add(leg);
    legs.push(leg);
  }
  // wide flat tail that slowly paddles the air
  const tail = new THREE.Group();
  const t = new THREE.Mesh(CIRCLE, D);
  t.scale.set(0.022, 0.006, 1);
  t.position.x = 0.02;
  tail.add(t);
  tail.position.set(0.042, 0.002, 0);
  g.add(tail);
  g.userData = { tail, legs };
  return g;
}

/* ---------- paper lanterns ---------- */
function makeLanterns(uniforms, count = 16) {
  const pos = new Float32Array(count * 3);
  const life = new Float32Array(count); // 0..1 visibility
  const seed = new Float32Array(count);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("aLife", new THREE.BufferAttribute(life, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aLife, aSeed; uniform float uPixelRatio, uTime;
      varying float vLife; varying float vFlick;
      void main() {
        vLife = aLife;
        vFlick = 0.85 + 0.15 * sin(uTime * (5.0 + aSeed) + aSeed * 10.0);
        gl_PointSize = 46.0 * uPixelRatio;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vLife; varying float vFlick;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        p.y = -p.y;
        // rounded paper body, a little wider at the top
        vec2 q = vec2(abs(p.x) * (1.0 + p.y * 0.6), p.y);
        float body = smoothstep(0.02, 0.0, max(q.x - 0.14, abs(q.y) - 0.19));
        float inner = smoothstep(0.15, 0.0, length(p - vec2(0.0, -0.06)));
        float halo = exp(-length(p) * 6.0) * 0.55;
        vec3 col = mix(vec3(1.0, 0.55, 0.25), vec3(1.0, 0.85, 0.55), inner);
        float a = (body * (0.55 + inner * 0.6) + halo) * vLife * vFlick;
        gl_FragColor = vec4(col * a, a);
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  const items = Array.from({ length: count }, (_, i) => ({ active: false, x: 0, y: 0, vy: 0, s: Math.random() * 10 }));
  items.forEach((it, i) => (seed[i] = it.s));
  return { points, items, pos, life, geo };
}

/* ---------- earthbending: a rock pillar that bursts out of the hill ---------- */
function makePillar() {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(-0.028, 0); s.lineTo(-0.024, 0.15); s.lineTo(-0.012, 0.175); s.lineTo(0.006, 0.168);
  s.lineTo(0.022, 0.18); s.lineTo(0.027, 0.14); s.lineTo(0.03, 0);
  const geo = new THREE.ShapeGeometry(s);
  const rim = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x433b7a }));
  rim.position.set(0.0025, 0.002, -0.001);
  const body = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x15143a }));
  // a few cracks
  const crackMat = new THREE.MeshBasicMaterial({ color: 0x2b2660 });
  [[-0.008, 0.06, 0.4], [0.01, 0.11, -0.5], [-0.014, 0.13, 0.2]].forEach(([x, y, r]) => {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(0.014, 0.0016), crackMat);
    c.position.set(x, y, 0.001); c.rotation.z = r;
    g.add(c);
  });
  g.add(rim, body);
  return g;
}

/* =========================================================
   Build everything. `env` gives access to the scene's layers and
   creatures so the elements can bend them.
   ========================================================= */
export function createAvatarExtras(env) {
  const { scene, sky, back, front, moon, uniforms, fireflies, pond, backHillY, frontHillY } = env;

  const bison = makeBison();
  bison.position.z = -8.5; // in front of the moon, behind the constellations
  bison.visible = false;
  scene.add(bison);

  const lanterns = makeLanterns(uniforms);
  lanterns.points.position.z = -6; // behind the far hill, so they rise from behind it
  scene.add(lanterns.points);

  const pillar = makePillar();
  pillar.position.z = -0.005; // just behind the front hill's edge
  front.add(pillar);

  let halfW = 1, mobile = false;
  let bisonT = -1, nextBison = 22; // first visit ~22s after loading
  let nextLanterns = 7;

  function launchLanterns(n = 5) {
    let launched = 0;
    lanterns.items.forEach((it) => {
      if (it.active || launched >= n) return;
      it.active = true; launched++;
      it.x = (Math.random() - 0.5) * 2 * halfW * 0.85;
      it.y = backHillY(it.x) - 0.05 - Math.random() * 0.08;
      it.vy = 0.012 + Math.random() * 0.01;
      it.t = 0;
    });
  }

  /* ---------- the four elements ---------- */
  const fx = { water: -1, earth: -1, fire: -1, air: -1 }; // seconds since triggered (-1 = idle)
  const used = new Set();
  const overlay = document.getElementById("element-fx");
  const glyph = document.getElementById("element-glyph");
  const finaleText = document.getElementById("element-finale");
  const GLYPHS = { water: "水", earth: "土", fire: "火", air: "氣" };

  function showGlyph(name) {
    glyph.textContent = GLYPHS[name];
    glyph.className = `element-glyph ${name}`;
    void glyph.offsetWidth;
    glyph.classList.add("show");
  }

  function trigger(name, { quiet = false } = {}) {
    fx[name] = 0;
    overlay.hidden = false;
    if (!quiet) showGlyph(name);
    if (name === "air") { overlay.classList.remove("wind"); void overlay.offsetWidth; overlay.classList.add("wind"); }
    if (name === "water") { pond.surge(); pond.spout(); }
    if (name === "earth") { const c = document.getElementById("sky"); c.classList.remove("quake"); void c.offsetWidth; c.classList.add("quake"); }
    used.add(name);
    if (used.size === 4 && !quiet) setTimeout(finale, 2600);
  }

  function finale() {
    used.clear();
    finaleText.classList.remove("show"); void finaleText.offsetWidth; finaleText.classList.add("show");
    ["water", "earth", "fire", "air"].forEach((n, i) => setTimeout(() => { showGlyph(n); trigger(n, { quiet: true }); }, 900 + i * 1100));
    const c = document.getElementById("sky");
    setTimeout(() => { c.classList.remove("avatar-state"); void c.offsetWidth; c.classList.add("avatar-state"); }, 5400);
  }

  // type an element's name anywhere
  let typed = "";
  window.addEventListener("keydown", (e) => {
    if (e.key.length !== 1 || env.isBlocked()) return;
    typed = (typed + e.key.toLowerCase()).slice(-5);
    for (const n of Object.keys(GLYPHS)) if (typed.endsWith(n)) { typed = ""; trigger(n); }
  });

  // envelope: rise over `a`, hold until `h`, fade by `e` (seconds)
  const env3 = (t, a, h, e) => (t < 0 ? 0 : t < a ? t / a : t < h ? 1 : t < e ? 1 - (t - h) / (e - h) : 0);

  return {
    trigger,
    layout(hw, isMobile) {
      halfW = hw; mobile = isMobile;
      bison.scale.setScalar(isMobile ? 1.0 : 1.6);
      const px = -0.05 * hw;
      pillar.userData.x = px;
      pillar.position.x = px;
      pillar.scale.setScalar(isMobile ? 0.7 : 1);
    },
    update(dt, t) {
      dt = Math.min(dt, 0.05);

      // sky bison: glides right-to-left past the moon, paddling its tail
      nextBison -= dt;
      if (bisonT < 0 && nextBison <= 0) { bisonT = 0; bison.visible = true; }
      if (bisonT >= 0) {
        bisonT += dt;
        const dur = 24, p = bisonT / dur;
        const startX = halfW + 0.15, endX = -halfW - 0.15;
        bison.position.x = startX + (endX - startX) * p;
        bison.position.y = moon.position.y + 0.015 + Math.sin(bisonT * 0.8) * 0.012 - (p - 0.5) * 0.04;
        bison.rotation.z = Math.sin(bisonT * 0.8 + 1) * 0.04;
        bison.userData.tail.rotation.z = Math.sin(bisonT * 2.2) * 0.35;
        bison.userData.legs.forEach((l, i) => (l.position.y = -0.02 + Math.sin(bisonT * 2 + i) * 0.0015));
        if (p >= 1) { bisonT = -1; bison.visible = false; nextBison = 70 + Math.random() * 50; }
      }

      // lanterns
      nextLanterns -= dt;
      if (nextLanterns <= 0) { launchLanterns(3 + Math.floor(Math.random() * 4)); nextLanterns = 30 + Math.random() * 30; }
      lanterns.items.forEach((it, i) => {
        if (!it.active) { lanterns.life[i] = 0; return; }
        it.t += dt;
        it.y += it.vy * dt;
        const x = it.x + Math.sin(it.t * 0.4 + it.s) * 0.02;
        lanterns.pos.set([x, it.y, 0], i * 3);
        lanterns.life[i] = Math.min(1, it.t / 3) * (1 - THREE.MathUtils.smoothstep(it.y, 0.9, 1.5));
        if (it.y > 1.5) it.active = false;
      });
      lanterns.geo.attributes.position.needsUpdate = true;
      lanterns.geo.attributes.aLife.needsUpdate = true;

      // elements
      for (const k of Object.keys(fx)) if (fx[k] >= 0) fx[k] += dt;
      uniforms.uWave.value = fx.water >= 0 && fx.water < 3.2 ? fx.water / 3.2 : -1;
      uniforms.uFire.value = env3(fx.fire, 0.8, 4.5, 5.8);
      uniforms.uGust.value = env3(fx.air, 0.5, 2.2, 3.6);
      fireflies.setEffects({ fire: uniforms.uFire.value, gust: uniforms.uGust.value, halfW });
      // earth: the pillar bursts up, holds, then sinks back
      const e = fx.earth;
      const rise = e < 0 ? 0 : e < 0.5 ? 1 - Math.pow(1 - e / 0.5, 3) : e < 3 ? 1 : Math.max(0, 1 - (e - 3) / 1.2);
      const base = frontHillY(pillar.position.x);
      pillar.position.y = base - 0.19 * (mobile ? 0.7 : 1) * (1 - rise) - 0.004;
      pillar.position.x = (pillar.userData.x || 0) + (e >= 0 && e < 0.6 ? Math.sin(e * 90) * 0.002 : 0);
      pillar.visible = rise > 0;
      for (const k of Object.keys(fx)) if (fx[k] > 7) fx[k] = -1;
      if (Object.values(fx).every((v) => v < 0)) overlay.hidden = true;
    },
  };
}
