import * as THREE from "three";

/* =========================================================
   CONSTELLATIONS — one per project.
   Calm and faint by default (Ghibli); hovering wakes them up with
   crackling blue and purple energy (Jujutsu Kaisen).
   ========================================================= */

const PALE = new THREE.Color(0xdce1ff);
const ENERGY = new THREE.Color(0x8fb4ff);
const ENERGY_2 = new THREE.Color(0x9a6bff);

function starMaterial(pixelRatio) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uHover: { value: 0 }, uTime: { value: 0 }, uPixelRatio: { value: pixelRatio } },
    vertexShader: /* glsl */ `
      attribute float aSize; uniform float uHover, uTime, uPixelRatio;
      varying float vTw;
      void main() {
        vTw = 0.75 + 0.25 * sin(uTime * 2.0 + position.x * 40.0);
        gl_PointSize = aSize * (1.0 + uHover * 0.8) * uPixelRatio;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uHover; varying float vTw;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float core = smoothstep(0.35, 0.0, d);
        float glow = pow(max(1.0 - d, 0.0), 2.0) * (0.35 + uHover * 0.6);
        vec3 col = mix(vec3(1.0), vec3(0.75, 0.83, 1.0), uHover);
        float a = (core + glow) * vTw;
        gl_FragColor = vec4(col * a, a);
      }`,
  });
}

function auraMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uHover: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uHover, uTime; varying vec2 vUv;
      void main() {
        vec2 p = vUv - 0.5;
        float d = length(p) * 2.0;
        float flicker = 0.85 + 0.15 * sin(uTime * 13.0) * sin(uTime * 7.3);
        float a = pow(max(1.0 - d, 0.0), 2.2) * uHover * 0.55 * flicker;
        vec3 col = mix(vec3(0.56, 0.7, 1.0), vec3(0.6, 0.42, 1.0), d);
        gl_FragColor = vec4(col * a, a);
      }`,
  });
}

// a thick, soft glowing strip along one constellation line (only visible on hover)
const glowStripMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uHover: { value: 0 }, uTime: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform float uHover, uTime; varying vec2 vUv;
    void main() {
      float across = abs(vUv.y - 0.5) * 2.0;
      float core = exp(-across * 9.0);
      float soft = exp(-across * 3.0) * 0.35;
      float flow = 0.7 + 0.3 * sin(vUv.x * 30.0 - uTime * 12.0);
      vec3 col = mix(vec3(0.45, 0.62, 1.0), vec3(0.62, 0.4, 1.0), soft * 2.0);
      float a = (core + soft) * flow * uHover * 1.3;
      gl_FragColor = vec4(col * a, a);
    }`,
});

function makeGlowStrips(pts) {
  const group = new THREE.Group();
  const mat = glowStripMat();
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const len = a.distanceTo(b);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(len + 0.01, 0.028), mat);
    strip.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, -0.005);
    strip.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
    group.add(strip);
  }
  group.userData.mat = mat;
  return group;
}

export function createConstellations(scene, projects, pixelRatio) {
  const items = projects.map((project, index) => {
    const group = new THREE.Group();
    group.position.z = -8;

    const pts = project.stars.map(([x, y]) => new THREE.Vector3(x, y, 0));
    // unique star positions (a shape can return to its first star)
    const unique = pts.filter((p, i) => pts.findIndex((q) => q.distanceTo(p) < 1e-6) === i);

    const lineMat = new THREE.LineBasicMaterial({ color: PALE.clone(), transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false });
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat);

    const starGeo = new THREE.BufferGeometry().setFromPoints(unique);
    starGeo.setAttribute("aSize", new THREE.Float32BufferAttribute(unique.map((_, i) => (i === 0 ? 11 : 8)), 1));
    const starMat = starMaterial(pixelRatio);
    const stars = new THREE.Points(starGeo, starMat);

    // bounds, used for hover and label placement
    const box = new THREE.Box3().setFromPoints(unique);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());

    const aura = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), auraMaterial());
    aura.position.copy(center);
    aura.position.z = -0.01;
    aura.scale.setScalar(Math.max(size.x, size.y) * 2.2 + 0.08);

    // crackling energy: short jagged bolts, re-drawn many times a second
    const BOLTS = 7, SEGS = 4;
    const crackleGeo = new THREE.BufferGeometry();
    crackleGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(BOLTS * SEGS * 2 * 3), 3));
    crackleGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(BOLTS * SEGS * 2 * 3), 3));
    const crackleMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const crackle = new THREE.LineSegments(crackleGeo, crackleMat);

    const strips = makeGlowStrips(pts);

    group.add(aura, strips, line, stars, crackle);
    scene.add(group);

    return { project, index, group, line, stars, pts, unique, lineMat, starMat, aura, strips, crackle, crackleGeo, crackleMat, box, center, size, hover: 0, nextBolt: 0, BOLTS, SEGS };
  });

  function regenerateBolts(it) {
    const pos = it.crackleGeo.attributes.position.array;
    const col = it.crackleGeo.attributes.color.array;
    let k = 0;
    for (let b = 0; b < it.BOLTS; b++) {
      // half the bolts run along the constellation lines, half shoot outward
      const a = it.pts[Math.floor(Math.random() * (it.pts.length - 1))];
      const next = it.pts[it.pts.indexOf(a) + 1] || a;
      const along = b % 2 === 0;
      let x = a.x, y = a.y;
      const dir = along
        ? new THREE.Vector2(next.x - a.x, next.y - a.y).multiplyScalar(1 / it.SEGS)
        : new THREE.Vector2(Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(0.012);
      const c = Math.random() < 0.55 ? ENERGY : ENERGY_2;
      for (let s = 0; s < it.SEGS; s++) {
        const nx = x + dir.x + (Math.random() - 0.5) * 0.012;
        const ny = y + dir.y + (Math.random() - 0.5) * 0.012;
        pos.set([x, y, 0.005, nx, ny, 0.005], k * 6);
        col.set([c.r, c.g, c.b, c.r, c.g, c.b], k * 6);
        x = nx; y = ny; k++;
      }
    }
    it.crackleGeo.attributes.position.needsUpdate = true;
    it.crackleGeo.attributes.color.needsUpdate = true;
  }

  let scale = 1;
  return {
    items,

    // place constellations for the current screen width
    layout(halfW) {
      scale = THREE.MathUtils.clamp(halfW / 0.8, 0.6, 1.25);
      for (const it of items) {
        const sx = it.project.x * halfW * 0.82 - it.center.x * scale;
        // content.js uses y = 0 (just above the hills) to 1.6 (top of the sky)
        const wy = -0.05 + it.project.y * 0.55;
        it.group.position.set(Math.max(-halfW + 0.04, Math.min(sx, halfW - it.size.x * scale - 0.04)), wy, -8);
        it.group.scale.setScalar(scale);
      }
    },

    // opening animation: p goes 0 -> 1; each constellation draws itself
    // star by star, one after another. Returns how "done" each one is (0..1).
    setIntro(p) {
      return items.map((it) => {
        const local = THREE.MathUtils.clamp((p - 0.3 - it.index * 0.1) / 0.35, 0, 1);
        const n = local >= 1 ? it.pts.length : Math.floor(local * it.pts.length);
        it.line.geometry.setDrawRange(0, n);
        it.stars.geometry.setDrawRange(0, Math.min(it.unique.length, n));
        return local;
      });
    },

    // which constellation is under this world point? (-1 = none)
    hitTest(wx, wy) {
      for (const it of items) {
        const lx = (wx - it.group.position.x) / scale, ly = (wy - it.group.position.y) / scale;
        const m = 0.035;
        if (lx > it.box.min.x - m && lx < it.box.max.x + m && ly > it.box.min.y - m && ly < it.box.max.y + m) return it.index;
      }
      return -1;
    },

    // world position of a label (just under the constellation)
    labelPoint(it) {
      return new THREE.Vector3(it.group.position.x + it.center.x * scale, it.group.position.y + it.box.min.y * scale - 0.025, 0);
    },

    update(t, hovered) {
      for (const it of items) {
        const target = it.index === hovered ? 1 : 0;
        it.hover += (target - it.hover) * 0.12;
        const h = it.hover;
        it.lineMat.color.copy(PALE).lerp(ENERGY, h);
        it.lineMat.opacity = 0.28 + h * 0.65;
        it.starMat.uniforms.uHover.value = h;
        it.starMat.uniforms.uTime.value = t;
        it.aura.material.uniforms.uHover.value = h;
        it.aura.material.uniforms.uTime.value = t;
        it.strips.userData.mat.uniforms.uHover.value = h;
        it.strips.userData.mat.uniforms.uTime.value = t;
        it.crackleMat.opacity = h * (0.55 + Math.random() * 0.45);
        if (h > 0.02 && t > it.nextBolt) {
          regenerateBolts(it);
          it.nextBolt = t + 0.06 + Math.random() * 0.06;
        }
      }
    },
  };
}
