import * as THREE from "three";
import { site } from "./content.js";
import { createScene } from "./scene.js";
import { createConstellations } from "./constellations.js";
import { createPanels, createAmbience } from "./ui.js";
import { createLofi } from "./music.js";
import { startLiveSky } from "./live.js";
import { createDomain } from "./domain.js";

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Fill in the text from content.js ---------- */
document.getElementById("hero-kana").textContent = site.kana;
document.getElementById("hero-tagline").textContent = site.tagline;
document.title = `${site.name} · under the aurora`;
// the name is split into letters so it can "write itself" during the intro
const nameEl = document.getElementById("hero-name");
nameEl.setAttribute("aria-label", `hi, i'm ${site.name}`);
[...`hi, i'm ${site.name}`].forEach((ch, i) => {
  const span = document.createElement("span");
  span.className = "ch";
  span.style.setProperty("--i", i);
  span.setAttribute("aria-hidden", "true");
  span.textContent = ch === " " ? "\u00a0" : ch;
  nameEl.appendChild(span);
});

/* ---------- Scene ---------- */
const world = createScene(document.getElementById("sky"));
const constellations = createConstellations(world.scene, site.projects, world.uniforms.uPixelRatio.value);
const domain = createDomain(world.uniforms);
const ambience = createAmbience();
const lofi = createLofi(site.music.file);
let musicOn = false;
function setMusic(on) {
  musicOn = on;
  on ? lofi.play() : lofi.stop();
  const btn = document.getElementById("music-toggle");
  btn.setAttribute("aria-pressed", on);
  btn.textContent = on ? "♪ music: on" : "♪ music: off";
  panels.refreshMusic();
}
const panels = createPanels(site, { music: { isOn: () => musicOn, toggle: () => setMusic(!musicOn) } });
document.getElementById("music-toggle").addEventListener("click", () => setMusic(!musicOn));

// one label element per constellation
const labelsEl = document.getElementById("labels");
const labels = constellations.items.map((it) => {
  const span = document.createElement("span");
  span.textContent = it.project.name;
  labelsEl.appendChild(span);
  return span;
});
const tooltip = document.getElementById("tooltip");

function onResize() {
  world.resize();
  constellations.layout(world.halfW);
}
window.addEventListener("resize", onResize);
onResize();

/* ---------- Input ---------- */
const mouse = { x: 0, y: 0, px: -1, py: -1 }; // x/y: -1..1, px/py: pixels
window.addEventListener("pointermove", (e) => {
  mouse.px = e.clientX;
  mouse.py = e.clientY;
  mouse.x = (e.clientX / innerWidth) * 2 - 1;
  mouse.y = -(e.clientY / innerHeight) * 2 + 1;
});

// screen pixel -> world point
const toWorld = (px, py) => ({
  x: (px / innerWidth - 0.5) * 2 * world.halfW,
  y: world.camera.position.y + (0.5 - py / innerHeight),
});
// world point -> screen pixel
const toScreen = (v) => ({
  x: (v.x / (2 * world.halfW) + 0.5) * innerWidth,
  y: (0.5 - (v.y - world.camera.position.y)) * innerHeight,
});

let hovered = -1;
let overMoon = false;
function pick(px, py) {
  const w = toWorld(px, py);
  hovered = constellations.hitTest(w.x, w.y);
  const m = world.moon.position;
  overMoon = hovered < 0 && Math.hypot(w.x - m.x, w.y - m.y) < world.moon.userData.radius * world.moon.scale.x * 1.3;
  document.body.style.cursor = hovered >= 0 || overMoon ? "pointer" : "";
}

/* ---------- Firefly counter (remembered between visits) ---------- */
const counterEl = document.getElementById("firefly-count");
let caught = 0;
try { caught = Number(localStorage.getItem("fireflies") || 0); } catch {}
function showCount(pop) {
  if (!caught) return;
  counterEl.hidden = false;
  counterEl.textContent = `✦ ${caught} ${caught === 1 ? "firefly" : "fireflies"} caught`;
  if (pop) { counterEl.classList.remove("pop"); void counterEl.offsetWidth; counterEl.classList.add("pop"); }
}
showCount(false);

/* ---------- Waterbending: press on the koi pond and drag ---------- */
const sceneBusy = (e) => panels.isOpen || domain.active || !introDone || e.target.closest?.("button, a, .panel-backdrop");
let bendFrom = null, suppressClick = false;
window.addEventListener("pointerdown", (e) => {
  if (sceneBusy(e)) return;
  const w = toWorld(e.clientX, e.clientY);
  if (!world.pondHit(w.x, w.y)) return;
  bendFrom = { x: e.clientX, y: e.clientY };
  world.startBend(w.x, w.y);
  document.body.style.cursor = "grabbing";
});
window.addEventListener("pointermove", (e) => {
  if (!bendFrom) return;
  const w = toWorld(e.clientX, e.clientY);
  world.bendTo(w.x, w.y);
});
window.addEventListener("pointerup", (e) => {
  if (!bendFrom) return;
  suppressClick = Math.hypot(e.clientX - bendFrom.x, e.clientY - bendFrom.y) > 8;
  bendFrom = null;
  world.endBend();
  document.body.style.cursor = "";
});
// the four elements (typed words) shouldn't fire while a panel or the intro is up
world.setBlocked(() => panels.isOpen || domain.active || !introDone);

/* ---------- Clicks / taps on the scene ---------- */
let moonClicks = 0, moonTimer = null;
window.addEventListener("click", (e) => {
  if (suppressClick) { suppressClick = false; return; } // that was a waterbending drag
  if (panels.isOpen || domain.active || e.target.closest("button, a, .panel-backdrop")) return;
  if (!introDone) { skipIntro(); return; }
  const w = toWorld(e.clientX, e.clientY);

  // 1) fireflies  2) forest spirits  3) the pond  4) constellations  5) the moon
  if (world.catchFirefly(w.x, w.y)) {
    caught++;
    try { localStorage.setItem("fireflies", caught); } catch {}
    showCount(true);
    return;
  }
  if (world.pokeSpirit(w.x, w.y)) return;
  if (world.pondHit(w.x, w.y)) return; // the press already made a ripple
  pick(e.clientX, e.clientY);
  if (hovered >= 0) { panels.open("project", hovered); return; }
  if (overMoon) {
    // a single click opens "about"; 5 quick clicks unleash the Domain Expansion
    moonClicks++;
    clearTimeout(moonTimer);
    if (moonClicks >= 5) { moonClicks = 0; domain.trigger(true); return; }
    moonTimer = setTimeout(() => { if (moonClicks < 5) panels.open("about"); moonClicks = 0; }, 380);
  }
});

// secret word: type "domain" anywhere
let typed = "";
window.addEventListener("keydown", (e) => {
  if (e.key.length !== 1 || e.target.closest?.("input, textarea")) return;
  typed = (typed + e.key.toLowerCase()).slice(-6);
  if (typed === "domain" && !panels.isOpen) { typed = ""; domain.trigger(true); }
});

/* ---------- Looking up ----------
   Like tilting your head: scroll UP (or swipe DOWN on a phone, or press ↑)
   to look higher into the sky, and scroll down to come back to the hills. */
const hero = document.getElementById("hero");
const hint = document.getElementById("hint");
const LOOK_MAX = 1.05;
let camY = 0, look = 0;
const lookBy = (d) => { look = THREE.MathUtils.clamp(look + d, 0, LOOK_MAX); };
const inPanel = (e) => e.target.closest?.(".panel-backdrop");

window.addEventListener("wheel", (e) => {
  if (inPanel(e) || domain.active) return; // let panels scroll their own text
  const px = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? innerHeight : 1);
  lookBy(-px / 1400);
}, { passive: true });

let touchY = null;
window.addEventListener("touchstart", (e) => { touchY = inPanel(e) ? null : e.touches[0].clientY; }, { passive: true });
window.addEventListener("touchmove", (e) => {
  if (touchY === null) return;
  const y = e.touches[0].clientY;
  lookBy(((y - touchY) / innerHeight) * 1.3); // drag the sky down to see above
  touchY = y;
}, { passive: true });
window.addEventListener("touchend", () => { touchY = null; });

window.addEventListener("keydown", (e) => {
  if (panels.isOpen) return;
  const step = { ArrowUp: 0.15, PageUp: 0.5, ArrowDown: -0.15, PageDown: -0.5, Home: -LOOK_MAX, End: LOOK_MAX }[e.key];
  if (step !== undefined) { e.preventDefault(); lookBy(step); }
});

/* ---------- Rain + sound toggles ---------- */
let rainOn = false, soundOn = false, rainTouched = false;
const rainBtn = document.getElementById("rain-toggle");
const soundBtn = document.getElementById("sound-toggle");
function setRain(on, live = false) {
  rainOn = on;
  rainBtn.setAttribute("aria-pressed", on);
  rainBtn.textContent = on ? (live ? "🌧 rain: on (live)" : "🌧 rain: on") : "🌧 rain: off";
  world.setRain(on);
  ambience.set(soundOn, on);
}
rainBtn.addEventListener("click", () => { rainTouched = true; setRain(!rainOn); });
soundBtn.addEventListener("click", () => {
  soundOn = !soundOn;
  soundBtn.setAttribute("aria-pressed", soundOn);
  soundBtn.textContent = soundOn ? "🔊 sound: on" : "🔇 sound: off";
  ambience.set(soundOn, rainOn);
});

/* ---------- Live Copenhagen sky ---------- */
const liveEl = document.getElementById("live-status");
let liveDusk = 0.3;
startLiveSky(({ dusk, phase, weather, text }) => {
  liveDusk = dusk;
  world.uniforms.uMoonPhase.value = phase;
  liveEl.textContent = text;
  // if it's really raining in Copenhagen, it rains here too (unless you've chosen yourself)
  if (weather && !rainTouched && weather.rain !== rainOn) setRain(weather.rain, true);
});

/* ---------- Opening animation ----------
   0.0s dusk, no stars -> stars switch on one by one, the sky deepens
   to tonight's real darkness -> the name writes itself -> each
   constellation draws itself -> everything else fades in.
   Click anywhere to skip. */
const INTRO_LENGTH = 5.5;
let introT = reduceMotion ? INTRO_LENGTH : 0;
let introDone = false;
document.body.classList.add("intro-go");
function skipIntro() { introT = Math.max(introT, INTRO_LENGTH); }
const ease = (x) => x * x * (3 - 2 * x);

/* ---------- Animation loop ---------- */
const clock = new THREE.Clock();
let t = 0;

function frame() {
  const dt = clock.getDelta() * (reduceMotion ? 0.25 : 1);
  t += dt;

  // intro progress
  if (!introDone) {
    introT += dt;
    const p = Math.min(1, introT / INTRO_LENGTH);
    world.uniforms.uIntro.value = THREE.MathUtils.clamp((introT - 0.4) / 2.6, 0, 1);
    const done = constellations.setIntro(p);
    labels.forEach((l, i) => (l.style.opacity = done[i]));
    if (p >= 0.62 && !document.body.classList.contains("intro-done")) document.body.classList.add("intro-done");
    if (p >= 1) {
      introDone = true;
      world.uniforms.uIntro.value = 1;
      document.body.classList.add("intro-done");
      nameEl.querySelectorAll(".ch").forEach((c) => { c.style.animation = "none"; c.style.opacity = 1; c.style.transform = "none"; c.style.filter = "none"; });
    }
  }
  // the sky starts at dusk and settles to Copenhagen's real time of night
  const settle = introDone ? 1 : ease(THREE.MathUtils.clamp(introT / 3.5, 0, 1));
  const target = 1 + (liveDusk - 1) * settle;
  world.uniforms.uDusk.value += (target - world.uniforms.uDusk.value) * (introDone ? 0.02 : 0.2);

  domain.update(dt);

  camY += (look - camY) * 0.08;
  hero.style.opacity = Math.max(0, 1 - camY * 3);
  hint.style.visibility = camY > 0.15 ? "hidden" : "";

  if (mouse.px >= 0 && !panels.isOpen && introDone && !domain.active) pick(mouse.px, mouse.py);
  else { hovered = -1; overMoon = false; }

  world.setMoonHover(overMoon);
  world.update(t, camY, mouse, mouse.px >= 0 ? toWorld(mouse.px, mouse.py) : null);
  constellations.update(t, hovered);

  // move labels + tooltip with their constellations
  constellations.items.forEach((it, i) => {
    const s = toScreen(constellations.labelPoint(it));
    const half = labels[i].offsetWidth / 2 + 8; // keep labels fully on screen
    labels[i].style.left = `${Math.min(Math.max(s.x, half), innerWidth - half)}px`;
    labels[i].style.top = `${s.y}px`;
    labels[i].classList.toggle("active", i === hovered);
  });
  if (hovered >= 0 || overMoon) {
    const key = overMoon ? "moon" : String(hovered);
    if (tooltip.dataset.for !== key) {
      const title = overMoon ? "☾ about me" : `✦ ${site.projects[hovered].name}`;
      const text = overMoon ? `who I am, what I do, and what I love` : site.projects[hovered].description;
      tooltip.replaceChildren();
      const b = document.createElement("b");
      b.textContent = title;
      const small = document.createElement("small");
      small.textContent = "click to open →";
      tooltip.append(b, document.createTextNode(text), document.createElement("br"), small);
      tooltip.dataset.for = key;
    }
    const x = Math.min(mouse.px + 18, innerWidth - 260);
    tooltip.style.left = `${x}px`;
    tooltip.style.top = `${mouse.py + 18}px`;
    tooltip.hidden = false;
  } else {
    tooltip.hidden = true;
  }

  world.render();
  requestAnimationFrame(frame);
}
frame();
