import * as THREE from "three";

/* =========================================================
   TUI AND LA: a moonlit koi pond (Avatar: The Last Airbender nod)
   - a white koi and a black koi circle each other like yin and yang
   - they follow your cursor when it's over the water
   - click the water for ripples
   - click and drag from the pond to WATERBEND a glowing ribbon of
     water that follows you, then falls back with a splash
   - lily pads and a white lotus (a little White Lotus nod too)
   Everything is drawn in code with soft painted shading.
   ========================================================= */

const RX = 0.15, RY = 0.04;  // pond radius: wide and flat because we see it at an angle
const SQUASH = RY / RX;      // how much the angle flattens things lying on the water
const MAX_RIPPLES = 6;

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;

/* ---------- koi ----------
   One subdivided plane per fish. The vertex shader makes the body swim in an
   S-wave (strongest at the tail); the fragment shader paints the body, fins,
   shading and markings, so the edges stay smooth at any size. */
function koiMaterial({ base, spot, rim, shadow = false }, time) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      uTime: time, uPhase: { value: Math.random() * 6 }, uSpeed: { value: 1 },
      uBase: { value: new THREE.Color(base).convertLinearToSRGB() },
      uSpot: { value: new THREE.Color(spot).convertLinearToSRGB() },
      uRim: { value: new THREE.Color(rim).convertLinearToSRGB() },
      uShadow: { value: shadow ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime, uPhase, uSpeed; varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float u = uv.x * 2.0 - 1.0;                     // -1 = tail tip, +1 = nose
        float w = pow((1.0 - u) * 0.5, 1.6);            // the tail moves most
        p.y += sin(u * 3.2 - uTime * 6.5 * uSpeed + uPhase) * 0.0032 * w;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uBase, uSpot, uRim; uniform float uShadow, uTime;
      varying vec2 vUv;
      float aa(float d, float w) { return smoothstep(w, -w, d); }
      void main() {
        float x = vUv.x * 2.0 - 1.0;   // -1 tail ... +1 nose
        float v = vUv.y * 2.0 - 1.0;   // -1 .. 1 across the fish

        // body: a soft torpedo between x = -0.42 (tail joint) and 0.96 (nose)
        float s = clamp((x + 0.42) / 1.38, 0.0, 1.0);
        float hw = 2.15 * pow(s, 0.5) * pow(1.0 - s, 0.6) * 0.62;
        float inBody = step(-0.42, x) * step(x, 0.96);
        float body = aa(abs(v) - hw, 0.06) * inBody;

        // tail fin: a flowing forked fan, translucent with fine streaks
        float t = clamp((-0.38 - x) / 0.62, 0.0, 1.0);
        float tw = mix(0.12, 0.95, pow(t, 0.8));
        float fork = smoothstep(0.6, 1.0, t) * (1.0 - smoothstep(0.0, 0.45, abs(v))) * 0.9;
        float tail = aa(abs(v) - tw, 0.08) * step(x, -0.36) * step(-1.0, x) * (1.0 - fork);
        // side fins near the head
        vec2 fp = vec2(x - 0.38, abs(v) - hw * 0.85);
        fp = mat2(0.8, 0.6, -0.6, 0.8) * fp;
        float fins = aa(length(fp / vec2(0.16, 0.32)) - 1.0, 0.12);
        float finA = max(tail, fins * (1.0 - body)) * (0.55 + 0.25 * sin(v * 30.0 + x * 8.0));

        float a = max(body, finA);
        if (a < 0.01) discard;

        if (uShadow > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.05, a * 0.35); return; }

        // painted shading: rounded body, lighter along the spine, darker flanks
        float rel = abs(v) / max(hw, 0.001);
        vec3 col = uBase * (1.0 - 0.38 * pow(rel, 2.5));
        col += uRim * exp(-v * v * 40.0) * 0.18 * body;          // spine highlight
        col += uRim * smoothstep(0.7, 1.0, rel) * 0.35 * body;   // moonlit edge
        // very faint scales
        col *= 1.0 - 0.05 * body * smoothstep(0.3, 0.9, sin(x * 70.0) * sin(v * 45.0 + x * 20.0));
        // the yin-yang spot of the opposite colour, and two little eyes
        float spot = aa(length(vec2((x - 0.42) * 1.3, v)) - 0.34, 0.05) * body;
        col = mix(col, uSpot, spot * 0.95);
        float eyes = aa(length(vec2(x - 0.8, abs(v) - 0.38)) - 0.08, 0.03) * body;
        col = mix(col, vec3(0.03, 0.03, 0.08), eyes);
        // fins: the body colour, lighter and see-through
        col = mix(col, mix(uBase, uRim, 0.45), (1.0 - body) * 0.8);
        gl_FragColor = vec4(col, a * (body > 0.5 ? 0.96 : 0.75));
      }`,
  });
}

function makeKoi(colors, time) {
  const g = new THREE.Group();
  const L = 0.046, H = 0.016;
  const geo = new THREE.PlaneGeometry(L, H, 28, 1);
  const shadow = new THREE.Mesh(geo, koiMaterial({ ...colors, shadow: true }, time));
  shadow.position.set(0.002, -0.004, -0.0005);
  shadow.scale.set(1.04, 1.15, 1);
  const fish = new THREE.Mesh(geo, koiMaterial(colors, time));
  fish.material.uniforms.uPhase = shadow.material.uniforms.uPhase; // shadow swims in sync
  fish.material.uniforms.uSpeed = shadow.material.uniforms.uSpeed;
  g.add(shadow, fish);
  g.userData.speed = fish.material.uniforms.uSpeed;
  return g;
}

/* ---------- lily pads and a lotus ---------- */
function makeLilyPad(r) {
  const s = new THREE.Shape();
  const notch = 0.35;
  s.moveTo(0, 0);
  s.absarc(0, 0, r, notch, Math.PI * 2 - 0.05, false);
  s.lineTo(0, 0);
  const geo = new THREE.ShapeGeometry(s, 24);
  const g = new THREE.Group();
  const rim = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x3f7a6a }));
  rim.scale.setScalar(1.06);
  rim.position.set(0.0008, 0.0012, -0.0004);
  const pad = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x1d4a44 }));
  const vein = new THREE.MeshBasicMaterial({ color: 0x2c5e55 });
  for (let i = 0; i < 5; i++) {
    const a = notch + 0.6 + i * 1.05;
    const l = new THREE.Mesh(new THREE.PlaneGeometry(r * 0.8, r * 0.07), vein);
    l.position.set(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, 0.0003);
    l.rotation.z = a;
    g.add(l);
  }
  g.add(rim, pad);
  return g;
}

function makeLotus() {
  // the flower stands up, so it isn't flattened like the pads
  const g = new THREE.Group();
  const petal = (angle, len, w, color, z) => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(w, len * 0.55, 0, len);
    s.quadraticCurveTo(-w, len * 0.55, 0, 0);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s, 10), new THREE.MeshBasicMaterial({ color }));
    m.rotation.z = angle;
    m.position.z = z;
    g.add(m);
  };
  [-1.15, 1.15, -0.62, 0.62].forEach((a, i) => petal(a, 0.016, 0.006, i < 2 ? 0xc98fb3 : 0xe7b9d1, i * 0.0002));
  [-0.28, 0.28, 0].forEach((a, i) => petal(a, 0.019, 0.0055, i < 2 ? 0xf3d6e4 : 0xfbeef4, 0.001 + i * 0.0002));
  const heart = new THREE.Mesh(new THREE.CircleGeometry(0.0025, 12), new THREE.MeshBasicMaterial({ color: 0xffe7a6 }));
  heart.position.set(0, 0.006, 0.002);
  g.add(heart);
  return g;
}

export function createPond(uniforms) {
  const group = new THREE.Group();

  // --- the pond itself: bank, depth, inner shadow, reflected sky and stars ---
  const waterMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: uniforms.uTime, uDusk: uniforms.uDusk },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      uniform float uTime, uDusk; varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float edge = smoothstep(1.0, 0.97, r);

        // the grassy bank around the water, with a lighter front lip
        vec3 bank = vec3(0.07, 0.07, 0.17);
        bank = mix(bank, vec3(0.2, 0.18, 0.38), smoothstep(0.9, 0.97, r) * smoothstep(0.1, -0.8, p.y));

        // the water: deeper and darker toward the middle
        float wr = length(p / vec2(0.92, 0.86));
        vec3 shallow = vec3(0.12, 0.13, 0.3), deep = vec3(0.025, 0.05, 0.14);
        vec3 water = mix(deep, shallow, smoothstep(0.1, 1.0, wr));
        // reflected sky: the far half of the pond mirrors the glowing horizon
        vec3 skyRef = mix(vec3(0.3, 0.24, 0.52), vec3(0.75, 0.48, 0.55), uDusk * 0.7);
        water = mix(water, skyRef, smoothstep(-0.2, 0.85, p.y) * 0.4);
        // the far bank casts a soft shadow on the water
        water *= 1.0 - 0.45 * smoothstep(0.55, 0.95, wr) * smoothstep(0.0, 0.8, p.y);
        // slow light ripples moving across the surface
        float sheen = sin(p.x * 9.0 + sin(p.y * 6.0 + uTime * 0.6) * 1.5 + uTime * 0.4);
        water += vec3(0.05, 0.06, 0.12) * smoothstep(0.75, 1.0, sheen) * (1.0 - wr);
        // reflected stars twinkling in the water
        vec2 g = floor(p * vec2(26.0, 7.0));
        float star = step(0.93, h(g)) * smoothstep(0.35, 0.0, length(fract(p * vec2(26.0, 7.0)) - 0.5));
        water += vec3(0.8, 0.85, 1.0) * star * (0.5 + 0.5 * sin(uTime * 2.0 + h(g) * 30.0)) * 0.5;

        float inWater = smoothstep(1.0, 0.96, wr);
        vec3 col = mix(bank, water, inWater);
        gl_FragColor = vec4(col, edge);
      }`,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(RX * 2.15, RY * 2.3), waterMat);
  group.add(water);

  // things that lie ON the water are drawn in a flattened "pond plane"
  const plane = new THREE.Group();
  plane.scale.set(1, SQUASH, 1);
  plane.position.z = 0.001;
  group.add(plane);

  // --- koi swimming under the surface ---
  const koi = [
    { base: 0xf4efe6, spot: 0x16152c, rim: 0xffffff },  // Tui: white with a dark spot
    { base: 0x1b1a33, spot: 0xf4efe6, rim: 0x9a90e0 },  // La: dark with a white spot, moonlit edges
  ].map((c, i) => {
    const m = makeKoi(c, uniforms.uTime);
    // koi are drawn upright (not squashed like the pads) so they stay full-bodied
    group.add(m);
    return { mesh: m, x: Math.cos(i * Math.PI) * RX * 0.4, y: Math.sin(i * Math.PI) * RX * 0.4, heading: i * Math.PI + Math.PI / 2, theta: i * Math.PI };
  });

  // --- lily pads (and the lotus) float on top ---
  const pads = [[-0.62, 0.35, 0.022, 0.4], [-0.45, -0.5, 0.017, 2.2], [0.7, 0.42, 0.019, 4.1], [0.55, -0.62, 0.014, 1.2]].map(([u, v, r, rot]) => {
    const pad = makeLilyPad(r);
    pad.position.set(u * RX, v * RX, 0.004);
    pad.rotation.z = rot;
    pad.userData = { u, v, rot, phase: Math.random() * 6 };
    plane.add(pad);
    return pad;
  });
  const lotus = makeLotus();
  lotus.position.set(-0.62 * RX, 0.35 * RY + 0.002, 0.006);
  group.add(lotus);
  const lotusGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.06), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VERT,
    fragmentShader: `varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; float a = pow(max(1.0 - d, 0.0), 2.5) * 0.25; gl_FragColor = vec4(vec3(1.0, 0.85, 0.95) * a, a); }`,
  }));
  lotusGlow.position.set(lotus.position.x, lotus.position.y + 0.008, 0.0055);
  group.add(lotusGlow);

  // --- surface: moon reflection, ripples and sparkles ---
  const ripples = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector3(0, 0, -99));
  let nextRipple = 0;
  const surfaceMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: uniforms.uTime, uRipples: { value: ripples } },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uRipples[${MAX_RIPPLES}]; varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p / vec2(0.92, 0.86));
        if (r > 1.0) discard;
        float a = 0.0;
        // the moon's reflection: a soft glowing disc stretched into a wavy, broken column
        float wob = sin(p.y * 20.0 + uTime * 1.5) * 0.04 + sin(p.y * 43.0 - uTime * 2.2) * 0.02;
        float mx = p.x - 0.4 + wob;
        a += exp(-(mx * mx) * 70.0 - pow(p.y - 0.35, 2.0) * 10.0) * 0.6;
        float column = exp(-mx * mx * 55.0) * smoothstep(0.9, -0.7, p.y);
        float breaks = smoothstep(0.25, 0.45, fract(p.y * 8.0 + uTime * 0.3 + sin(p.x * 6.0) * 0.4));
        a += column * breaks * 0.35;
        // expanding ripple rings (two rings each, like real raindrop ripples)
        for (int i = 0; i < ${MAX_RIPPLES}; i++) {
          float age = uTime - uRipples[i].z;
          if (age < 0.0 || age > 2.6) continue;
          float d = length(p - uRipples[i].xy);
          float rad = age * 0.55;
          float ring = smoothstep(0.05, 0.0, abs(d - rad)) + 0.6 * smoothstep(0.04, 0.0, abs(d - rad * 0.6));
          a += ring * (1.0 - age / 2.6) * 0.45;
        }
        a *= smoothstep(1.0, 0.8, r);
        gl_FragColor = vec4(vec3(0.88, 0.92, 1.0) * a, a);
      }`,
  });
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(RX * 2, RY * 2), surfaceMat);
  surface.position.z = 0.0035;
  group.add(surface);

  // --- painted stones around the bank and reeds on the left ---
  const stoneMat = new THREE.MeshBasicMaterial({ color: 0x0f1029 });
  const stoneLit = new THREE.MeshBasicMaterial({ color: 0x35306a });
  [[-1.02, 0.1, 0.013], [-0.78, -0.82, 0.017], [0.62, -0.92, 0.015], [1.02, -0.15, 0.011], [0.12, -1.06, 0.012], [0.88, 0.65, 0.009]].forEach(([u, v, s]) => {
    const lit = new THREE.Mesh(new THREE.CircleGeometry(1, 20), stoneLit);
    lit.scale.set(s, s * 0.6, 1);
    lit.position.set(u * RX + 0.0016, v * RY + 0.0014, 0.0068);
    const st = new THREE.Mesh(new THREE.CircleGeometry(1, 20), stoneMat);
    st.scale.set(s, s * 0.6, 1);
    st.position.set(u * RX, v * RY, 0.007);
    group.add(lit, st);
  });
  const reedMat = new THREE.MeshBasicMaterial({ color: 0x0f1029 });
  const reeds = [];
  for (let i = 0; i < 8; i++) {
    const hgt = 0.032 + Math.random() * 0.028;
    const reed = new THREE.Mesh(new THREE.PlaneGeometry(0.0017, hgt), reedMat);
    reed.geometry.translate(0, hgt / 2, 0);
    reed.position.set(-RX * (0.88 + Math.random() * 0.16), (Math.random() - 0.2) * RY, 0.0072);
    reed.rotation.z = (Math.random() - 0.5) * 0.4;
    reed.userData.phase = Math.random() * 6;
    if (i % 3 === 0) { // a cattail on top
      const head = new THREE.Mesh(new THREE.CircleGeometry(1, 12), new THREE.MeshBasicMaterial({ color: 0x2a1f3a }));
      head.scale.set(0.0022, 0.006, 1);
      head.position.y = hgt;
      reed.add(head);
    }
    group.add(reed);
    reeds.push(reed);
  }

  // --- waterbending ribbon: glowing water trailing the cursor ---
  const CAP = 140;
  const rPos = new Float32Array(CAP * 3);
  const rSize = new Float32Array(CAP);
  const rGeo = new THREE.BufferGeometry();
  rGeo.setAttribute("position", new THREE.BufferAttribute(rPos, 3).setUsage(THREE.DynamicDrawUsage));
  rGeo.setAttribute("aSize", new THREE.BufferAttribute(rSize, 1).setUsage(THREE.DynamicDrawUsage));
  const rMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uPixelRatio: uniforms.uPixelRatio },
    vertexShader: /* glsl */ `
      attribute float aSize; uniform float uPixelRatio;
      void main() { gl_PointSize = aSize * uPixelRatio; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.2, d) * 0.55 + smoothstep(0.35, 0.0, d) * 0.6;
        gl_FragColor = vec4(vec3(0.6, 0.85, 1.0) * a, a);
      }`,
  });
  const ribbon = new THREE.Points(rGeo, rMat);
  ribbon.frustumCulled = false;
  let drops = []; // { x, y, vx, vy, falling }
  let bending = false;

  const toPond = (x, y) => ({ u: (x - group.position.x) / RX, v: (y - group.position.y) / RY });
  function ripple(x, y) {
    const { u, v } = toPond(x, y);
    ripples[nextRipple].set(u, v, uniforms.uTime.value);
    nextRipple = (nextRipple + 1) % MAX_RIPPLES;
  }

  return {
    group, ribbon,
    get visible() { return group.visible; },
    layout(x, y, scale, show) {
      group.position.set(x, y, group.position.z);
      group.visible = show;
    },
    // is this point (in the front layer's coordinates) over the water?
    hit(x, y) {
      if (!group.visible) return false;
      const { u, v } = toPond(x, y);
      return u * u + v * v < 1.1;
    },
    ripple,
    surge() { for (let i = 0; i < 4; i++) setTimeout(() => ripple(group.position.x + (Math.random() - 0.5) * RX, group.position.y), i * 260); },
    startBend(x, y) { bending = true; drops = drops.filter((d) => d.falling); drops.push({ x, y, vx: 0, vy: 0, falling: false }); ripple(x, y); },
    bendTo(x, y) {
      if (!bending) return;
      const last = drops[drops.length - 1];
      // fill in the gap since the last point so the ribbon stays continuous
      const from = last && !last.falling ? last : { x, y };
      const gap = Math.hypot(x - from.x, y - from.y);
      const steps = Math.max(1, Math.ceil(gap / 0.0025));
      if (!last || gap > 0.0025) for (let s = 1; s <= steps; s++) drops.push({ x: from.x + ((x - from.x) * s) / steps, y: from.y + ((y - from.y) * s) / steps, vx: 0, vy: 0, falling: false });
      const live = drops.filter((d) => !d.falling);
      for (let i = 0; i < live.length - 90; i++) live[i].falling = true; // the tail of the ribbon drips away
      while (drops.length > CAP) drops.shift();
    },
    endBend() {
      if (!bending) return;
      bending = false;
      drops.forEach((d, i) => { if (!d.falling) { d.falling = true; d.vx = (Math.random() - 0.5) * 0.05; d.vy = 0.02 + Math.random() * 0.04 - i * 0.0004; } });
    },
    // the water element: a spiral spout rises from the pond by itself, then splashes down
    spout() {
      if (!group.visible) return;
      const cx = group.position.x, cy = group.position.y;
      bending = true;
      drops = [];
      let k = 0;
      const iv = setInterval(() => {
        const a = k * 0.35, rise = Math.min(k * 0.006, 0.32);
        this.bendTo(cx + Math.cos(a) * 0.035 * (1 + rise * 2), cy + rise + Math.sin(a) * 0.012);
        if (++k > 75) { clearInterval(iv); this.endBend(); }
      }, 30);
    },
    update(dt, t, mouse) {
      dt = Math.min(dt, 0.05);
      const cx = group.position.x, cy = group.position.y;
      // the cursor in pond-plane coordinates (un-flattened)
      const over = mouse && this.hit(mouse.x, mouse.y);
      const mp = over ? { x: mouse.x - cx, y: (mouse.y - cy) / SQUASH } : null;
      koi.forEach((k, i) => {
        k.theta += dt * 0.4;
        let tx = Math.cos(k.theta) * RX * 0.45, ty = Math.sin(k.theta) * RX * 0.45;
        if (mp) { tx = mp.x + (i ? 0.014 : -0.014); ty = mp.y + (i ? -0.014 : 0.014); }
        const want = Math.atan2(ty - k.y, tx - k.x);
        const diff = ((want - k.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        k.heading += THREE.MathUtils.clamp(diff, -dt * 2.2, dt * 2.2);
        const speed = mp ? 0.055 : 0.032;
        k.x += Math.cos(k.heading) * speed * dt;
        k.y += Math.sin(k.heading) * speed * dt;
        const pr = Math.hypot(k.x, k.y), lim = RX * 0.72;
        if (pr > lim) { k.x *= lim / pr; k.y *= lim / pr; }
        // map the pond-plane position and heading to the screen: swimming toward or
        // away from you looks a bit shorter, sideways shows the whole fish
        const cs = Math.cos(k.heading), sn = Math.sin(k.heading) * SQUASH;
        k.mesh.position.set(k.x, k.y * SQUASH, 0.0012 + i * 0.0002);
        k.mesh.rotation.z = Math.atan2(sn, cs);
        k.mesh.scale.set(0.55 + 0.45 * Math.hypot(cs, sn), 0.8, 1);
        k.mesh.userData.speed.value = mp ? 1.5 : 1;
      });
      pads.forEach((p) => { p.rotation.z = p.userData.rot + Math.sin(t * 0.4 + p.userData.phase) * 0.06; });
      lotus.rotation.z = Math.sin(t * 0.5) * 0.03;
      reeds.forEach((r) => (r.rotation.z = Math.sin(t * 1.2 + r.userData.phase) * 0.08 * uniforms.uWind.value));

      // ribbon drops: falling ones get gravity and splash back into the pond
      for (const d of drops) {
        if (!d.falling) continue;
        d.vy -= 0.35 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.y < cy && d.vy < 0) { d.dead = true; if (Math.random() < 0.15) ripple(d.x, d.y); }
      }
      drops = drops.filter((d) => !d.dead);
      const n = Math.min(drops.length, CAP);
      for (let i = 0; i < n; i++) {
        const d = drops[drops.length - n + i];
        rPos.set([d.x, d.y, 0], i * 3);
        rSize[i] = d.falling ? 9 : (10 + (i / n) * 16) * (0.85 + 0.15 * Math.sin(t * 8 - i * 0.3));
      }
      rGeo.setDrawRange(0, n);
      rGeo.attributes.position.needsUpdate = true;
      rGeo.attributes.aSize.needsUpdate = true;
    },
  };
}
