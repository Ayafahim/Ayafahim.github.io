import * as THREE from "three";

/* =========================================================
   FIREFLIES — drift around, get curious about your cursor,
   and can be caught with a click.
   Positions are simulated here in JavaScript (not in the shader)
   so we know where each one is when you click.
   ========================================================= */
export function createFireflies(uniforms, hillY, count = 70) {
  const pos = new Float32Array(count * 3);
  const glow = new Float32Array(count);   // 0 = hidden, 1 = normal, >1 = flash
  const seed = new Float32Array(count);
  const flies = [];

  const spawnSpot = () => {
    const x = (Math.random() - 0.5) * 2.4;
    return { x, y: hillY(x) + Math.random() * 0.22 - 0.05 };
  };

  // about 1 in 6 fireflies is a "big bright" one: larger, stronger glow, a warmer gold
  const big = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const home = spawnSpot();
    flies.push({ home, x: home.x, y: home.y, vx: 0, vy: 0, s: Math.random() * 100, state: "free", timer: 0, vis: 1 });
    seed[i] = flies[i].s;
    big[i] = i % 6 === 0 ? 1 : 0;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("aGlow", new THREE.BufferAttribute(glow, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  geo.setAttribute("aBig", new THREE.BufferAttribute(big, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aSeed, aGlow, aBig; uniform float uTime, uPixelRatio, uRain;
      varying float vGlow; varying float vBig; varying float vGroup;
      void main() {
        vGroup = mod(float(gl_VertexID), 2.0);
        // big ones pulse more slowly and never fade all the way down
        float pulse = 0.5 + 0.5 * sin(uTime * (1.2 + fract(aSeed) * 1.5) * (1.0 - aBig * 0.45) + aSeed);
        pulse = mix(pulse, 0.55 + 0.45 * pulse, aBig);
        vGlow = mix(pulse, 1.0, clamp(aGlow - 1.0, 0.0, 1.0)) * min(aGlow, 1.0) * (1.0 - uRain * 0.6) + max(aGlow - 1.0, 0.0);
        vBig = aBig;
        gl_PointSize = (14.0 + 16.0 * vGlow) * (1.0 + aBig * 1.1) * uPixelRatio;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uFire;
      varying float vGlow; varying float vBig; varying float vGroup;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float core = smoothstep(0.25 - vBig * 0.08, 0.0, d);
        float halo = pow(max(1.0 - d, 0.0), 3.0 - vBig * 1.2);
        float a = (halo + core) * min(vGlow, 1.6) * (1.0 + vBig * 0.6) * (1.0 + uFire * 0.5);
        vec3 col = mix(vec3(1.0, 0.9, 0.55), vec3(1.0, 0.8, 0.38), vBig);
        // firebending: the two dragons glow ember-red and gold
        vec3 ember = mix(vec3(1.0, 0.32, 0.1), vec3(1.0, 0.72, 0.2), vGroup);
        col = mix(col, ember, uFire);
        gl_FragColor = vec4(col * a, a);
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  // element effects (set by avatar.js): fire = dragon dance, gust = swirl
  let fx = { fire: 0, gust: 0, halfW: 1 };
  const half = Math.ceil(count / 2);

  return {
    points,
    setEffects(e) { fx = e; },
    // mouse: cursor position in this layer's coordinates, or null
    update(dt, t, mouse) {
      dt = Math.min(dt, 0.05);
      // the two fire dragons: each firefly takes a spot along one of two
      // sinuous paths that chase each other through the sky
      const dragon = (i) => {
        const g = i % 2, s = Math.floor(i / 2) / half; // s: 0 = head ... 1 = tail
        const u = t * 0.9 - s * 2.4 + g * Math.PI;
        return {
          x: Math.sin(u) * fx.halfW * 0.62,
          y: 0.08 + Math.sin(u * 2.0 + g * 1.3) * 0.08 + Math.cos(u * 0.5) * 0.04,
        };
      };
      flies.forEach((f, i) => {
        if (f.state === "caught") {
          // flash, float up a little and fade out
          f.timer += dt;
          f.y += dt * 0.08;
          f.vis = Math.max(0, 2.2 - f.timer * 3.5);
          if (f.timer > 0.65) { f.state = "away"; f.timer = 6 + Math.random() * 8; f.vis = 0; }
        } else if (f.state === "away") {
          f.timer -= dt;
          if (f.timer <= 0) { // come back somewhere new, fading in
            f.home = spawnSpot(); f.x = f.home.x; f.y = f.home.y; f.vx = f.vy = 0;
            f.state = "free"; f.vis = 0;
          }
        } else {
          f.vis = Math.min(1, f.vis + dt * 0.8);
          // wander around home
          const tx = f.home.x + Math.sin(t * 0.23 + f.s) * 0.05 + Math.sin(t * 0.7 + f.s * 2) * 0.012;
          const ty = f.home.y + Math.cos(t * 0.31 + f.s * 1.3) * 0.03;
          let ax = (tx - f.x) * 1.2, ay = (ty - f.y) * 1.2;
          if (fx.fire > 0.01) {
            const d = dragon(i);
            ax += (d.x - f.x) * 14 * fx.fire - f.vx * 3 * fx.fire;
            ay += (d.y - f.y) * 14 * fx.fire - f.vy * 3 * fx.fire;
          }
          if (fx.gust > 0.01) {
            // air: a whirlwind spins everything around the middle of the scene
            const dx = f.x, dy = f.y + 0.12, r = Math.hypot(dx, dy) + 0.05;
            ax += (-dy / r) * 3.5 * fx.gust + (-dx / r) * 0.6 * fx.gust;
            ay += (dx / r) * 3.5 * fx.gust + (-dy / r) * 0.6 * fx.gust;
          }
          // curious about the cursor: drift toward it, but keep a little distance
          if (mouse) {
            const dx = mouse.x - f.x, dy = mouse.y - f.y, d = Math.hypot(dx, dy);
            if (d < 0.28 && d > 0.0001) {
              const pull = (1 - d / 0.28) * (d > 0.035 ? 2.2 : -3.0);
              ax += (dx / d) * pull; ay += (dy / d) * pull;
              // a little orbit so they circle around you
              ax += (-dy / d) * 0.6 * (1 - d / 0.28); ay += (dx / d) * 0.6 * (1 - d / 0.28);
            }
          }
          f.vx = (f.vx + ax * dt) * 0.94;
          f.vy = (f.vy + ay * dt) * 0.94;
          f.x += f.vx * dt; f.y += f.vy * dt;
        }
        pos[i * 3] = f.x; pos[i * 3 + 1] = f.y; pos[i * 3 + 2] = 0;
        glow[i] = f.vis;
      });
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aGlow.needsUpdate = true;
    },
    // try to catch a firefly near this point; returns true if one was caught
    catchAt(x, y, radius = 0.035) {
      let best = null, bestD = radius;
      for (const f of flies) {
        if (f.state !== "free" || f.vis < 0.5) continue;
        const d = Math.hypot(f.x - x, f.y - y);
        if (d < bestD) { best = f; bestD = d; }
      }
      if (!best) return false;
      best.state = "caught"; best.timer = 0; best.vis = 2.2;
      return true;
    },
  };
}

/* =========================================================
   FOREST SPIRITS — "hoshibo": little round moss sprites with a
   leaf sprout and big glowing eyes (original design, Ghibli-inspired).
   They hide behind the hill and peek out when your cursor comes
   close to where they live. Click one and it hops happily.
   ========================================================= */
const CIRCLE = new THREE.CircleGeometry(1, 32);

function makeSpirit(bodyColor) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshBasicMaterial({ color: bodyColor });
  const rimMat = new THREE.MeshBasicMaterial({ color: 0x4a3f86 });
  // a lighter copy behind the body, nudged toward the moon = soft moonlit rim
  const addFuzzy = (mat, dx, dy, z) => {
    const body = new THREE.Mesh(CIRCLE, mat);
    body.scale.set(0.024, 0.021, 1);
    body.position.set(dx, dy, z);
    g.add(body);
    // fuzzy edge: a few small bumps around the top
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.1 + 0.8 * (i / 6));
      const b = new THREE.Mesh(CIRCLE, mat);
      b.scale.setScalar(0.006);
      b.position.set(Math.cos(a) * 0.022 + dx, Math.sin(a) * 0.019 + dy, z);
      g.add(b);
    }
  };
  addFuzzy(rimMat, 0.0018, 0.0016, -0.001);
  addFuzzy(bodyMat, 0, 0, 0);
  // leaf sprout
  const leafMat = new THREE.MeshBasicMaterial({ color: 0x3c6e5a });
  const stem = new THREE.Mesh(new THREE.PlaneGeometry(0.0016, 0.012), leafMat);
  stem.position.set(0, 0.026, 0);
  const leafL = new THREE.Mesh(CIRCLE, leafMat);
  leafL.scale.set(0.006, 0.003, 1); leafL.position.set(-0.005, 0.032, 0); leafL.rotation.z = 0.5;
  const leafR = leafL.clone();
  leafR.position.x = 0.005; leafR.rotation.z = -0.5;
  g.add(stem, leafL, leafR);
  // eyes: glowing pale teal with dark pupils
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xd8fff2 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0b0c22 });
  const eyes = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    const white = new THREE.Mesh(CIRCLE, eyeMat);
    white.scale.set(0.0062, 0.0072, 1);
    const pupil = new THREE.Mesh(CIRCLE, pupilMat);
    pupil.scale.setScalar(0.0032);
    pupil.position.set(0.001 * side, -0.0005, 0.001);
    eye.add(white, pupil);
    eye.position.set(side * 0.009, 0.006, 0.002);
    g.add(eye);
    eyes.push(eye);
  }
  g.userData = { eyes, peek: 0, target: 0, hop: 0, blinkAt: 2 + Math.random() * 3, idleAt: 12 + Math.random() * 20, lastNear: -99 };
  return g;
}

export function createSpirits(hillY) {
  const group = new THREE.Group();
  // where they live (world x); a couple are near the middle so phones get one too
  const homes = [-0.42, 0.04, 0.55, 0.9];
  const spirits = homes.map((x, i) => {
    const s = makeSpirit(i % 2 ? 0x0e0f2b : 0x121232);
    s.userData.x = x;
    s.position.set(x, hillY(x) - 0.04, 0);
    s.scale.setScalar(i === 2 ? 1.15 : 1);
    group.add(s);
    return s;
  });

  const hiddenY = (s) => hillY(s.userData.x) - 0.034;
  const peekY = (s) => hillY(s.userData.x) + 0.004;

  return {
    group,
    // mouse: cursor in this layer's coordinates, or null
    update(dt, t, mouse) {
      for (const s of spirits) {
        const u = s.userData;
        u.now = t;
        const near = mouse && Math.hypot(mouse.x - u.x, mouse.y - hillY(u.x)) < 0.14;
        if (near) u.lastNear = t;
        // also peek on their own now and then, as a hint they're there
        if (t > u.idleAt) { u.lastNear = t; u.idleAt = t + 18 + Math.random() * 25; }
        u.target = t - u.lastNear < 1.6 ? 1 : 0;
        u.peek += (u.target - u.peek) * Math.min(1, dt * (u.target ? 5 : 3));
        u.hop = Math.max(0, u.hop - dt * 2.2);
        const hopY = Math.sin(u.hop * Math.PI) * 0.03;
        s.position.y = hiddenY(s) + (peekY(s) - hiddenY(s)) * u.peek + hopY;
        // look toward the cursor
        const look = mouse ? THREE.MathUtils.clamp((mouse.x - u.x) * 8, -1, 1) : 0;
        // blink every few seconds; squint happily while hopping
        let open = 1;
        if (t > u.blinkAt) { open = 0.1; if (t > u.blinkAt + 0.12) u.blinkAt = t + 2 + Math.random() * 4; }
        if (u.hop > 0) open = 0.25;
        for (const e of u.eyes) {
          e.scale.y += (open - e.scale.y) * 0.5;
          e.children[1].position.x = 0.0015 * look;
        }
        s.rotation.z = Math.sin(t * 2 + u.x * 10) * 0.05 * u.peek;
      }
    },
    // click a peeking spirit -> it hops; returns true if one was clicked
    clickAt(x, y) {
      for (const s of spirits) {
        const u = s.userData;
        if (u.peek > 0.5 && Math.hypot(x - u.x, y - (s.position.y + 0.01)) < 0.035) {
          u.hop = 1;
          u.lastNear = u.now + 1; // stay out a bit longer after being clicked
          return true;
        }
      }
      return false;
    },
  };
}
