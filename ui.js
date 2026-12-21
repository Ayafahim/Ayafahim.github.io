/* =========================================================
   PANELS (about / projects / music / contact) and SOUND
   ========================================================= */

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const chips = (list) => `<div class="chips">${list.map((t) => `<span>${esc(t)}</span>`).join("")}</div>`;

// music: { isOn(), toggle() } so the music panel can play/pause the song
export function createPanels(site, { onOpenProject, music } = {}) {
  const backdrop = document.getElementById("panel-backdrop");
  const panel = backdrop.querySelector(".panel");
  const body = document.getElementById("panel-body");
  let lastFocus = null;

  const views = {
    about() {
      const a = site.about;
      return `<h2 id="panel-title">${esc(a.title)}</h2>
        ${a.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}
        <h3>things i love</h3>${chips(a.likes)}
        <h3>tools i use</h3>${chips(a.skills)}
        <h3>where i've been</h3>
        ${site.experience.map((j) => `<div class="job"><b>${esc(j.role)}</b> @ ${esc(j.company)} <small>· ${esc(j.dates)}</small><br>${esc(j.note)}</div>`).join("")}
        ${site.education ? `<h3>education</h3>${site.education.map((e) => `<div class="job"><b>${esc(e.title)}</b> @ ${esc(e.school)} <small>· ${esc(e.dates)}</small></div>`).join("")}` : ""}
        ${a.languages ? `<h3>languages</h3>${chips(a.languages)}` : ""}`;
    },
    projects() {
      return `<h2 id="panel-title">✦ projects</h2>
        <p>Each one is a constellation in the sky. Here they all are in one place.</p>
        ${site.projects.map((p, i) => `<button class="list-btn" data-project="${i}"><b>${esc(p.name)}</b><small>${esc(p.description)}</small></button>`).join("")}`;
    },
    project(i) {
      const p = site.projects[i];
      return `<h2 id="panel-title">✦ ${esc(p.name)}</h2>
        <p>${esc(p.description)}</p>
        ${chips(p.tags)}
        ${p.link ? `<p style="margin-top:16px"><a href="${esc(p.link)}" target="_blank" rel="noopener">view on GitHub ↗</a></p>` : ""}`;
    },
    music() {
      const m = site.music;
      const on = music?.isOn();
      return `<h2 id="panel-title">♪ music</h2>
        <h3>${on ? "now playing" : "paused"} ${on ? `<span class="eq"><i></i><i></i><i></i></span>` : ""}</h3>
        <div class="now-playing">
          <div class="cover"></div>
          <div style="flex:1"><b style="color:#fff">${esc(m.song)}</b><br><small>${esc(m.artist)}</small></div>
          <button class="play-btn" id="panel-play" aria-label="${on ? "Pause" : "Play"}">${on ? "❚❚" : "▶"}</button>
        </div>`;
    },
    contact() {
      const c = site.contact;
      return `<h2 id="panel-title">✉ say hi</h2>
        <p>My inbox is always open, whether it's about a project, an idea, or a show I should watch.</p>
        <p><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></p>
        <p>${c.links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`).join(" · ")}</p>`;
    },
  };

  function open(view, arg) {
    lastFocus = document.activeElement;
    body.innerHTML = views[view](arg);
    panel.classList.remove("energy");
    if (view === "project") {
      void panel.offsetWidth; // restart the energy-burst animation
      panel.classList.add("energy");
      onOpenProject?.(arg);
    }
    backdrop.hidden = false;
    document.getElementById("panel-close").focus();
  }

  function close() {
    backdrop.hidden = true;
    lastFocus?.focus?.();
  }

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
    const btn = e.target.closest("[data-project]");
    if (btn) open("project", Number(btn.dataset.project));
    if (e.target.closest("#panel-play")) {
      music?.toggle();
      body.innerHTML = views.music();
      document.getElementById("panel-play").focus();
    }
  });
  document.getElementById("panel-close").addEventListener("click", close);
  window.addEventListener("keydown", (e) => { if (e.key === "Escape" && !backdrop.hidden) close(); });
  document.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => open(b.dataset.open)));

  return {
    open, close,
    get isOpen() { return !backdrop.hidden; },
    // keep the music panel in sync if the side button is used while it's open
    refreshMusic() { if (!backdrop.hidden && document.getElementById("panel-play")) body.innerHTML = views.music(); },
  };
}

/* ---------- Ambient sound, generated in the browser (no audio files) ----------
   Sound on + rain off: a soft night breeze.  Sound on + rain on: rainfall. */
export function createAmbience() {
  let ctx, wind, rain, master;

  function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02; // brownish noise for the breeze
        d[i] = ch === 0 ? white * 0.5 + last * 2 : white * 0.5 - last * 2;
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    // breeze: very low, slowly swelling
    const windLP = ctx.createBiquadFilter();
    windLP.type = "lowpass";
    windLP.frequency.value = 420;
    wind = ctx.createGain();
    wind.gain.value = 0;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.08;
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain).connect(windLP.frequency);
    lfo.start();
    src.connect(windLP).connect(wind).connect(master);

    // rain: bright filtered hiss
    const rainHP = ctx.createBiquadFilter();
    rainHP.type = "highpass";
    rainHP.frequency.value = 500;
    const rainLP = ctx.createBiquadFilter();
    rainLP.type = "lowpass";
    rainLP.frequency.value = 5200;
    rain = ctx.createGain();
    rain.gain.value = 0;
    src.connect(rainHP).connect(rainLP).connect(rain).connect(master);

    src.start();
  }

  const ramp = (param, v, secs = 1.5) => {
    param.cancelScheduledValues(ctx.currentTime);
    param.setTargetAtTime(v, ctx.currentTime, secs / 3);
  };

  return {
    set(soundOn, rainOn) {
      if (!soundOn && !ctx) return;
      if (!ctx) init();
      if (ctx.state === "suspended") ctx.resume();
      ramp(master.gain, soundOn ? 1 : 0);
      ramp(wind.gain, rainOn ? 0.12 : 0.35, 2.5);
      ramp(rain.gain, rainOn ? 0.18 : 0, 2.5);
    },
  };
}
