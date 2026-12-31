import { html, css, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { MdsTileCard } from "./tile.js";
import { MdsCard, NA, ago, domain, num, cap } from "./base.js";
import { changes, kelvin, preset } from "./data.js";
import "./charts.js";
import "./wheel.js";

const RANGES = [[24, "24 hours"], [72, "3 days"], [168, "7 days"]];
const SWITCH = new Set(["light", "switch", "fan", "humidifier", "input_boolean", "automation", "siren"]);
const COPY = ["card", "ink", "temp", "line", "font", "radius"], HUES = ["yellow", "orange", "red", "green", "blue", "teal", "pink", "purple"];

const css3 = (rgb) => `rgb(${rgb.join(" ")})`;

/**
 * What a card opens first: its controls and history, with a button to Home Assistant's own dialog.
 * It lives in <home-assistant>, where state icons find their data, but outside the view, so it copies the theme values of the card that opened it.
 */
export class MdsPopup extends MdsTileCard {
  static properties = { ...MdsTileCard.properties, _hours: { state: true }, _log: { state: true }, _tab: { state: true }, _live: { state: true }, _favs: { state: true } };
  static styles = [...MdsTileCard.styles, css`
    :host { display: contents; container-type: normal; }
    dialog { width: min(440px, calc(100vw - 32px)); max-width: none; max-height: min(780px, calc(100dvh - 48px)); padding: 0; border: 0; border-radius: var(--_radius); background: var(--_card); color: var(--_ink); font: 400 14px/1.4 var(--_font); overflow: auto; overscroll-behavior: contain; }
    :host([dark]) dialog { color-scheme: dark; }
    dialog::backdrop { background: rgb(0 0 0 / 0.5); }
    .sheet { display: grid; gap: 18px; padding: 20px; container-type: inline-size; }
    header { display: flex; align-items: center; gap: 12px; } header .tx { flex: 1; } header .s1 { white-space: normal; }
    h2 { margin: 0; font-size: 20px; font-weight: 500; line-height: 1.2; letter-spacing: -0.02em; overflow-wrap: anywhere; outline: none; }
    h3 { margin: 0 0 8px; font-size: 13px; font-weight: 500; color: var(--_sub); }
    .sheet .ctl { margin: 0; } .sheet .info { width: 48px; height: 48px; margin: 0; border-radius: 24px; background: var(--_well); color: var(--fg); --mdc-icon-size: 20px; }
    .sheet mds-slider { --slide: var(--accent); --dot: var(--_on-accent); }
    .sheet .btn { min-height: 48px; border-radius: 24px; font-size: 14px; } .sheet .btn:not(:disabled):active { border-radius: 16px; }
    .sheet > .btn { background: none; color: var(--_sub); } /* More info: a way out, not a control */
    .sheet .step { height: 48px; border-radius: 24px; } .sheet .step .btn { padding-inline: 6px; } .sheet .step .btn ha-icon { width: 36px; height: 36px; border-radius: 18px; }
    .light { display: grid; justify-items: center; gap: 20px; } .light .num { font-size: 44px; }
    .stage { width: 132px; height: min(280px, 38dvh); } .stage.round { width: min(280px, 38dvh); }
    /* The level is filled with the colour the lamp gives; warmth is the scale itself, so only its handle moves. */
    .stage mds-slider { --slide: var(--lamp); --slide-on: var(--lamp); --track: color-mix(in srgb, var(--lamp) 20%, var(--_well)); --dot: rgb(0 0 0 / 0.55); }
    .stage.warm mds-slider { --slide: transparent; --track: var(--warm); }
    .modes { display: flex; align-items: center; gap: 6px; padding: 6px; border-radius: 30px; background: var(--_well); } .modes .bar { width: 1px; height: 24px; background: color-mix(in srgb, var(--_ink) 16%, transparent); }
    .sheet .modes .btn { flex: none; width: 48px; background: none; } .sheet .modes .btn.is { background: var(--accent); }
    .mode i { width: 26px; height: 26px; border-radius: 13px; forced-color-adjust: none; } .mode.color i { background: radial-gradient(closest-side, #fff, rgb(255 255 255 / 0)), conic-gradient(from 90deg, #f00, #f0f, #00f, #0ff, #0f0, #ff0, #f00); } .mode.temp i { background: var(--warm); }
    .favs { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px 16px; max-width: 224px; } .fav { width: 44px; height: 44px; border-radius: 22px; box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.1); forced-color-adjust: none; } .fav:active { scale: 0.94; }
    .sheet .grp:has(> :nth-child(5)) { display: grid; grid-template-columns: repeat(3, 1fr); } /* many choices: even rows */
    .graphs { display: grid; gap: 8px; --tray: var(--_well); } .graphs mds-graph-card { --mds-card: var(--tray); --mds-radius: 20px; }
    dl, ul { margin: 0; } dl > div { display: flex; justify-content: space-between; gap: 16px; padding: 12px 0; } dl > div + div { border-top: 1px solid var(--_well); } dt { color: var(--_sub); } dd { margin: 0; text-align: end; font-weight: 500; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
    @media (max-width: 600px) { dialog { width: 100%; max-height: calc(100dvh - 40px); margin-bottom: 0; border-end-start-radius: 0; border-end-end-radius: 0; } .sheet { padding-bottom: calc(20px + env(safe-area-inset-bottom, 0px)); } }
    /* Fades for everyone; it moves only without the reduced-motion preference. */
    dialog, dialog::backdrop { opacity: 0; transition: opacity 180ms ease-out, translate 180ms ease-in, scale 180ms ease-in, display 180ms allow-discrete, overlay 180ms allow-discrete; }
    dialog[open], dialog[open]::backdrop { opacity: 1; }
    @starting-style { dialog[open], dialog[open]::backdrop { opacity: 0; } }
    @media (prefers-reduced-motion: no-preference) {
      dialog { scale: 0.96; } dialog[open] { scale: none; transition: opacity 180ms ease-out, scale 320ms cubic-bezier(0.05, 0.7, 0.1, 1), translate 380ms cubic-bezier(0.05, 0.7, 0.1, 1); }
      @starting-style { dialog[open] { scale: 0.96; } }
      @media (max-width: 600px) { dialog { scale: none; translate: 0 100%; } dialog[open] { translate: none; } @starting-style { dialog[open] { scale: none; translate: 0 100%; } } }
    }
  `];
  inPopup = true;
  getGridOptions() { return {}; }
  watch() { return true; }

  show(source, config) {
    const cs = getComputedStyle(source);
    for (const k of COPY) this.style.setProperty(`--mds-${k}`, cs.getPropertyValue(`--_${k}`));
    for (const k of HUES) this.style.setProperty(`--mds-${k}`, cs.getPropertyValue(`--mds-${k}`) || cs.getPropertyValue(`--${k}`) || null);
    this.source = source; this._hours = 24;
    this.setConfig(config); this.hass = source.hass;
    (document.querySelector("home-assistant")?.shadowRoot ?? document.body).append(this);
  }
  connectedCallback() { super.connectedCallback(); MdsCard.popup = this; addEventListener("location-changed", this.#close); }
  disconnectedCallback() { super.disconnectedCallback(); if (MdsCard.popup === this) MdsCard.popup = undefined; removeEventListener("location-changed", this.#close); }
  #close = () => this.renderRoot.querySelector("dialog")?.close();
  #closed = () => {
    const t = this.renderRoot.querySelector("[data-toast]");
    if (t) document.body.append(t); // a message outlives the popup
    setTimeout(() => this.remove(), 250);
  };
  #native() { const { source, _config: c } = this; this.#close(); (source.isConnected ? source : document.querySelector("home-assistant") ?? document.body).dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: c.entity }, bubbles: true, composed: true })); }

  willUpdate() {
    const s = this.st();
    // Things with a few states, such as doors and locks, list when they changed.
    if (s && num(s.state) === null && ["lock", "binary_sensor", "person", "sensor", "cover"].includes(domain(s.entity_id)) && this._seen !== s.state) {
      this._seen = s.state;
      changes(this.hass, s.entity_id).then((l) => { this._log = l; }).catch(() => { this._log = []; });
    }
  }
  firstUpdated() {
    this.renderRoot.querySelector("dialog").showModal();
    if (domain(this._config.entity) === "light") this.hass.callWS({ type: "config/entity_registry/get", entity_id: this._config.entity }).then((e) => { this._favs = e?.options?.light?.favorite_colors; }).catch(() => {}); // not in the registry: defaults
  }

  render() {
    const c = this._config, s = this.st(), d = domain(c.entity), na = !s || NA.has(s.state), name = this.name(s), k = s ? this.look(s, d, na) : { cls: "", sub: "Not found" };
    return html`<dialog class=${c.accent ?? k.accent ?? "blue"} aria-labelledby="h" @close=${this.#closed} @click=${(e) => { if (e.target === e.currentTarget) this.#close(); }}><div class="sheet ${k.cls ? "live" : ""}">
      <header><span class="chip">${this.icon(s, k.icon)}</span><div class="tx"><h2 id="h" tabindex="-1" autofocus>${name}</h2><div class="s1">${c.items ? `${c.items.length} open` : k.value !== undefined ? this.text(s).replace(/\s*°C$/, "°") : d === "light" && !na ? `${this.text(s)} · ${ago(s.last_changed, this.hass.language)}` : k.sub}</div></div><button class="info" aria-label="Close" @click=${this.#close}><ha-icon icon="mdi:close" aria-hidden="true"></ha-icon></button></header>
      ${na ? nothing : this.#body(s, d, name)}
      <button class="btn" @click=${() => this.#native()}>More info</button></div></dialog>`;
  }

  #body(s, d, name) {
    const c = this._config, a = s.attributes, id = s.entity_id;
    if (c.items) return this.#facts(c.items.map((i) => [i.name, i.value]));
    if (num(s.state) !== null && d === "sensor") {
      const o = this.st(c.secondary_entity);
      return this.#graphs([id, ...(o && num(o.state) !== null ? [o.entity_id] : [])]);
    }
    if (d === "light") return this.#light(s, name);
    return html`
      ${SWITCH.has(d) ? html`<div class="ctl"><button class="btn ${s.state === "on" ? "is" : ""}" @click=${() => this.toggle()}><ha-icon icon="mdi:power" aria-hidden="true"></ha-icon>${s.state === "on" ? "Turn off" : "Turn on"}</button></div>` : nothing}
      ${d === "climate" ? nothing : d === "humidifier" ? html`<section><h3>Target humidity${a.humidity != null ? ` · ${a.humidity}%` : ""}</h3>${this.control(s, d, name)}</section>` : this.control(s, d, name)}
      ${d === "humidifier" && this.speed ? html`<section><h3>Fan speed</h3>${this.choices(this.speed, "Fan speed", s.state === "off")}</section>` : nothing}
      ${d === "media_player" && a.supported_features & 4 ? html`<section><h3>Volume</h3><mds-slider label="Volume of ${name}" .value=${Math.round((a.volume_level ?? 0) * 100)} @set=${(e) => this.call(id, "volume_set", { volume_level: e.detail.value / 100 })}></mds-slider></section>` : nothing}
      ${d === "climate" ? html`<section><h3>Target temperature</h3>${this.control(s, d, name)}</section>${this.#graphs([id])}` : nothing}
      ${d === "weather" ? this.#facts([["Feels like", num(a.apparent_temperature) !== null && Math.round(a.apparent_temperature) + "°"], ["Humidity", a.humidity != null && a.humidity + "%"], ["Wind", a.wind_speed != null && `${Math.round(a.wind_speed)} ${a.wind_speed_unit ?? ""}`], ["Pressure", a.pressure != null && `${a.pressure} ${a.pressure_unit ?? ""}`], ["UV index", a.uv_index]]) : nothing}
      ${d === "update" ? this.#facts([["Installed", a.installed_version], ["Available", a.latest_version], ["Notes", a.release_summary]]) : nothing}
      ${this._log?.length ? html`<section><h3>Last changes</h3>${this.#facts(this._log.map((x) => [this.#when(x.t), this.hass.formatEntityState?.(s, x.s) ?? cap(x.s)]))}</section>` : nothing}`;
  }
  #facts(rows) { return html`<dl>${rows.filter(([, v]) => v || v === 0 || v === "").map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>`; }
  #when(t) {
    const d = new Date(t * 1000), lang = this.hass.language === "en" ? "en-GB" : this.hass.language, days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
    return `${days === 0 ? "Today" : days === 1 ? "Yesterday" : d.toLocaleDateString(lang, { weekday: "long" })}, ${d.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" })}`;
  }
  #graphs(ids) {
    return html`<section><div class="ctl grp" role="group" aria-label="Period" style="margin-bottom:8px">${RANGES.map(([h, l]) => html`<button class="btn ${h === this._hours ? "is" : ""}" aria-pressed=${String(h === this._hours)} @click=${() => { this._hours = h; }}>${l}</button>`)}</div>
      <div class="graphs">${ids.map((id) => { const dc = domain(id) === "climate" ? "temperature" : this.st(id).attributes.device_class; return keyed(id + this._hours, html`<mds-graph-card .hass=${this.hass} .conf=${{ entity: id, hours: this._hours, details: false, bare: ids.length === 1 ? "all" : "title", name: dc ? cap(dc) : this.name(this.st(id)) }}></mds-graph-card>`); })}</div></section>`;
  }
  /** Like Home Assistant's own light panel: one control for the whole lamp or group, with a tab for level, colour and warmth. */
  #light(s, name) {
    const a = s.attributes, id = s.entity_id, on = s.state === "on", modes = a.supported_color_modes ?? [], dims = modes.some((m) => m !== "onoff");
    const color = modes.some((m) => ["hs", "xy", "rgb", "rgbw", "rgbww"].includes(m)), temp = modes.includes("color_temp") && a.min_color_temp_kelvin, tab = this._tab ?? "level";
    const pct = Math.round((a.brightness ?? 0) / 2.55), lo = a.min_color_temp_kelvin, hi = a.max_color_temp_kelvin, k = a.color_temp_kelvin;
    const send = (data, last) => { const n = Date.now(); if (!last && n - (this._last ?? 0) < 300) return; this._last = n; return data.brightness_pct === 0 ? this.call(id, "turn_off") : this.call(id, "turn_on", data); };
    const live = (key) => ({ slide: (e) => { this._live = e.detail.value; send({ [key]: e.detail.value }); }, set: (e) => { this._live = undefined; send({ [key]: e.detail.value }, true); }, cancel: (e) => { this._live = undefined; send({ [key]: e.detail.value }, true); } });
    const l = live("brightness_pct"), t = live("color_temp_kelvin"), c = live("hs_color"), show = this._live;
    const big = tab === "temp" ? (show ?? k ? `${show ?? k} K` : "Colour") : tab === "color" ? "Colour" : show !== undefined ? (show ? show + "%" : "Off") : on ? (dims ? pct + "%" : "On") : "Off";
    const mode = (key, label, icon) => html`<button class="btn mode ${key} ${tab === key ? "is" : ""}" aria-label=${label} aria-pressed=${String(tab === key)} @click=${() => { this._tab = key; this._live = undefined; }}>${icon ? html`<ha-icon .icon=${icon} aria-hidden="true"></ha-icon>` : html`<i></i>`}</button>`;
    const warm = `linear-gradient(to top, ${[0, 0.25, 0.5, 0.75, 1].map((f) => css3(kelvin(lo + (hi - lo) * f))).join(", ")})`;
    const favs = color || temp ? this.#favs(a, color, temp) : [];
    const lampColor = on && a.rgb_color ? css3(a.rgb_color) : "var(--accent)";
    return html`<div class="light" style="--lamp:${lampColor};--warm:${temp ? warm : "none"}">
      <div class="num">${big}</div>
      ${!dims ? nothing : tab === "color" ? html`<div class="stage round"><mds-wheel label=${name} .value=${a.hs_color ?? [0, 0]} @slide=${c.slide} @set=${c.set}></mds-wheel></div>`
        : tab === "temp" ? html`<div class="stage warm"><mds-slider vertical label="Colour temperature of ${name}" unit=" K" min=${lo} max=${hi} step="50" .value=${k ?? Math.round((lo + hi) / 2)} @slide=${t.slide} @set=${t.set} @cancel=${t.cancel}></mds-slider></div>`
        : html`<div class="stage"><mds-slider vertical label="Brightness of ${name}" .value=${pct} ?off=${!on} @slide=${l.slide} @set=${l.set} @cancel=${l.cancel}></mds-slider></div>`}
      <div class="modes"><button class="btn mode" aria-label="${on ? "Turn off" : "Turn on"} ${name}" @click=${() => this.toggle()}><ha-icon icon="mdi:power" aria-hidden="true"></ha-icon></button>
        ${color || temp ? html`<span class="bar" aria-hidden="true"></span>${mode("level", "Brightness", "mdi:brightness-6")}${color ? mode("color", "Colour") : nothing}${temp ? mode("temp", "Colour temperature") : nothing}` : nothing}</div>
      ${favs.length ? html`<div class="favs" role="group" aria-label="Presets">${favs.map((f) => { const k = f.color_temp_kelvin, rgb = f.rgb_color ?? f.rgbw_color ?? f.rgbww_color; return html`<button class="fav" aria-label=${k ? `${k === lo ? "Warmest, " : k === hi ? "Coolest, " : ""}${k} kelvin` : `Colour ${(f.hs_color ?? rgb).join(" ")}`} style="background:${k ? css3(kelvin(k)) : f.hs_color ? `hsl(${f.hs_color[0]} 100% ${100 - f.hs_color[1] / 2}%)` : css3(rgb.slice(0, 3))}" @click=${() => send(f, true)}></button>`; })}</div>` : nothing}</div>`;
  }
  /** The card's presets, else your favourites from Home Assistant, else the same defaults it shows. */
  #favs(a, color, temp) {
    if (!this._config.presets && this._favs?.length) return this._favs;
    const lo = a.min_color_temp_kelvin, hi = a.max_color_temp_kelvin;
    if (this._config.presets) return this._config.presets.map((p) => preset(p, lo, hi)).filter((p) => (p.color_temp_kelvin ? temp : color)); // only what this lamp can do
    return [...(temp ? [0, 1, 2, 3].map((i) => ({ color_temp_kelvin: Math.round(lo + ((hi - lo) * i) / 3) })) : []), ...(color ? [[127, 172, 255], [215, 150, 255], [255, 158, 243], [255, 110, 84]].map((rgb_color) => ({ rgb_color })) : [])];
  }
}
if (!customElements.get("mds-popup")) customElements.define("mds-popup", MdsPopup);
