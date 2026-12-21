/* =========================================================
   LIVE COPENHAGEN SKY
   The site mirrors what's outside the window in Copenhagen:
   - time of day  -> how dusky or deep-night the sky is
   - moon phase   -> worked out from the date (no internet needed)
   - weather      -> from Open-Meteo (free, no API key); rain turns on rain
   ========================================================= */

const TZ = "Europe/Copenhagen";
const LAT = 55.68, LON = 12.57;

/* ---------- time of day ---------- */
export function copenhagenTime(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour").value);
  const m = Number(parts.find((p) => p.type === "minute").value);
  return { h, m, label: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}` };
}

// 1 = early evening glow, 0 = deep night. The site is always "night-ish":
// daytime visitors see the softest, warmest dusk.
export function duskAmount({ h, m }) {
  const t = h + m / 60;
  const keys = [[0, 0], [4, 0], [6, 0.55], [8, 1], [16, 1], [18.5, 0.7], [20.5, 0.35], [22.5, 0], [24, 0]];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i], [t1, v1] = keys[i + 1];
    if (t >= t0 && t <= t1) return v0 + ((t - t0) / (t1 - t0)) * (v1 - v0);
  }
  return 0;
}

/* ---------- moon phase ---------- */
// 0 = new moon, 0.5 = full, -> 1 = new again. Based on a known new moon (6 Jan 2000).
export function moonPhase(now = new Date()) {
  const SYNODIC = 29.530588853;
  const ref = Date.UTC(2000, 0, 6, 18, 14);
  const days = (now.getTime() - ref) / 86400000;
  return ((days % SYNODIC) + SYNODIC) % SYNODIC / SYNODIC;
}

export function moonPhaseName(p) {
  const names = [
    [0.03, "🌑 new moon"], [0.22, "🌒 waxing crescent"], [0.28, "🌓 first quarter"],
    [0.47, "🌔 waxing gibbous"], [0.53, "🌕 full moon"], [0.72, "🌖 waning gibbous"],
    [0.78, "🌗 last quarter"], [0.97, "🌘 waning crescent"], [1.01, "🌑 new moon"],
  ];
  return names.find(([limit]) => p < limit)[1];
}

/* ---------- weather ---------- */
// WMO weather codes -> a short label + what the scene should do
function describe(code) {
  if (code === 0) return { label: "clear skies", rain: false };
  if (code <= 2) return { label: "a few clouds", rain: false };
  if (code === 3) return { label: "cloudy", rain: false };
  if (code <= 48) return { label: "foggy", rain: false };
  if (code <= 57) return { label: "drizzle", rain: true };
  if (code <= 65) return { label: code === 61 ? "light rain" : "rain", rain: true };
  if (code <= 67) return { label: "freezing rain", rain: true };
  if (code <= 77) return { label: "snow", rain: false };
  if (code <= 82) return { label: "rain showers", rain: true };
  if (code <= 86) return { label: "snow showers", rain: false };
  return { label: "thunderstorms", rain: true };
}

export async function fetchWeather() {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=weather_code,temperature_2m&timezone=${encodeURIComponent(TZ)}`;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    const w = describe(data.current.weather_code);
    return { ...w, temp: Math.round(data.current.temperature_2m) };
  } catch {
    return null; // offline or blocked: the site simply doesn't show weather
  }
}

/* ---------- put it all together ---------- */
// onUpdate({ dusk, phase, weather, text }) is called now, then every minute
// (weather is refreshed every 15 minutes).
export function startLiveSky(onUpdate) {
  let weather = null;
  const tick = () => {
    const time = copenhagenTime();
    const phase = moonPhase();
    const bits = [`it's ${time.label} in Copenhagen`];
    if (weather) bits.push(`${weather.temp}° · ${weather.label}`);
    bits.push(moonPhaseName(phase));
    onUpdate({ dusk: duskAmount(time), phase, weather, text: bits.join(" · ") });
  };
  const refreshWeather = async () => {
    weather = await fetchWeather();
    tick();
  };
  tick();
  refreshWeather();
  setInterval(tick, 60 * 1000);
  setInterval(refreshWeather, 15 * 60 * 1000);
}
