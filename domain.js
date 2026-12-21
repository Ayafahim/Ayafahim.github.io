/* =========================================================
   DOMAIN EXPANSION: INFINITE SKY  (a Jujutsu Kaisen easter egg)
   Triggers: click the moon 5 times quickly, or type "domain".
   The sky collapses into a swirling starry void with blue and
   purple energy, a title slams in, then everything calms back down.
   ========================================================= */

const DURATION = 5.2; // seconds, matches the CSS animations

export function createDomain(uniforms) {
  const overlay = document.getElementById("domain");
  const canvas = document.getElementById("sky");
  let time = -1; // -1 = not running

  function boom() {
    // a deep impact + rising shimmer, synthesized (only plays after a click/keypress)
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const now = ctx.currentTime;
      const out = ctx.createGain();
      out.gain.value = 0.5;
      out.connect(ctx.destination);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(90, now);
      o.frequency.exponentialRampToValueAtTime(30, now + 1.2);
      g.gain.setValueAtTime(0.9, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
      o.connect(g).connect(out);
      o.start(now); o.stop(now + 1.7);
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        const s = ctx.createOscillator();
        const sg = ctx.createGain();
        s.type = "triangle";
        s.frequency.value = f;
        sg.gain.setValueAtTime(0, now + 0.3 + i * 0.12);
        sg.gain.linearRampToValueAtTime(0.06, now + 0.4 + i * 0.12);
        sg.gain.exponentialRampToValueAtTime(0.001, now + 3.5);
        s.connect(sg).connect(out);
        s.start(now + 0.3 + i * 0.12); s.stop(now + 3.6);
      });
      setTimeout(() => ctx.close(), 4000);
    } catch { /* no audio available: the visuals still play */ }
  }

  return {
    get active() { return time >= 0; },
    trigger(withSound) {
      if (time >= 0) return;
      time = 0;
      overlay.hidden = false;
      // restart CSS animations
      overlay.querySelectorAll("*").forEach((el) => { el.style.animation = "none"; void el.offsetWidth; el.style.animation = ""; });
      setTimeout(() => { canvas.classList.remove("domain-flash"); void canvas.offsetWidth; canvas.classList.add("domain-flash"); }, 250);
      if (withSound) boom();
    },
    update(dt) {
      if (time < 0) return;
      time += dt;
      const t = time;
      let v;
      if (t < 0.25) v = 0;
      else if (t < 0.9) v = (t - 0.25) / 0.65;
      else if (t < 4.0) v = 1;
      else v = Math.max(0, 1 - (t - 4.0) / 1.2);
      uniforms.uDomain.value = v * v * (3 - 2 * v); // smooth in and out
      if (t > DURATION) {
        time = -1;
        uniforms.uDomain.value = 0;
        overlay.hidden = true;
        canvas.classList.remove("domain-flash");
      }
    },
  };
}
