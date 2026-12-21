import * as THREE from "three";
import { APPA_OUTLINE } from "./appa-outline.js";

/* =========================================================
   MORE AVATAR: THE LAST AIRBENDER NODS
   - a fluffy six-legged sky bison that drifts past the moon now and then
   - paper lanterns floating up from behind the hills
   - the four elements: type "water", "earth", "fire" or "air" to bend the
     scene; bend all four and you get a finale
   All drawn in code in the painted style of the rest of the scene.
   ========================================================= */

const CIRCLE = new THREE.CircleGeometry(1, 28);

/* ---------- sky bison: Appa as a moonlit silhouette ----------
   The outline is traced 1:1 from a reference silhouette by
   tools/trace_silhouette.py (see appa-outline.js), then mirrored so he
   faces the way he flies. A lighter copy sits just behind it toward the
   moon, so a thin moonlit rim shows along his edge. */
function makeBison(uniforms) {
  const g = new THREE.Group();
  const WIDTH = 0.13; // scene units, before the layout scale
  const shape = new THREE.Shape();
  APPA_OUTLINE.forEach(([x, y], i) => {
    const px = -x * WIDTH, py = y * WIDTH; // mirror: face left
    i ? shape.lineTo(px, py) : shape.moveTo(px, py);
  });
  const geo = new THREE.ShapeGeometry(shape);

  // THE TAIL: the back part of the outline bends up and down in a slow,
  // smooth wave, like Appa paddling the air. The bend grows gradually from
  // the rump to the tip, so the tail never looks hinged, and his back feet
  // are left alone.
  const tailMaterial = (hex) => new THREE.ShaderMaterial({
    uniforms: { uTime: uniforms.uTime, uW: { value: WIDTH }, uColor: { value: new THREE.Color(hex).convertLinearToSRGB() } },
    vertexShader: /* glsl */ `
      uniform float uTime, uW;
      void main() {
        vec3 p = position;
        float u = clamp((p.x / uW - 0.15) / 0.35, 0.0, 1.0);   // 0 at the rump, 1 at the tail tip
        float s = u * u * (3.0 - 2.0 * u);                      // ease in, so the bend starts softly
        s *= smoothstep(-0.215, -0.17, p.y / uW);               // keep the back feet still
        float wave = sin(uTime * 1.7 - u * 2.0) + 0.22 * sin(uTime * 3.1 - u * 3.2 + 1.0);
        p.y += wave * s * uW * 0.05;
        p.x -= s * s * abs(wave) * uW * 0.006;                  // the tip pulls in a touch as it lifts
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform vec3 uColor; void main(){ gl_FragColor = vec4(uColor, 1.0); }`,
  });
  const rim = new THREE.Mesh(geo, tailMaterial(0x3f3878));
  rim.position.set(0.0011, 0.0011, -0.0005);
  const body = new THREE.Mesh(geo, tailMaterial(0x15143a));
  g.add(rim, body);
  g.userData = { tail: new THREE.Group(), legs: [] };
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
        gl_PointSize = 72.0 * uPixelRatio;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vLife; varying float vFlick;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        p.y = -p.y;
        // a smooth rounded paper lantern: wider at the shoulders, tapering to the
        // open bottom where the flame sits. Soft edges, no hard corners.
        float y = p.y / 0.2;                                  // -1 bottom .. 1 top
        float halfW = 0.135 * (1.0 - 0.22 * y * y) * (1.0 + 0.12 * y);
        float sx = abs(p.x) / max(halfW, 0.001);
        float shape = max(sx, abs(y));                         // squircle-ish
        shape = pow(pow(sx, 4.0) + pow(abs(y), 4.0), 0.25);
        float edge = fwidth(shape) * 1.5 + 0.02;
        float body = smoothstep(1.0, 1.0 - edge, shape);
        // the paper glows brightest just above the flame, dimmer at the top
        float warm = smoothstep(1.0, -0.8, y);
        float flame = exp(-length((p - vec2(0.0, -0.14)) * vec2(14.0, 9.0)));
        // faint vertical ribs and a darker rim at the top
        float ribs = 1.0 - 0.12 * smoothstep(0.6, 1.0, cos(p.x / max(halfW, 0.001) * 4.7) * 0.5 + 0.5);
        float topRim = smoothstep(0.78, 0.9, y) * 0.45;
        vec3 paper = mix(vec3(0.95, 0.42, 0.2), vec3(1.0, 0.78, 0.45), warm) * ribs * (1.0 - topRim);
        vec3 col = paper * body * 0.72 + vec3(1.0, 0.85, 0.55) * flame * 0.9;
        float halo = exp(-length(p * vec2(1.0, 0.8)) * 7.0) * 0.45;
        float a = clamp(body * (0.5 + warm * 0.45) + flame + halo, 0.0, 1.0) * vLife * vFlick;
        gl_FragColor = vec4((col + vec3(1.0, 0.5, 0.2) * halo * 0.7) * vLife * vFlick, a);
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

  const bison = makeBison(uniforms);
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
        bison.userData.legs.forEach((l) => (l.pivot.rotation.z = Math.sin(bisonT * 1.6 + l.phase) * 0.14));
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
