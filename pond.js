import * as THREE from "three";

/* =========================================================
   TUI AND LA: a moonlit koi pond (Avatar: The Last Airbender nod)
   - a white koi and a black koi circle each other like yin and yang
   - they follow your cursor when it's over the water
   - click the water for ripples
   - click and drag from the pond to WATERBEND a glowing ribbon of
     water that follows you, then falls back with a splash
   All shapes are drawn in code in the same painted style as the scene.
   ========================================================= */

const RX = 0.15, RY = 0.036; // pond radius (wide and flat = seen at an angle)
const MAX_RIPPLES = 6;

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;

function makeKoi(body, spot, outline) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshBasicMaterial({ color: body, transparent: true, opacity: 0.92 });
  const spotMat = new THREE.MeshBasicMaterial({ color: spot, transparent: true, opacity: 0.92 });
  // teardrop body, head pointing +x
  const s = new THREE.Shape();
  s.moveTo(0.016, 0);
  s.bezierCurveTo(0.015, 0.0062, -0.004, 0.0062, -0.013, 0.0015);
  s.lineTo(-0.013, -0.0015);
  s.bezierCurveTo(-0.004, -0.0062, 0.015, -0.0062, 0.016, 0);
  const bodyGeo = new THREE.ShapeGeometry(s);
  // a soft pale outline so the dark koi still reads against dark water
  if (outline) {
    const o = new THREE.Mesh(bodyGeo, new THREE.MeshBasicMaterial({ color: outline, transparent: true, opacity: 0.75 }));
    o.scale.set(1.12, 1.3, 1);
    o.position.set(-0.0008, 0, -0.0006);
    g.add(o);
  }
  g.add(new THREE.Mesh(bodyGeo, bodyMat));
  // yin-yang spot
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0026, 20), spotMat);
  dot.position.set(0.004, 0, 0.0005);
  g.add(dot);
  // side fins
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.CircleGeometry(1, 16), bodyMat);
    fin.scale.set(0.0035, 0.0016, 1);
    fin.position.set(0.006, side * 0.005, -0.0005);
    fin.rotation.z = side * 0.7;
    g.add(fin);
  }
  // flowing tail (flutters while swimming)
  const tail = new THREE.Group();
  const ts = new THREE.Shape();
  ts.moveTo(0, 0);
  ts.quadraticCurveTo(-0.006, 0.006, -0.012, 0.007);
  ts.quadraticCurveTo(-0.009, 0, -0.012, -0.007);
  ts.quadraticCurveTo(-0.006, -0.006, 0, 0);
  tail.add(new THREE.Mesh(new THREE.ShapeGeometry(ts), bodyMat));
  tail.position.x = -0.012;
  g.add(tail);
  g.userData.tail = tail;
  return g;
}

export function createPond(uniforms) {
  const group = new THREE.Group();

  // --- water: dark violet, reflecting the lighter sky near the far edge ---
  const waterMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: uniforms.uTime, uDusk: uniforms.uDusk },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      uniform float uTime, uDusk; varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        vec3 deep = vec3(0.05, 0.06, 0.17), shallow = vec3(0.13, 0.12, 0.3);
        vec3 col = mix(deep, shallow, smoothstep(0.2, 1.0, r));
        vec3 skyRef = mix(vec3(0.32, 0.25, 0.55), vec3(0.7, 0.45, 0.55), uDusk * 0.6);
        col = mix(col, skyRef, smoothstep(-0.1, 0.95, p.y) * 0.45);
        gl_FragColor = vec4(col, smoothstep(1.0, 0.94, r));
      }`,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(RX * 2, RY * 2), waterMat);
  group.add(water);

  // --- koi swimming under the surface ---
  const tui = makeKoi(0xf6f1e6, 0x17162e); // white koi, dark spot
  const la = makeKoi(0x17162e, 0xf6f1e6, 0x8f86d8); // dark koi, white spot, moonlit outline
  const koi = [tui, la].map((m, i) => {
    m.position.z = 0.001;
    m.scale.setScalar(0.9);
    group.add(m);
    return { mesh: m, x: 0, y: 0, heading: i * Math.PI, theta: i * Math.PI };
  });

  // --- surface: ripples, a shimmering moon reflection, sparkles ---
  const ripples = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector3(0, 0, -99));
  let nextRipple = 0;
  const surfaceMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: uniforms.uTime, uRipples: { value: ripples } },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uRipples[${MAX_RIPPLES}]; varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float a = 0.0;
        // moon reflection: a broken, wavy column of light
        float wob = sin(p.y * 22.0 + uTime * 1.6) * 0.05 + sin(p.y * 47.0 - uTime * 2.3) * 0.025;
        float col = exp(-pow((p.x - 0.42 + wob) * 7.0, 2.0)) * smoothstep(1.0, -0.6, p.y);
        float breaks = step(0.35, fract(p.y * 9.0 + uTime * 0.25 + sin(p.x * 5.0)));
        a += col * breaks * 0.55;
        // expanding ripple rings
        for (int i = 0; i < ${MAX_RIPPLES}; i++) {
          float age = uTime - uRipples[i].z;
          if (age < 0.0 || age > 2.6) continue;
          float d = length(p - uRipples[i].xy);
          float rad = age * 0.55;
          float ring = smoothstep(0.05, 0.0, abs(d - rad)) + 0.6 * smoothstep(0.04, 0.0, abs(d - rad * 0.6));
          a += ring * (1.0 - age / 2.6) * 0.5;
        }
        // tiny sparkles
        a += step(0.985, h(p * vec2(60.0, 18.0) + floor(uTime * 2.0))) * 0.35;
        a *= smoothstep(1.0, 0.85, r);
        gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * a, a);
      }`,
  });
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(RX * 2, RY * 2), surfaceMat);
  surface.position.z = 0.002;
  group.add(surface);

  // --- a few stones and reeds around the edge ---
  const stoneMat = new THREE.MeshBasicMaterial({ color: 0x0d0e27 });
  const rimMat = new THREE.MeshBasicMaterial({ color: 0x2c2758 });
  [[-0.95, 0.15, 0.012], [-0.7, -0.75, 0.016], [0.6, -0.85, 0.014], [0.98, -0.1, 0.01], [0.15, -1.0, 0.011]].forEach(([u, v, s]) => {
    const rim = new THREE.Mesh(new THREE.CircleGeometry(1, 20), rimMat);
    rim.scale.set(s, s * 0.55, 1);
    rim.position.set(u * RX + 0.0012, v * RY + 0.001, 0.0028);
    const st = new THREE.Mesh(new THREE.CircleGeometry(1, 20), stoneMat);
    st.scale.set(s, s * 0.55, 1);
    st.position.set(u * RX, v * RY, 0.003);
    group.add(rim, st);
  });
  for (let i = 0; i < 7; i++) {
    const reed = new THREE.Mesh(new THREE.PlaneGeometry(0.0016, 0.03 + Math.random() * 0.025), stoneMat);
    reed.geometry.translate(0, reed.geometry.parameters.height / 2, 0);
    reed.position.set(-RX * (0.85 + Math.random() * 0.15), (Math.random() - 0.3) * RY, 0.003);
    reed.rotation.z = (Math.random() - 0.5) * 0.4;
    reed.userData.phase = Math.random() * 6;
    group.add(reed);
  }
  const reeds = group.children.filter((c) => c.userData.phase !== undefined);

  // --- waterbending ribbon: glowing water drops trailing the cursor ---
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
  ribbon.position.z = 0.01;
  let drops = []; // { x, y, vx, vy, falling }
  let bending = false;

  // pond-local helpers (the pond group is moved to its spot by layout())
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
      group.scale.setScalar(scale);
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
      // koi: circle each other, or follow the cursor when it's over the pond
      const over = mouse && this.hit(mouse.x, mouse.y);
      koi.forEach((k, i) => {
        k.theta += dt * 0.45;
        const cx = group.position.x, cy = group.position.y;
        let tx = cx + Math.cos(k.theta) * RX * 0.45, ty = cy + Math.sin(k.theta) * RY * 0.45;
        if (over) { tx = mouse.x + (i ? 0.012 : -0.012); ty = mouse.y + (i ? -0.004 : 0.004); }
        // steer toward the target
        const lx = k.x || cx, ly = k.y || cy;
        const want = Math.atan2((ty - ly) * 2.5, tx - lx);
        let diff = ((want - k.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        k.heading += THREE.MathUtils.clamp(diff, -dt * 2.6, dt * 2.6);
        const speed = over ? 0.05 : 0.03;
        k.x = lx + Math.cos(k.heading) * speed * dt;
        k.y = ly + Math.sin(k.heading) * speed * dt * 0.4;
        // stay inside the pond
        const pu = (k.x - cx) / (RX * 0.8), pv = (k.y - cy) / (RY * 0.7), pr = Math.hypot(pu, pv);
        if (pr > 1) { k.x = cx + (pu / pr) * RX * 0.8; k.y = cy + (pv / pr) * RY * 0.7; }
        k.mesh.position.set(k.x - cx, k.y - cy, 0.001);
        k.mesh.rotation.z = k.heading;
        k.mesh.scale.y = 0.9 * (0.55 + 0.45 * Math.abs(Math.cos(k.heading))); // foreshortened by the angle
        k.mesh.userData.tail.rotation.z = Math.sin(t * 9 + i * 2) * 0.35;
      });
      reeds.forEach((r) => (r.rotation.z = Math.sin(t * 1.2 + r.userData.phase) * 0.08 * uniforms.uWind.value));

      // ribbon drops: falling ones get gravity and splash back into the pond
      for (const d of drops) {
        if (!d.falling) continue;
        d.vy -= 0.35 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.y < group.position.y && d.vy < 0) { d.dead = true; if (Math.random() < 0.15) ripple(d.x, d.y); }
      }
      drops = drops.filter((d) => !d.dead);
      const n = Math.min(drops.length, CAP);
      for (let i = 0; i < n; i++) {
        const d = drops[drops.length - n + i];
        rPos.set([d.x, d.y, 0], i * 3);
        // the ribbon gently swells and is thickest toward the cursor end
        rSize[i] = d.falling ? 9 : (10 + (i / n) * 16) * (0.85 + 0.15 * Math.sin(t * 8 - i * 0.3));
      }
      rGeo.setDrawRange(0, n);
      rGeo.attributes.position.needsUpdate = true;
      rGeo.attributes.aSize.needsUpdate = true;
    },
  };
}
