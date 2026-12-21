import * as THREE from "three";
import { createFireflies, createSpirits } from "./creatures.js";
import { createPond } from "./pond.js";
import { createAvatarExtras } from "./avatar.js";

/* =========================================================
   THE NIGHT SCENE
   A 2.5D painted landscape: everything is flat layers seen by an
   orthographic camera, so it looks illustrated (Ghibli-style) and
   needs no 3D models. The visible area is 1 unit tall; scrolling
   moves the camera up into the sky.
   ========================================================= */

// Height of the hill tops at a given x. Used for the hills, grass and fireflies.
export const backHillY = (x) => -0.17 + 0.05 * Math.sin(x * 0.9 + 2.0) + 0.02 * Math.sin(x * 2.3);
export const frontHillY = (x) => -0.3 + 0.045 * Math.sin(x * 1.3 + 0.5) + 0.015 * Math.sin(x * 3.1);

const NOISE = /* glsl */ `
  // Integer hash. Float-based hashes give slightly different results for the
  // same grid corner on many GPUs, which shows up as blocky squares in the sky.
  // Whole-number math is exact, so neighbouring cells always line up.
  float hash(vec2 p) {
    uvec2 q = uvec2(ivec2(floor(p + 0.5)));
    q = q * 1664525u + 1013904223u;
    q.x += q.y * 1664525u; q.y += q.x * 1664525u;
    q ^= q >> 16u;
    q.x += q.y * 1664525u; q.y += q.x * 1664525u;
    q ^= q >> 16u;
    return float(q.x ^ q.y) * (1.0 / 4294967295.0);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
    return v;
  }
`;

/* ---------- Sky: gradient + stars + aurora + clouds, all in one shader ---------- */
function makeSky(uniforms) {
  const mat = new THREE.ShaderMaterial({
    uniforms,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() {
        vP = (modelMatrix * vec4(position, 1.0)).xy;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      // uDusk: 1 = early evening (brighter, warmer), 0 = deep night
      // uIntro: 0 -> 1 as the opening animation plays (stars appear one by one)
      // uDomain: 0 -> 1 during the Domain Expansion easter egg
      // uWave: 0 -> 1 while a waterbending wave of moonlight crosses the sky (-1 = off)
      // uFire: 0 -> 1 while firebending warms the sky
      uniform float uTime, uRain, uDusk, uIntro, uDomain, uCamY, uWave, uFire;
      varying vec2 vP;
      ${NOISE}

      float starLayer(vec2 p, float scale, float threshold, float size) {
        vec2 g = p * scale, id = floor(g), f = fract(g) - 0.5;
        float h = hash(id);
        if (h < threshold) return 0.0;
        // during the intro each star switches on at its own moment
        if (fract(h * 91.7) > uIntro * 1.15) return 0.0;
        vec2 off = (vec2(hash(id + 1.3), hash(id + 7.1)) - 0.5) * 0.6;
        float d = length(f - off);
        float twinkle = 0.55 + 0.45 * sin(uTime * (1.0 + h * 3.0) + h * 40.0);
        return smoothstep(size, 0.0, d) * twinkle;
      }

      void main() {
        float x = vP.x, y = vP.y;

        // painted gradient: warm horizon -> mauve -> violet -> indigo -> deep night
        vec3 c = mix(vec3(0.85, 0.56, 0.52), vec3(0.48, 0.31, 0.53), smoothstep(-0.32, 0.02, y));
        c = mix(c, vec3(0.23, 0.18, 0.45), smoothstep(0.0, 0.38, y));
        c = mix(c, vec3(0.08, 0.10, 0.29), smoothstep(0.3, 0.95, y));
        c = mix(c, vec3(0.025, 0.035, 0.13), smoothstep(0.9, 1.9, y));

        // early-evening version: glowing orange-pink horizon, lilac and blue above
        vec3 dusk = mix(vec3(1.0, 0.68, 0.5), vec3(0.8, 0.5, 0.62), smoothstep(-0.32, 0.08, y));
        dusk = mix(dusk, vec3(0.45, 0.37, 0.68), smoothstep(0.05, 0.45, y));
        dusk = mix(dusk, vec3(0.2, 0.23, 0.5), smoothstep(0.4, 1.1, y));
        dusk = mix(dusk, vec3(0.07, 0.09, 0.27), smoothstep(1.0, 1.9, y));
        c = mix(c, dusk, uDusk);

        // stars: small ones everywhere, a few bright ones with a soft halo
        float sky = smoothstep(-0.12, 0.35, y) * (1.0 - uRain * 0.75) * (1.0 - uDusk * 0.55);
        float s = starLayer(vP, 95.0, 0.86, 0.09) * 0.8 + starLayer(vP + 3.7, 32.0, 0.975, 0.12);
        float halo = starLayer(vP + 3.7, 32.0, 0.975, 0.45) * 0.18;
        c += vec3(1.0, 0.97, 0.92) * (s + halo) * sky;

        // Milky Way: a hazy diagonal band higher up, with extra dust-like stars
        float mwDist = (y - 1.15) - x * 0.35;
        float mw = exp(-mwDist * mwDist * 18.0) * smoothstep(0.4, 0.9, y);
        float dust = fbm(vP * 5.0 + 11.0);
        c += vec3(0.55, 0.5, 0.8) * mw * dust * 0.28 * (1.0 - uRain);
        c += vec3(1.0) * starLayer(vP + 9.1, 160.0, 0.8, 0.12) * mw * 0.7 * (1.0 - uRain);

        // a shooting star every ~9 seconds, somewhere new each time
        float period = 9.0, tt = mod(uTime, period), sid = floor(uTime / period);
        vec2 start = vec2((hash(vec2(sid, 1.0)) - 0.3) * 1.6, 0.35 + hash(vec2(sid, 2.0)) * 1.2);
        vec2 dir = normalize(vec2(-1.0, -0.45));
        vec2 head = start + dir * tt * 0.9;
        vec2 rel = vP - head;
        float along = dot(rel, -dir);
        float side = length(rel + dir * along);
        float tail = step(0.0, along) * (1.0 - smoothstep(0.0, 0.14, along));
        float shoot = tail * smoothstep(0.003, 0.0, side) * step(tt, 1.1) * (1.0 - tt / 1.1);
        c += vec3(1.0, 0.96, 0.9) * shoot * 1.4 * (1.0 - uRain);

        // aurora: three wavy curtains with flickering vertical streaks
        vec3 aur = vec3(0.0);
        for (int i = 0; i < 3; i++) {
          float fi = float(i);
          float curve = 0.2 + fi * 0.22
            + 0.08 * sin(x * 1.3 + fi * 2.1 + uTime * 0.05)
            + 0.09 * (fbm(vec2(x * 0.7 + uTime * 0.015, fi * 3.0)) - 0.5);
          float d = y - curve;
          float lower = smoothstep(-0.09, 0.02, d);
          float upper = exp(-max(d, 0.0) * (4.0 + fi));
          float streak = 0.6 * noise(vec2(x * 9.0 + fi * 17.0, uTime * 0.2)) + 0.4 * noise(vec2(x * 26.0 + fi * 5.0, uTime * 0.35));
          streak = 0.3 + 0.95 * streak * streak;
          float pulse = 0.55 + 0.45 * sin(x * 0.8 + uTime * 0.12 + fi * 1.7);
          vec3 col = mix(vec3(0.3, 1.0, 0.66), vec3(0.25, 0.85, 0.92), fi * 0.5);
          col = mix(col, vec3(0.68, 0.42, 1.0), smoothstep(0.02, 0.32, d));
          aur += col * lower * upper * streak * pulse * (0.42 - fi * 0.08);
        }
        c += aur * 1.35 * (1.0 - uRain * 0.65) * (1.0 - uDusk * 0.5) * smoothstep(0.25, 1.0, uIntro);

        // soft Ghibli clouds near the horizon, lit pink underneath
        // soft Ghibli clouds: dusky violet bodies with warm pink edges lit from below
        vec2 cp = vec2(x * 1.1 + uTime * 0.006, y * 4.5);
        float cl = fbm(cp);
        float band = smoothstep(-0.16, -0.04, y) * (1.0 - smoothstep(0.06, 0.2, y));
        float cloud = smoothstep(0.46, 0.56, cl) * band;
        float rim = smoothstep(0.0, 0.04, fbm(cp + vec2(0.0, 0.12)) - cl);
        vec3 cloudCol = mix(vec3(0.3, 0.22, 0.45), vec3(0.97, 0.7, 0.62), rim * 0.85);
        c = mix(c, cloudCol, cloud * (0.85 + uRain * 0.15));

        // rain makes the night greyer and moodier
        c = mix(c, vec3(0.12, 0.13, 0.22) * (0.6 + 0.4 * smoothstep(1.2, -0.3, y)), uRain * 0.35);

        // WATER: a soft wave of moonlight sweeps across the sky from left to right
        if (uWave >= 0.0) {
          float wx = mix(-2.2, 2.2, uWave);
          float curve = wx + sin(y * 6.0 + uTime * 2.0) * 0.06;
          float band = exp(-pow((x - curve) * 5.0, 2.0)) * sin(uWave * 3.14159);
          c += vec3(0.45, 0.7, 1.0) * band * 0.35 * smoothstep(-0.2, 0.3, y);
        }
        // FIRE: the horizon glows like embers
        c += vec3(0.4, 0.1, 0.02) * uFire * smoothstep(0.5, -0.25, y) * 0.6;

        // DOMAIN EXPANSION: an infinite starry void that swirls around the centre
        if (uDomain > 0.001) {
          vec2 q = vec2(x, y - uCamY);
          float r = length(q);
          float ang = atan(q.y, q.x) + uTime * 0.25 + 0.35 / (r + 0.08);
          vec2 sw = vec2(cos(ang), sin(ang)) * r;
          vec3 v = vec3(0.005, 0.0, 0.03);
          float neb = fbm(sw * 3.5 + uTime * 0.05);
          v += vec3(0.18, 0.28, 0.95) * pow(neb, 2.2) * 0.9;
          v += vec3(0.55, 0.25, 1.0) * pow(fbm(sw * 6.0 - 4.0), 3.0) * 0.8;
          float dense = starLayer(sw + 20.0, 120.0, 0.55, 0.16) + starLayer(sw + 40.0, 45.0, 0.85, 0.12) * 1.5;
          v += vec3(0.85, 0.9, 1.0) * dense;
          v += vec3(0.5, 0.65, 1.0) * smoothstep(0.02, 0.0, abs(r - 0.18 - 0.02 * sin(uTime * 3.0))) * 0.9;
          v *= 1.0 + 0.6 * smoothstep(0.35, 0.0, r);
          c = mix(c, v, uDomain);
        }

        // light film grain
        c += (hash(gl_FragCoord.xy + fract(uTime * 7.0) * 100.0) - 0.5) * 0.018;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(30, 7), mat);
  mesh.position.set(0, 1.2, -10);
  return mesh;
}

/* ---------- A soft radial glow sprite (moon halo) ---------- */
function makeGlow(size, color, strength) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(color) }, uStrength: { value: strength } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uStrength; varying vec2 vUv;
      void main(){ float d = length(vUv - 0.5) * 2.0; float a = pow(max(1.0 - d, 0.0), 2.5) * uStrength; gl_FragColor = vec4(uColor * a, a); }`,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
}

/* ---------- Moon ---------- */
// A painted, Ghibli-style moon to match the flat illustrated scene: a glowing
// cream disc, a few soft low-contrast patches like brush strokes, and a gentle
// lavender shadow along one edge. No hard craters or realistic shading.
// expanding ripple rings shown when the moon is hovered
function makeRing(size) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uPhase: { value: 0 }, uAlpha: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uPhase, uAlpha; varying vec2 vUv;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float a = 0.0;
        for (int i = 0; i < 2; i++) {
          float ph = fract(uPhase + float(i) * 0.5);
          float r = mix(0.46, 1.0, ph);
          a += smoothstep(0.03, 0.0, abs(d - r)) * (1.0 - ph) * (1.0 - ph);
        }
        a *= uAlpha;
        gl_FragColor = vec4(vec3(1.0, 0.9, 0.75) * a, a);
      }`,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
}

function makeMoon(uniforms) {
  const R = 0.056;
  const g = new THREE.Group();     // positioned + sized for the screen
  const inner = new THREE.Group(); // grows a little on hover
  g.add(inner);
  const glowBig = makeGlow(0.95, 0xffe2c0, 0.5);
  const glowSmall = makeGlow(0.26, 0xfff1d8, 0.55);
  glowBig.userData.base = 0.5;
  glowSmall.userData.base = 0.55;
  inner.add(glowBig, glowSmall);
  const ring = makeRing(R * 2 * 2.2);
  ring.position.z = 0.02;
  g.add(ring);
  g.userData = { radius: R, inner, glows: [glowBig, glowSmall], ring, hover: 0 };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uRain, uMoonPhase;
      varying vec2 vUv;
      ${NOISE}

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;

        // warm cream base, slightly brighter toward the lit upper right
        vec3 col = mix(vec3(1.0, 0.95, 0.84), vec3(1.0, 0.98, 0.92), smoothstep(-0.6, 0.8, p.x * 0.6 + p.y * 0.4));

        // a few soft painted patches (flat, low contrast, like brush strokes)
        float m = fbm(p * 1.3 + vec2(3.0, 7.0));
        float patches = smoothstep(0.5, 0.58, m);
        col = mix(col, vec3(0.93, 0.86, 0.84), patches * 0.55);

        // a soft lavender shadow along the lower-left edge (cel-style, not realistic)
        float shade = smoothstep(0.55, 1.0, length(p - vec2(0.42, 0.3)) );
        col = mix(col, vec3(0.8, 0.72, 0.86), shade * 0.55);

        // tonight's real phase: a soft painted terminator, the dark side fades into the sky
        float ang = uMoonPhase * 6.2831853;
        vec3 n = vec3(p, sqrt(max(1.0 - r * r, 0.0)));
        vec3 L = vec3(sin(ang), 0.0, -cos(ang));
        float lit = smoothstep(-0.1, 0.12, dot(n, L));
        vec3 darkSide = vec3(0.62, 0.56, 0.8);
        col = mix(darkSide, col, lit);

        float edge = smoothstep(1.0, 0.95, r);
        float rimLine = smoothstep(0.86, 0.97, r) * edge * 0.25;
        float alpha = edge * mix(0.1, 1.0, lit) + rimLine * (1.0 - lit);
        gl_FragColor = vec4(col, alpha * (1.0 - uRain * 0.4));
      }`,
  });
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, R * 2), mat);
  disc.position.z = 0.01;
  inner.add(disc);
  return g;
}

function animateMoon(moon, t, hovered) {
  const u = moon.userData;
  u.hover += ((hovered ? 1 : 0) - u.hover) * 0.12;
  const h = u.hover;
  // idle: a slow gentle "breathing" glow; hover: grows, glows brighter, ripples
  const breathe = 0.5 + 0.5 * Math.sin(t * 1.3);
  u.inner.scale.setScalar(1 + h * 0.09 + breathe * 0.012);
  u.glows[0].material.uniforms.uStrength.value = u.glows[0].userData.base * (1 + breathe * 0.15 + h * 0.6);
  u.glows[1].material.uniforms.uStrength.value = u.glows[1].userData.base * (1 + h * 0.5);
  u.ring.material.uniforms.uPhase.value = (t * 0.55) % 1;
  u.ring.material.uniforms.uAlpha.value = h * 0.9;
}

/* ---------- Hills as flat silhouettes ---------- */
function makeHill(fn, color) {
  const shape = new THREE.Shape();
  shape.moveTo(-4, -3);
  for (let x = -4; x <= 4.001; x += 0.02) shape.lineTo(x, fn(x));
  shape.lineTo(4, -3);
  return new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color }));
}

/* ---------- Trees: painted silhouettes in three Ghibli-ish styles ----------
   umbrella: a flat wide canopy (like the lone trees in Totoro's fields)
   round:    a soft bushy camphor-style tree
   cypress:  a tall narrow evergreen
   Each canopy has a darker body plus a few lighter blobs on the upper right,
   as if the moon is catching its edge. */
const CIRCLE = new THREE.CircleGeometry(1, 40);
function seeded(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }

function trunkMesh(mat, h, w0, w1, lean) {
  const s = new THREE.Shape();
  s.moveTo(-w0, 0);
  s.lineTo(w0, 0);
  s.quadraticCurveTo(lean * 0.4 + w1 * 1.5, h * 0.5, lean + w1, h);
  s.lineTo(lean - w1, h);
  s.quadraticCurveTo(lean * 0.4 - w1 * 1.5, h * 0.5, -w0, 0);
  return new THREE.Mesh(new THREE.ShapeGeometry(s), mat);
}

// Each canopy blob is drawn twice: a lighter copy nudged toward the moon
// (upper right) sits *behind* the dark one, so only a thin moonlit rim shows
// along the outer edge of the tree, like a painted rim light.
function canopyBlob(group, D, L, x, y, rx, ry) {
  const back = new THREE.Mesh(CIRCLE, L);
  back.scale.set(rx, ry, 1);
  back.position.set(x + 0.0022, y + 0.0018, -0.002);
  const front = new THREE.Mesh(CIRCLE, D);
  front.scale.set(rx, ry, 1);
  front.position.set(x, y, 0);
  group.add(back, front);
}

export function makeTree(kind, { dark, light }, seed = 1) {
  const rnd = seeded(seed);
  const g = new THREE.Group();
  const D = new THREE.MeshBasicMaterial({ color: dark });
  const L = new THREE.MeshBasicMaterial({ color: light });
  const canopy = new THREE.Group(); // sways separately from the trunk
  g.add(canopy);
  const leaf = (x, y, rx, ry) => canopyBlob(canopy, D, L, x, y, rx, ry);

  if (kind === "umbrella") {
    const lean = 0.006;
    g.add(trunkMesh(D, 0.1, 0.005, 0.0028, lean));
    // two little branches
    g.add(trunkMesh(D, 0.03, 0.0018, 0.001, -0.016).translateX(lean * 0.7).translateY(0.07));
    g.add(trunkMesh(D, 0.026, 0.0016, 0.001, 0.018).translateX(lean * 0.8).translateY(0.075));
    const cy = 0.105;
    for (let i = 0; i < 9; i++) {
      const x = (i / 8 - 0.5) * 0.075 + (rnd() - 0.5) * 0.008 + lean;
      leaf(x, cy + (rnd() - 0.4) * 0.008 - Math.abs(x) * 0.12, 0.016 + rnd() * 0.01, 0.009 + rnd() * 0.005);
    }
  } else if (kind === "round") {
    g.add(trunkMesh(D, 0.055, 0.0045, 0.0025, 0.002));
    const cy = 0.075;
    for (let i = 0; i < 13; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.026;
      leaf(Math.cos(a) * r, cy + Math.sin(a) * r * 0.85, 0.016 + rnd() * 0.009, 0.015 + rnd() * 0.008);
    }
  } else {
    // cypress: stacked soft layers narrowing to a point
    g.add(trunkMesh(D, 0.02, 0.003, 0.002, 0));
    const layers = 10;
    for (let i = 0; i < layers; i++) {
      const t = i / (layers - 1);
      const w = 0.016 * Math.pow(1 - t, 0.8) + 0.003;
      leaf((rnd() - 0.5) * 0.004, 0.025 + t * 0.12, w, 0.018);
    }
  }
  g.userData = { canopy, phase: rnd() * 10 };
  return g;
}

/* ---------- Grass: thousands of curved, swaying blades (one draw call) ----------
   Each blade is a tapered strip that bends with the wind, leans a little on
   its own, catches lavender moonlight at the tip, and gets pushed aside by
   the mouse. */
function bladeGeometry(segments = 4) {
  const pos = [], idx = [];
  for (let s = 0; s <= segments; s++) {
    const y = s / segments;
    const w = 0.5 * Math.pow(1 - y, 0.9);
    pos.push(-w, y, 0, w, y, 0);
  }
  for (let s = 0; s < segments; s++) {
    const a = s * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// colors for custom shaders: three.js stores colors in linear space, but these
// shaders write straight to the screen, so convert back to the hex you picked
const screenColor = (hex) => new THREE.Color(hex).convertLinearToSRGB();

function makeGrass(uniforms, { hill, count, minH, maxH, width, depth, base, tipA, tipB }) {
  const geo = bladeGeometry();
  const offsets = new Float32Array(count * 3);
  const extra = new Float32Array(count * 3); // phase, lean, shade
  for (let i = 0; i < count; i++) {
    const x = -4 + Math.random() * 8;
    offsets[i * 3] = x;
    offsets[i * 3 + 1] = hill(x) - Math.pow(Math.random(), 1.5) * depth;
    // clumps: some blades much taller
    offsets[i * 3 + 2] = minH + Math.pow(Math.random(), 2.2) * (maxH - minH);
    extra[i * 3] = Math.random() * Math.PI * 2;
    extra[i * 3 + 1] = Math.random() * 2 - 1;
    extra[i * 3 + 2] = Math.random();
  }
  geo.setAttribute("aOffset", new THREE.InstancedBufferAttribute(offsets, 3));
  geo.setAttribute("aExtra", new THREE.InstancedBufferAttribute(extra, 3));
  geo.instanceCount = count;

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...uniforms,
      uMouse: { value: new THREE.Vector2(99, 99) },
      uWidth: { value: width },
      uBase: { value: screenColor(base) },
      uTipA: { value: screenColor(tipA) },
      uTipB: { value: screenColor(tipB) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset; attribute vec3 aExtra;
      uniform float uTime, uWind, uWidth, uGust;
      uniform vec2 uMouse;
      varying float vY; varying float vShade;
      void main() {
        float y = position.y, h = aOffset.z;
        float phase = aExtra.x, lean = aExtra.y;
        float wind = (sin(uTime * 1.3 + phase + aOffset.x * 2.5) * 0.6 + sin(uTime * 0.5 + aOffset.x * 0.8) * 0.4) * uWind;
        // blades near the mouse bend away from it
        vec2 basePos = aOffset.xy;
        float d = distance(basePos, uMouse);
        float push = smoothstep(0.13, 0.0, d) * sign(basePos.x - uMouse.x);
        float bend = (lean * 0.35 + wind * 0.55 + push * 1.5) * h;
        // AIR: a big gust flattens the grass to the left in a rolling wave
        bend -= uGust * h * (1.6 + 0.6 * sin(uTime * 6.0 + aOffset.x * 9.0));
        float curve = y * y;
        vec3 p = vec3(aOffset.x + position.x * uWidth + bend * curve,
                      aOffset.y + y * h * (1.0 - 0.25 * abs(push)), 0.0);
        vY = y; vShade = aExtra.z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uBase, uTipA, uTipB;
      varying float vY; varying float vShade;
      void main() {
        vec3 tip = mix(uTipA, uTipB, vShade);
        gl_FragColor = vec4(mix(uBase, tip, pow(vY, 1.6)), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

/* ---------- Tiny wildflowers dotted in the grass ---------- */
function makeFlowers(uniforms, hill, count = 70) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const palette = [screenColor(0xf7c6d9), screenColor(0xfff1d6), screenColor(0xc9b8ff)];
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * 3.2;
    pos.set([x, hill(x) - 0.005 - Math.random() * 0.06, 0.001], i * 3);
    const c = palette[i % palette.length];
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 color; uniform float uPixelRatio; varying vec3 vCol;
      void main() { vCol = color; gl_PointSize = 4.5 * uPixelRatio; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uRain; varying vec3 vCol;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.5, d) * (0.75 - uRain * 0.3);
        gl_FragColor = vec4(vCol * 0.85, a);
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

/* (fireflies and forest spirits live in creatures.js) */

/* ---------- Rain: streaks that fall relative to the camera ---------- */
function makeRain(uniforms, count = 900) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 6);
  const seed = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const s = [Math.random(), Math.random(), Math.random()];
    // two vertices per drop: bottom (y=0) and top (y=1)
    pos.set([0, 0, 0, 0, 1, 0], i * 6);
    seed.set([...s, ...s], i * 6);
  }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aSeed; uniform float uTime, uHalfW, uCamY;
      varying float vA;
      void main() {
        float speed = 1.1 + aSeed.z * 0.8;
        float y = uCamY + 0.6 - mod(aSeed.y * 1.3 + uTime * speed, 1.3);
        float x = (aSeed.x - 0.5) * 2.4 * uHalfW;
        float len = 0.02 + aSeed.z * 0.03;
        vec3 p = vec3(x - position.y * len * 0.25, y + position.y * len, 0.0);
        vA = 0.15 + aSeed.z * 0.3;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform float uRain; varying float vA; void main(){ gl_FragColor = vec4(vec3(0.7, 0.78, 1.0) * vA * uRain, vA * uRain); }`,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.position.z = -1;
  return lines;
}

/* =========================================================
   Build everything and return what main.js needs
   ========================================================= */
export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const pixelRatio = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(pixelRatio);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 0.5, -0.5, 0.1, 100);
  camera.position.z = 10;

  // shared values every shader can read
  const uniforms = {
    uTime: { value: 0 },
    uRain: { value: 0 },
    uWind: { value: 1 },
    uHalfW: { value: 1 },
    uCamY: { value: 0 },
    uPixelRatio: { value: pixelRatio },
    uDusk: { value: 1 },    // set from Copenhagen's real time of day
    uIntro: { value: 0 },   // driven by the opening animation
    uDomain: { value: 0 },  // driven by the Domain Expansion easter egg
    uMoonPhase: { value: 0.5 }, // 0 = new, 0.5 = full, 1 = new again (real phase tonight)
    uWave: { value: -1 },   // the four elements (avatar.js)
    uFire: { value: 0 },
    uGust: { value: 0 },
  };

  const sky = makeSky(uniforms);
  const moon = makeMoon(uniforms);
  moon.position.z = -9;

  // layers further back move less when the mouse moves (parallax)
  const back = new THREE.Group();
  back.position.z = -5;
  back.add(makeHill(backHillY, 0x2a2557));
  const backGrass = makeGrass(uniforms, {
    hill: backHillY, count: 1800, minH: 0.005, maxH: 0.016, width: 0.0025, depth: 0.03,
    base: 0x2a2557, tipA: 0x3b356e, tipB: 0x4a3f80,
  });
  backGrass.position.z = 0.02; // in front of the tree trunks
  back.add(backGrass);

  const front = new THREE.Group();
  front.position.z = -3;
  front.add(makeHill(frontHillY, 0x12132f));
  const frontGrass = makeGrass(uniforms, {
    hill: frontHillY, count: 3800, minH: 0.012, maxH: 0.05, width: 0.0045, depth: 0.06,
    base: 0x12132f, tipA: 0x2a2752, tipB: 0x3d3570,
  });
  frontGrass.position.z = 0.02;
  front.add(frontGrass);
  const flowers = makeFlowers(uniforms, frontHillY);
  flowers.position.z = 0.03;
  front.add(flowers);

  // trees: [kind, layer, x as a fraction of half the screen width, size, seed]
  const BACK = { dark: 0x17163c, light: 0x3a3470 };
  const FRONT = { dark: 0x0b0c22, light: 0x24214a };
  const treeSpecs = [
    ["umbrella", back, 0.8, 1.0, 3],
    ["round", back, 0.34, 0.75, 7],
    ["cypress", back, -0.6, 1.0, 11],
    ["cypress", back, -0.54, 0.72, 5],
    ["round", front, 0.97, 1.9, 2],
  ];
  const trees = treeSpecs.map(([kind, layer, fx, size, seed]) => {
    const palette = layer === back ? BACK : FRONT;
    const t = makeTree(kind, palette, seed);
    t.userData.spec = { layer, fx, size, hill: layer === back ? backHillY : frontHillY };
    t.position.z = 0.01;
    layer.add(t);
    return t;
  });

  // little spirits hide just behind the front hill's edge and peek over it
  const spirits = createSpirits(frontHillY);
  spirits.group.position.z = -0.01;
  front.add(spirits.group);

  const ff = createFireflies(uniforms, frontHillY);
  const fireflies = ff.points;
  fireflies.position.z = -2;
  const rain = makeRain(uniforms);

  scene.add(sky, moon, back, front, fireflies, rain);

  // Avatar: the Tui and La koi pond sits on the front hill, the ribbon of
  // bent water floats above it, and avatar.js adds the bison, lanterns and elements
  const pond = createPond(uniforms);
  pond.group.position.z = 0.025;
  front.add(pond.group);
  pond.ribbon.position.z = 0.04;
  front.add(pond.ribbon);
  let blocked = () => false;
  const avatar = createAvatarExtras({
    scene, sky, back, front, moon, uniforms, fireflies: ff, pond, backHillY, frontHillY,
    isBlocked: () => blocked(),
  });

  let halfW = 1;
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    halfW = (w / h) / 2;
    camera.left = -halfW;
    camera.right = halfW;
    camera.updateProjectionMatrix();
    uniforms.uHalfW.value = halfW;
    // keep the moon and tree in nice spots whatever the screen shape
    const mobile = w / h < 0.8;
    moon.position.x = halfW * (mobile ? 0.62 : 0.62);
    moon.position.y = mobile ? 0.42 : 0.27;
    moon.scale.setScalar(mobile ? 0.72 : 1);
    for (const tr of trees) {
      const { fx, size, hill } = tr.userData.spec;
      const x = halfW * fx;
      tr.position.set(x, hill(x) - 0.006, 0.01);
      tr.scale.setScalar(size * (mobile ? 0.6 : 1));
      // the big foreground tree would sit behind the text on narrow screens
      tr.visible = !(mobile && tr.userData.spec.layer === front);
    }
    // the pond needs room below the text; on phones the buttons live there, so it hides
    const px = halfW * 0.3;
    pond.layout(px, frontHillY(px) - 0.1, 1, !mobile);
    avatar.layout(halfW, mobile);
  }
  resize();

  let rainTarget = 0;
  let moonHover = false;
  let lastT = 0;
  return {
    renderer, scene, camera, uniforms, moon,
    get halfW() { return halfW; },
    resize,
    setRain(on) { rainTarget = on ? 1 : 0; },
    setMoonHover(on) { moonHover = on; },
    // clicks: world coordinates -> did we catch a firefly / poke a spirit?
    catchFirefly(x, y) { return ff.catchAt(x - front.position.x, y); },
    pokeSpirit(x, y) { return spirits.clickAt(x - front.position.x, y); },
    // the koi pond: ripples and waterbending (world coordinates)
    pondHit(x, y) { return pond.hit(x - front.position.x, y); },
    ripple(x, y) { pond.ripple(x - front.position.x, y); },
    startBend(x, y) { pond.startBend(x - front.position.x, y); },
    bendTo(x, y) { pond.bendTo(x - front.position.x, y); },
    endBend() { pond.endBend(); },
    // the four elements
    bendElement(name) { avatar.trigger(name); },
    setBlocked(fn) { blocked = fn; },
    // mouseWorld: the cursor in world units, or null when there is no cursor
    update(t, camY, mouse, mouseWorld) {
      animateMoon(moon, t, moonHover);
      const wind = uniforms.uWind.value;
      for (const tr of trees) tr.userData.canopy.rotation.z = Math.sin(t * 0.7 + tr.userData.phase) * 0.012 * wind;
      const mx = mouseWorld ? mouseWorld.x : 99, my = mouseWorld ? mouseWorld.y : 99;
      frontGrass.material.uniforms.uMouse.value.set(mx - front.position.x, my);
      backGrass.material.uniforms.uMouse.value.set(mx - back.position.x, my);
      uniforms.uTime.value = t;
      uniforms.uRain.value += (rainTarget - uniforms.uRain.value) * 0.03;
      uniforms.uWind.value = 1 + uniforms.uRain.value * 1.2;
      uniforms.uCamY.value = camY;
      camera.position.y = camY;
      // gentle parallax: nearer layers shift more
      back.position.x += (mouse.x * 0.008 - back.position.x) * 0.05;
      front.position.x += (mouse.x * 0.02 - front.position.x) * 0.05;
      fireflies.position.x = front.position.x;
      const dt = Math.max(0, t - lastT);
      lastT = t;
      const local = mouseWorld ? { x: mouseWorld.x - front.position.x, y: mouseWorld.y } : null;
      ff.update(dt, t, local);
      spirits.update(dt, t, local);
      pond.update(dt, t, local);
      avatar.update(dt, t);
    },
    render() { renderer.render(scene, camera); },
  };
}
