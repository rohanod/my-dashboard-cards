const BUCKET = 600; // seconds: 10-minute time-weighted means, the light smoothing of every chart

/** Step history to one time-weighted mean per bucket. Non-numeric states (unavailable) leave gaps. */
export function buckets(pts, t0, t1, w = BUCKET) {
  const out = [];
  let k = 0, cur = NaN;
  while (k < pts.length && pts[k].t <= t0) cur = pts[k++].v;
  for (let b = Math.floor(t0 / w) * w; b < t1; b += w) {
    const e = Math.min(b + w, t1);
    let t = Math.max(b, t0), sum = 0, dur = 0;
    while (k < pts.length && pts[k].t < e) {
      if (Number.isFinite(cur)) { sum += cur * (pts[k].t - t); dur += pts[k].t - t; }
      cur = pts[k].v; t = pts[k].t; k++;
    }
    if (Number.isFinite(cur)) { sum += cur * (e - t); dur += e - t; }
    if (dur > 0) out.push({ t: b, v: sum / dur });
  }
  return out;
}

const cache = new Map();
/** Smoothed history of one entity. Cards share one request per entity for five minutes. */
export function history(hass, id, hours = 24) {
  const key = id + "/" + hours, hit = cache.get(key), now = Date.now();
  if (hit && now - hit.at < 300000) return hit.data;
  const start = now - hours * 3600000, climate = id.startsWith("climate."); // a thermostat keeps its reading in an attribute
  const data = hass.callWS({ type: "history/history_during_period", start_time: new Date(start).toISOString(), end_time: new Date(now).toISOString(), entity_ids: [id], minimal_response: !climate, no_attributes: !climate })
    .then((r) => buckets((r[id] ?? []).map((p) => ({ t: p.lu ?? p.lc, v: climate ? +(p.a?.current_temperature ?? NaN) : p.s === "" ? NaN : +p.s })), start / 1000, now / 1000));
  data.catch(() => cache.delete(key));
  cache.set(key, { at: now, data });
  return data;
}

/** The last few states of a door, lock or status, newest first. */
export async function changes(hass, id, hours = 168, max = 5) {
  const now = Date.now(), r = await hass.callWS({ type: "history/history_during_period", start_time: new Date(now - hours * 3600000).toISOString(), end_time: new Date(now).toISOString(), entity_ids: [id], minimal_response: true, no_attributes: true });
  // The first entry is the state at the start of the period, not a change.
  return (r[id] ?? []).filter((p, i, l) => i && p.s !== l[i - 1].s && !["unavailable", "unknown"].includes(p.s)).map((p) => ({ t: p.lc ?? p.lu, s: p.s })).slice(-max).reverse();
}

/**
 * One light preset from the config: "warm", "cool", "60%" of the way from warm to cool, 4000 (kelvin) or "#ff8800".
 * Returns the data for light.turn_on, or nothing if it makes no sense.
 */
export function preset(p, lo = 2000, hi = 6500) {
  const t = String(p).trim().toLowerCase(), at = t === "warm" ? 0 : t === "cool" ? 1 : /^\d+(\.\d+)?%$/.test(t) ? Math.min(1, parseFloat(t) / 100) : null;
  if (at !== null) return { color_temp_kelvin: Math.round(lo + (hi - lo) * at) };
  if (/^\d{4,5}k?$/.test(t)) return { color_temp_kelvin: Math.max(lo, Math.min(hi, parseInt(t))) };
  if (/^#[0-9a-f]{6}$/.test(t)) return { rgb_color: [1, 3, 5].map((i) => parseInt(t.slice(i, i + 2), 16)) };
}

/** The colour of white light at a temperature, as [r, g, b]. Tanner Helland's approximation. */
export function kelvin(k) {
  const t = k / 100, c = (v) => Math.round(Math.max(0, Math.min(255, v)));
  return [t <= 66 ? 255 : c(329.7 * (t - 60) ** -0.1332), c(t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755), t >= 66 ? 255 : t <= 19 ? 0 : c(138.52 * Math.log(t - 10) - 305.04)];
}

/** Smooth path through points already in pixels. Monotone, so it never overshoots a reading. */
export function path(p) {
  if (p.length < 2) return "";
  const n = p.length, dx = [], s = [], m = [], f = (v) => v.toFixed(1);
  for (let i = 0; i < n - 1; i++) { dx[i] = p[i + 1].x - p[i].x || 1; s[i] = (p[i + 1].y - p[i].y) / dx[i]; }
  for (let i = 0; i < n; i++) m[i] = i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : (2 * s[i - 1] * s[i]) / (s[i - 1] + s[i]);
  let d = `M${f(p[0].x)},${f(p[0].y)}`;
  for (let i = 1; i < n; i++) { const h = dx[i - 1] / 3; d += `C${f(p[i - 1].x + h)},${f(p[i - 1].y + m[i - 1] * h)} ${f(p[i].x - h)},${f(p[i].y - m[i] * h)} ${f(p[i].x)},${f(p[i].y)}`; }
  return d;
}
/** Lowest and highest value on the axis. A flat day stays flat: it covers at least minSpan. */
export function bounds(pts, minSpan = 1) {
  const v = pts.map((p) => p.v), lo = Math.min(...v), hi = Math.max(...v), half = Math.max(hi - lo, minSpan) / 2;
  return [(hi + lo) / 2 - half, (hi + lo) / 2 + half];
}
/** Axis ends in whole degrees, an even number apart and at least 4, so the middle label is whole too. */
export function degrees(pts) {
  if (!pts.length) return [0, 4];
  const v = pts.map((p) => p.v), lo = Math.floor(Math.min(...v)), hi = Math.max(Math.ceil(Math.max(...v)), lo + 4);
  return [lo, hi + ((hi - lo) % 2)];
}
/** Places values in a w x h box. */
export function scale(pts, w, h, { pad = 6, minSpan = 1, range = bounds(pts, minSpan) } = {}) {
  const [lo, hi] = range, span = hi - lo, mid = (hi + lo) / 2;
  const t0 = pts[0]?.t ?? 0, dt = (pts.at(-1)?.t ?? 1) - t0 || 1;
  return pts.map((p) => ({ ...p, x: ((p.t - t0) / dt) * w, y: h - pad - ((p.v - mid) / span + 0.5) * (h - 2 * pad) }));
}
