/* =========================================================
   A LO-FI TRACK, MADE IN CODE
   Warm electric-piano chords, a soft bass, a lazy swung beat and
   vinyl crackle — all synthesized live with the Web Audio API,
   so there are no audio files and nothing to license.

   Want to use a real song instead? Put an .mp3 in this folder and
   set music.file in content.js (e.g. "my-song.mp3").
   ========================================================= */

const BPM = 74;
const BEAT = 60 / BPM;
const SWING = 0.16; // how late the off-beat 8th notes land (lazy feel)

// Fmaj7 → Em7 → Dm7 → Cmaj7, one bar each (MIDI note numbers)
const CHORDS = [
  [53, 57, 60, 64],
  [52, 55, 59, 62],
  [50, 53, 57, 60],
  [48, 52, 55, 59],
];
const BASS = [41, 40, 38, 36];

// a little melody that plays every other time round: [beat, note, length in beats]
const MELODY = [
  [0.5, 76, 1], [1.5, 72, 0.5], [2, 74, 1.5],
  [4.5, 71, 1], [5.5, 74, 0.5], [6, 76, 2],
  [8.5, 77, 0.5], [9, 76, 0.5], [9.5, 74, 1], [11, 72, 1],
  [12.5, 71, 0.5], [13, 72, 2.5],
];

const freq = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function createLofi(fileUrl) {
  // --- Option A: a real audio file ---
  if (fileUrl) {
    const audio = new Audio(fileUrl);
    audio.loop = true;
    audio.volume = 0.6;
    return {
      play() { audio.play(); },
      stop() { audio.pause(); },
    };
  }

  // --- Option B: generate the track ---
  let ctx, out, noiseBuf, crackle, timer;
  let nextTime = 0, step = 0; // step = 8th note counter

  function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();

    // master chain: warm low-pass that slowly "wobbles" like an old tape
    out = ctx.createGain();
    out.gain.value = 0;
    const tape = ctx.createBiquadFilter();
    tape.type = "lowpass";
    tape.frequency.value = 2600;
    const wob = ctx.createOscillator();
    const wobAmt = ctx.createGain();
    wob.frequency.value = 0.2;
    wobAmt.gain.value = 500;
    wob.connect(wobAmt).connect(tape.frequency);
    wob.start();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    out.connect(tape).connect(comp).connect(ctx.destination);

    // shared noise buffer for drums + crackle
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // vinyl crackle: quiet hiss plus random pops
    const popBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const pd = popBuf.getChannelData(0);
    for (let i = 0; i < pd.length; i++) pd[i] = (Math.random() * 2 - 1) * 0.015 + (Math.random() < 0.0004 ? (Math.random() * 2 - 1) * 0.6 : 0);
    crackle = ctx.createBufferSource();
    crackle.buffer = popBuf;
    crackle.loop = true;
    const crackleHP = ctx.createBiquadFilter();
    crackleHP.type = "highpass";
    crackleHP.frequency.value = 1200;
    const crackleGain = ctx.createGain();
    crackleGain.gain.value = 0.5;
    crackle.connect(crackleHP).connect(crackleGain).connect(out);
    crackle.start();
  }

  // --- instruments ---
  function keys(t, notes, dur, vel = 0.07) {
    for (const n of notes) {
      for (const [type, detune] of [["triangle", -6], ["sine", 6]]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type;
        o.frequency.value = freq(n);
        o.detune.value = detune;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vel, t + 0.015);
        g.gain.exponentialRampToValueAtTime(vel * 0.35, t + 0.5);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + dur + 0.05);
      }
    }
  }

  function bass(t, n, dur) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = freq(n);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function lead(t, n, dur) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const vib = ctx.createOscillator();
    const vibAmt = ctx.createGain();
    o.type = "sine";
    o.frequency.value = freq(n);
    vib.frequency.value = 5;
    vibAmt.gain.value = 4;
    vib.connect(vibAmt).connect(o.frequency);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.3);
    o.connect(g).connect(out);
    o.start(t); vib.start(t);
    o.stop(t + dur + 0.4); vib.stop(t + dur + 0.4);
  }

  function kick(t) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(0.55, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.4);
  }

  function noiseHit(t, type, f, q, vel, len) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    const flt = ctx.createBiquadFilter();
    flt.type = type;
    flt.frequency.value = f;
    flt.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vel, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(flt).connect(g).connect(out);
    s.start(t, Math.random() * 1.5);
    s.stop(t + len + 0.02);
  }

  const snare = (t) => noiseHit(t, "bandpass", 1700, 0.8, 0.22, 0.22);
  const hat = (t, vel) => noiseHit(t, "highpass", 7500, 0.5, vel, 0.05);

  // --- sequencer: schedules a little ahead of time for tight timing ---
  function schedule() {
    while (nextTime < ctx.currentTime + 0.15) {
      const beatInBar = (step % 8) / 2;   // 0, 0.5, 1 ... 3.5
      const bar = Math.floor(step / 8) % 4;
      const loop = Math.floor(step / 32); // one loop = 4 bars
      const offbeat = step % 2 === 1;
      const t = nextTime + (offbeat ? SWING * BEAT : 0);

      // drums
      if (beatInBar === 0 || beatInBar === 2.5) kick(t);
      if (beatInBar === 1 || beatInBar === 3) snare(t);
      if (loop > 0) hat(t, offbeat ? 0.035 : 0.06); // hats join after the intro

      // chords: on the 1 and a soft re-hit on the "and" of 2
      if (beatInBar === 0) keys(t, CHORDS[bar], BEAT * 2.6);
      if (beatInBar === 1.5) keys(t, CHORDS[bar].slice(1), BEAT * 2.2, 0.045);

      // bass
      if (beatInBar === 0) bass(t, BASS[bar], BEAT * 1.6);
      if (beatInBar === 2.5) bass(t, BASS[bar] + 7, BEAT * 1.2);

      // melody every other loop
      if (loop % 2 === 1) {
        const beatInLoop = (step % 32) / 2;
        for (const [b, n, len] of MELODY) if (b === beatInLoop) lead(t, n, len * BEAT);
      }

      nextTime += BEAT / 2;
      step++;
    }
  }

  return {
    play() {
      if (!ctx) init();
      if (ctx.state === "suspended") ctx.resume();
      out.gain.cancelScheduledValues(ctx.currentTime);
      out.gain.setTargetAtTime(0.9, ctx.currentTime, 0.4);
      if (!timer) {
        nextTime = ctx.currentTime + 0.1;
        step = 0;
        timer = setInterval(schedule, 25);
      }
    },
    stop() {
      if (!ctx) return;
      out.gain.cancelScheduledValues(ctx.currentTime);
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
      clearInterval(timer);
      timer = null;
    },
  };
}
