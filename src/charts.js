import { html, css, svg, nothing } from "lit";
import { MdsCard, NA, num, deg, cap, register, grid, ACCENT } from "./base.js";
import { history, scale, path, bounds, degrees } from "./data.js";

const plot = css`
  .plot, .axis, .rain, .rg { direction: ltr; } /* time and temperature run left to right in every language */
  .plot { position: relative; height: var(--ph); margin-top: 12px; touch-action: pan-y; } .plot svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .dot { position: absolute; width: 12px; height: 12px; margin: -6px; border-radius: 6px; border: 2px solid var(--_card); background: var(--_ink); pointer-events: none; } .dot.now { background: var(--c); }
  .axis { display: flex; justify-content: space-between; margin-top: 6px; color: var(--_sub); font-size: 12px; font-variant-numeric: tabular-nums; }
  .tip { position: absolute; top: -6px; translate: -50% -100%; padding: 5px 10px; border-radius: 12px; background: var(--_ink); color: var(--_card); font-size: 12px; white-space: nowrap; pointer-events: none; font-variant-numeric: tabular-nums; }
  .chart { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 8px; }
  .chart .y { display: flex; flex-direction: column; justify-content: space-between; height: var(--ph); margin-top: 12px; color: var(--_sub); font-size: 12px; line-height: 16px; text-align: end; font-variant-numeric: tabular-nums; }
  .chart > :is(.rain, .axis) { grid-column: 1; }
  .mark { position: absolute; translate: -50% calc(-100% - 9px); color: var(--_ink); font-size: 12px; font-weight: 500; line-height: 16px; white-space: nowrap; pointer-events: none; font-variant-numeric: tabular-nums; }
  .chart .line { position: absolute; inset-inline: 0; height: 1px; background: color-mix(in srgb, var(--_ink) 10%, transparent); }
  .rule { position: absolute; top: 0; bottom: 0; border-inline-start: 1px dashed var(--_sub); pointer-events: none; }
`;
const area = (line, w, h, c) => svg`<defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color=${c} stop-opacity=".3"/><stop offset="1" stop-color=${c} stop-opacity="0"/></linearGradient></defs><path d="${line}L${w},${h}L0,${h}Z" fill="url(#a)"/><path d=${line} fill="none" stroke=${c} stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`;

/**
 * The chart of every card: values on the side, times below, dots, and a reading under the pointer or finger.
 * p: points from scale(..., W, h, { pad: PAD }), range: [lowest, highest] on the axis, f: value to text, tip: point to text,
 * dots: [{ q, now, label }], ticks: texts below, between: anything above the ticks. The card needs an `_at` state.
 */
const W = 400, PAD = 8;
function chart(card, { p, h, range, c, f, tip, dots, ticks, between }) {
  const at = p[card._at], pos = (q) => `left:${((q.x / W) * 100).toFixed(2)}%;top:${q.y.toFixed(1)}px`, off = () => { card._at = undefined; };
  const point = (e) => { const b = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * W; let i = 0; p.forEach((q, k) => { if (Math.abs(q.x - x) < Math.abs(p[i].x - x)) i = k; }); card._at = i; };
  const near = (q, half) => `clamp(${half}px, ${((q.x / W) * 100).toFixed(2)}%, calc(100% - ${half}px))`;
  return html`<div class="chart" style="--ph:${h}px;--c:${c}"><div class="plot ctl" style="display:block" @pointermove=${point} @pointerdown=${point} @pointerleave=${off} @pointercancel=${off}>
      ${[PAD, h / 2, h - PAD].map((y) => html`<span class="line" style="top:${y}px"></span>`)}
      <svg viewBox="0 0 ${W} ${h}" preserveAspectRatio="none" aria-hidden="true">${area(path(p), W, h, c)}</svg>
      ${dots.map((d) => html`<span class="dot ${d.now ? "now" : ""}" style=${pos(d.q)}></span>${d.label && !at ? html`<span class="mark" style="left:${near(d.q, 34)};top:${d.q.y.toFixed(1)}px">${d.label}</span>` : nothing}`)}
      ${at ? html`<span class="rule" style="left:${(at.x / W) * 100}%"></span><span class="dot ${dots.some((d) => d.q === at && !d.now) ? "" : "now"}" style=${pos(at)}></span><span class="tip" style="left:${near(at, 70)}">${tip(at)}</span>` : nothing}</div>
    <div class="y" aria-hidden="true"><span>${f(range[1])}</span><span>${f((range[0] + range[1]) / 2)}</span><span>${f(range[0])}</span></div>
    ${between ?? nothing}<div class="axis" aria-hidden="true">${ticks.map((x) => html`<span>${x}</span>`)}</div></div>`;
}

/** 24 hours of one sensor. Point or touch to read a value. */
export class MdsGraphCard extends MdsCard {
  static properties = { ...MdsCard.properties, _pts: { state: true }, _at: { state: true } };
  static styles = [...MdsCard.styles, plot, css`.hd { position: relative; display: flex; align-items: center; gap: 12px; } .hd .tx { flex: 1; } .num { margin-top: 10px; } .none { display: grid; place-items: center; height: 104px; margin-top: 12px; border-radius: 20px; background: var(--_well); color: var(--_sub); }`];
  static getConfigForm() { return { schema: [{ name: "entity", required: true, selector: { entity: { domain: "sensor" } } }, grid({ name: "name", selector: { text: {} } }, { name: "icon", selector: { icon: {} } }, { name: "hours", default: 24, selector: { number: { min: 3, max: 168, mode: "box" } } }, { name: "color", selector: { text: {} } })] }; }
  static getStubConfig(hass) { return { entity: Object.keys(hass.states).find((e) => hass.states[e].attributes.device_class === "temperature") ?? "sensor.example" }; }
  check(c) { if (!c.entity) throw new Error("Pick a sensor"); }
  getCardSize() { return 4; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }
  willUpdate() { if (!this._loading) this.#load(); }
  async #load() {
    this._loading = true;
    try { this._pts = await history(this.hass, this._config.entity, this._config.hours ?? 24); } catch { this._pts = []; }
    clearTimeout(this._timer); this._timer = setTimeout(() => { this._loading = false; this.requestUpdate(); }, 600000);
  }
  disconnectedCallback() { super.disconnectedCallback(); clearTimeout(this._timer); this._loading = false; }
  render() {
    const s = this.st();
    if (!s) return this.missing();
    const now = s.entity_id.startsWith("climate.") ? s.attributes.current_temperature : s.state, long = (this._config.hours ?? 24) > 24;
    const temp = s.attributes.device_class === "temperature" || now !== s.state, f = (v) => (temp ? deg(v) : s.attributes.unit_of_measurement === "%" ? Math.round(v) + "%" : `${(+v).toFixed(1)}${s.attributes.unit_of_measurement ?? ""}`), c = this._config.color ?? (temp ? "var(--_temp)" : "var(--_line)"), name = this.name(s);
    const p = this._pts?.length > 1 ? scale(this._pts, W, 104, { pad: PAD }) : [], hi = p.reduce((a, b) => (b.v > a.v ? b : a), p[0]), lo = p.reduce((a, b) => (b.v < a.v ? b : a), p[0]);
    const time = (t) => new Date(t * 1000).toLocaleTimeString(this.hass.language === "en" ? "en-GB" : this.hass.language, { hour: "2-digit", minute: "2-digit" }), day = (t) => new Date(t * 1000).toLocaleDateString(this.hass.language === "en" ? "en-GB" : this.hass.language, { weekday: "short" });
    const range = p.length ? bounds(this._pts) : [], bare = this._config.bare; // set by the popup, whose header already says it
    return html`<ha-card>${this._config.details === false ? nothing : this.hit(`${name}, ${NA.has(s.state) ? "unavailable" : f(now)}${hi ? `, highest ${f(hi.v)}, lowest ${f(lo.v)}` : ""}`, { tap: () => this.details() })}
      ${bare === "all" ? nothing : bare ? html`<div class="t s">${name}</div>` : html`<div class="hd"><span class="chip">${this.icon(s)}</span><div class="tx"><div class="t">${name}</div><div class="s1">Last ${long ? `${Math.round(this._config.hours / 24)} days` : `${this._config.hours ?? 24} hours`}</div></div></div>`}
      ${bare === "all" ? nothing : html`<div class="num">${NA.has(s.state) ? "–" : f(now)}</div>`}
      ${!p.length ? html`<div class="none">${this._pts ? "No readings yet" : "Loading"}</div>` : chart(this, {
        p, h: 104, range, c, f, dots: [{ q: hi }, { q: lo }, { q: p.at(-1), now: true }],
        tip: (q) => `${q === hi ? "Highest, " : q === lo ? "Lowest, " : ""}${f(q.v)} at ${long ? day(q.t) + " " : ""}${time(q.t)}`,
        ticks: [...(this._config.hours === 72 ? [0, 1 / 3, 2 / 3] : [0, 0.25, 0.5, 0.75]).map((k) => { const t = p[0].t + (p.at(-1).t - p[0].t) * k; return long ? day(t) : time(Math.round(t / 1800) * 1800); }), "Now"],
      })}</ha-card>`;
  }
}
register("mds-graph-card", MdsGraphCard, "My Dashboard: Graph", "A sensor's last hours, with highest and lowest");

const COND = { "clear-night": "mdi:weather-night", cloudy: "mdi:weather-cloudy", exceptional: "mdi:alert-circle-outline", fog: "mdi:weather-fog", hail: "mdi:weather-hail", lightning: "mdi:weather-lightning", "lightning-rainy": "mdi:weather-lightning-rainy", partlycloudy: "mdi:weather-partly-cloudy", pouring: "mdi:weather-pouring", rainy: "mdi:weather-rainy", snowy: "mdi:weather-snowy", "snowy-rainy": "mdi:weather-snowy-rainy", sunny: "mdi:weather-sunny", windy: "mdi:weather-windy", "windy-variant": "mdi:weather-windy-variant" };
/** Now, the next 12 hours and the coming days on one shared scale. */
export class MdsWeatherCard extends MdsCard {
  static properties = { ...MdsCard.properties, _h: { state: true }, _d: { state: true }, _at: { state: true } };
  static styles = [...MdsCard.styles, plot, css`
    .hd { position: relative; display: flex; align-items: center; gap: 12px; } .hd .tx { flex: 1; }
    .hd .s1 { white-space: normal; }
    .chart { margin-top: 22px; } .days { margin-top: 14px; }
    .rain { display: flex; align-items: flex-end; gap: 3px; height: 18px; margin-top: 6px; } .rain i { flex: 1; border-radius: 3px; background: var(--_line); }
    .li .d { flex: 0 0 48px; white-space: nowrap; } .li .lo, .li .hi { flex: 0 0 26px; text-align: end; font-variant-numeric: tabular-nums; } .li .lo { color: var(--_sub); } .li .hi { font-weight: 500; }
    .rg { flex: 1; height: 8px; border-radius: 4px; background: color-mix(in srgb, var(--_ink) 12%, transparent); position: relative; } .rg i { position: absolute; top: 0; bottom: 0; border-radius: 4px; background: var(--_temp); }
  `];
  static getConfigForm() { return { schema: [{ name: "entity", required: true, selector: { entity: { domain: "weather" } } }, grid({ name: "days", default: 5, selector: { number: { min: 0, max: 7, mode: "box" } } }, { name: "hours", default: 12, selector: { number: { min: 0, max: 24, mode: "box" } } })] }; }
  static getStubConfig(hass) { return { entity: Object.keys(hass.states).find((e) => e.startsWith("weather.")) ?? "weather.home" }; }
  check(c) { if (!c.entity) throw new Error("Pick a weather entity"); }
  setConfig(c) { super.setConfig(c); this.#unsub(); }
  getCardSize() { return 6; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }
  willUpdate() { if (!this._subs && this.isConnected && this.st()) this._subs = [["hourly", "_h", 2], ["daily", "_d", 1]].filter(([, , bit]) => this.st().attributes.supported_features & bit).map(([type, key]) => this.hass.connection.subscribeMessage((m) => { this[key] = m.forecast ?? []; }, { type: "weather/subscribe_forecast", forecast_type: type, entity_id: this._config.entity })); }
  disconnectedCallback() { super.disconnectedCallback(); this.#unsub(); }
  #unsub() { this._subs?.forEach((p) => p.then((u) => u()).catch(() => {})); this._subs = undefined; }
  render() {
    const s = this.st();
    if (!s) return this.missing();
    if (NA.has(s.state)) return this.row({ icon: "mdi:weather-cloudy-alert", title: "Weather", sub: "Unavailable", cls: "off-line" });
    const a = s.attributes, lang = this.hass.language === "en" ? "en-GB" : this.hass.language, round = (v) => (num(v) === null ? "–" : Math.round(v) + "°"), t = (d) => new Date(d).getTime() / 1000;
    const hrs = (this._h ?? []).slice(0, (this._config.hours ?? 12) + 1).filter((h) => num(h.temperature) !== null), pts = hrs.map((h) => ({ t: t(h.datetime), v: h.temperature })), range = degrees(pts), p = scale(pts, W, 80, { pad: PAD, range }), top = p.reduce((a, b) => (b.v > a.v ? b : a), p[0]), pick = hrs.filter((_, i) => i % Math.max(1, Math.round((hrs.length - 1) / 4)) === 0), rain = Math.max(0, ...hrs.map((h) => h.precipitation ?? 0));
    const clock = (d) => new Date(d).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }), read = (q) => `${round(q.v)} at ${clock(q.t * 1000)}`;
    const days = (this._d ?? []).slice(0, this._config.days ?? 5), lo = Math.min(...days.map((d) => d.templow ?? d.temperature)), hi = Math.max(...days.map((d) => d.temperature)), span = hi - lo || 1;
    const extra = [num(a.apparent_temperature) !== null && `Feels ${round(a.apparent_temperature)}`, a.humidity != null && `${Math.round(a.humidity)}% humidity`, num(a.wind_speed) !== null && `${Math.round(a.wind_speed)} ${a.wind_speed_unit ?? "km/h"} wind`].filter(Boolean).slice(0, 2).join(" · ");
    return html`<ha-card class="live blue">${this.hit(`Weather, ${this.text(s)}, ${round(a.temperature)}, ${extra}`, { tap: () => this.details() })}
      <div class="hd"><span class="chip"><ha-icon .icon=${COND[s.state] ?? "mdi:weather-cloudy"} aria-hidden="true"></ha-icon></span><div class="tx"><div class="t">${this.text(s)}</div><div class="s1">${extra}</div></div><span class="num">${round(a.temperature)}</span></div>
      ${p.length > 2 ? chart(this, {
        p, h: 80, range, c: "var(--_temp)", f: round, tip: read, dots: [{ q: top, now: true, label: read(top) }],
        ticks: pick.map((h, i) => (i ? clock(h.datetime) : "Now")),
        between: rain > 0 ? html`<div class="rain" aria-hidden="true">${hrs.slice(0, -1).map((h) => html`<i style="height:${h.precipitation ? Math.max(3, (h.precipitation / Math.max(rain, 2)) * 18) : 0}px"></i>`)}</div>` : undefined,
      }) : nothing}
      ${days.length ? html`<div class="days">${days.map((d, i) => { const l = d.templow ?? d.temperature; return html`<div class="li"><span class="ic"><ha-icon .icon=${COND[d.condition] ?? "mdi:weather-cloudy"} aria-hidden="true"></ha-icon></span><span class="d">${i === 0 ? "Today" : new Date(d.datetime).toLocaleDateString(lang, { weekday: "short" })}</span><span class="lo">${round(l)}</span><span class="rg"><i style="left:${((l - lo) / span) * 100}%;right:${((hi - d.temperature) / span) * 100}%"></i></span><span class="hi">${round(d.temperature)}</span></div>`; })}</div>` : nothing}</ha-card>`;
  }
}
register("mds-weather-card", MdsWeatherCard, "My Dashboard: Weather", "Now, the next hours and the coming days");
