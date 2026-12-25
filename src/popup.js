import { html, css, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { MdsTileCard } from "./tile.js";
import { MdsCard, NA, domain, num, deg, cap } from "./base.js";
import { changes } from "./data.js";
import "./charts.js";

const RANGES = [[24, "24 hours"], [72, "3 days"], [168, "7 days"]];
const SWITCH = new Set(["light", "switch", "fan", "humidifier", "input_boolean", "automation", "siren"]);
const COPY = ["card", "ink", "temp", "line", "font", "radius"], HUES = ["yellow", "orange", "red", "green", "blue", "teal", "pink", "purple"];

/**
 * What a card opens first: its controls and history, with a button to Home Assistant's own dialog.
 * It lives in <home-assistant>, where state icons find their data, but outside the view, so it copies the theme values of the card that opened it.
 */
export class MdsPopup extends MdsTileCard {
  static properties = { ...MdsTileCard.properties, _hours: { state: true }, _log: { state: true } };
  static styles = [...MdsTileCard.styles, css`
    :host { display: contents; container-type: normal; }
    dialog { width: min(440px, calc(100vw - 32px)); max-width: none; max-height: min(780px, calc(100dvh - 48px)); padding: 0; border: 0; border-radius: var(--_radius); background: var(--_card); color: var(--_ink); font: 400 14px/1.4 var(--_font); overflow: auto; overscroll-behavior: contain; }
    :host([dark]) dialog { color-scheme: dark; }
    dialog::backdrop { background: rgb(0 0 0 / 0.5); }
    .sheet { display: grid; gap: 18px; padding: 20px; container-type: inline-size; }
    header { display: flex; align-items: center; gap: 12px; } header .tx { flex: 1; } header .s1 { white-space: normal; }
    h2 { margin: 0; font-size: 20px; font-weight: 500; line-height: 1.2; letter-spacing: -0.02em; overflow-wrap: anywhere; outline: none; }
    h3 { margin: 0 0 8px; font-size: 13px; font-weight: 500; color: var(--_sub); }
    .sheet .ctl { margin: 0; } .sheet .info { width: 48px; height: 48px; margin: 0; background: var(--_well); --mdc-icon-size: 20px; }
    .sheet mds-slider { --slide: var(--accent); --dot: var(--_on-accent); }
    .sheet .btn { min-height: 48px; border-radius: 24px; font-size: 14px; font-weight: 500; } .sheet .btn:not(:disabled):active { border-radius: 16px; }
    .sheet .step { height: 48px; border-radius: 24px; } .sheet .step .btn ha-icon { width: 36px; height: 36px; border-radius: 18px; }
    .lamps { display: grid; gap: 12px; } .lamp { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 12px; } .lamp > :last-child { grid-column: 1 / -1; } .lamp .p { color: var(--_sub); font-variant-numeric: tabular-nums; }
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
  firstUpdated() { this.renderRoot.querySelector("dialog").showModal(); }

  render() {
    const c = this._config, s = this.st(), d = domain(c.entity), na = !s || NA.has(s.state), name = this.name(s), k = s ? this.look(s, d, na) : { cls: "", sub: "Not found" };
    return html`<dialog class=${c.accent ?? k.accent ?? "blue"} aria-labelledby="h" @close=${this.#closed} @click=${(e) => { if (e.target === e.currentTarget) this.#close(); }}><div class="sheet ${k.cls ? "live" : ""}">
      <header><span class="chip">${this.icon(s, k.icon)}</span><div class="tx"><h2 id="h" tabindex="-1" autofocus>${name}</h2><div class="s1">${c.items ? `${c.items.length} open` : k.value !== undefined ? this.text(s) : k.sub}</div></div><button class="info" aria-label="Close" @click=${this.#close}><ha-icon icon="mdi:close" aria-hidden="true"></ha-icon></button></header>
      ${na ? nothing : this.#body(s, d, name)}
      <button class="btn" @click=${() => this.#native()}>Open in Home Assistant<ha-icon icon="mdi:open-in-new" aria-hidden="true"></ha-icon></button></div></dialog>`;
  }

  #body(s, d, name) {
    const c = this._config, a = s.attributes, id = s.entity_id;
    if (c.items) return this.#facts(c.items.map((i) => [i.name, i.value]));
    if (num(s.state) !== null && d === "sensor") {
      const o = this.st(c.secondary_entity);
      return this.#graphs([id, ...(o && num(o.state) !== null ? [o.entity_id] : [])]);
    }
    const climate = d === "climate" ? s : this.st(c.climate), lamps = d === "light" ? (c.lights ?? a.entity_id ?? []).map((i) => this.st(i)).filter((x) => x && x.entity_id !== id) : [];
    return html`
      ${SWITCH.has(d) ? html`<div class="ctl"><button class="btn ${s.state === "on" ? "is" : ""}" @click=${() => this.toggle()}><ha-icon icon="mdi:power" aria-hidden="true"></ha-icon>${s.state === "on" ? "Turn off" : "Turn on"}</button></div>` : nothing}
      ${d === "climate" ? nothing : this.control(s, d, name)}
      ${d === "light" && a.supported_color_modes?.includes("color_temp") && a.min_color_temp_kelvin ? this.#warmth(s, name) : nothing}
      ${d === "media_player" && a.supported_features & 4 ? html`<section><h3>Volume</h3><mds-slider label="Volume of ${name}" .value=${Math.round((a.volume_level ?? 0) * 100)} @set=${(e) => this.call(id, "volume_set", { volume_level: e.detail.value / 100 })}></mds-slider></section>` : nothing}
      ${lamps.length > 1 ? html`<section><h3>Lamps</h3><div class="lamps">${lamps.map((l) => this.#lamp(l))}</div></section>` : nothing}
      ${climate && !NA.has(climate.state) ? html`<section><h3>Target temperature</h3>${this.control(climate, "climate", this.name(climate))}</section>${this.#graphs([climate.entity_id])}` : nothing}
      ${d === "weather" ? this.#facts([["Feels like", num(a.apparent_temperature) !== null && deg(a.apparent_temperature)], ["Humidity", a.humidity != null && a.humidity + "%"], ["Wind", a.wind_speed != null && `${a.wind_speed} ${a.wind_speed_unit ?? ""}`], ["Pressure", a.pressure != null && `${a.pressure} ${a.pressure_unit ?? ""}`], ["UV index", a.uv_index]]) : nothing}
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
      <div class="graphs">${ids.map((id) => { const dc = domain(id) === "climate" ? "temperature" : this.st(id).attributes.device_class; return keyed(id + this._hours, html`<mds-graph-card .hass=${this.hass} .conf=${{ entity: id, hours: this._hours, details: false, name: dc ? cap(dc) : this.name(this.st(id)) }}></mds-graph-card>`); })}</div></section>`;
  }
  #warmth(s, name) {
    const a = s.attributes;
    return html`<section><h3>Warm to cool</h3><mds-slider label="Colour temperature of ${name}" unit=" K" min=${a.min_color_temp_kelvin} max=${a.max_color_temp_kelvin} step="100" .value=${a.color_temp_kelvin ?? a.min_color_temp_kelvin} ?disabled=${s.state !== "on"} @set=${(e) => this.call(s.entity_id, "turn_on", { color_temp_kelvin: e.detail.value })}></mds-slider></section>`;
  }
  #lamp(s) {
    const name = s.attributes.friendly_name ?? s.entity_id, on = s.state === "on", dims = s.attributes.supported_color_modes?.some((m) => m !== "onoff"), p = Math.round((s.attributes.brightness ?? 0) / 2.55);
    return html`<div class="lamp"><span>${name}</span><span class="p">${NA.has(s.state) ? "Unavailable" : on ? (dims ? p + "%" : "On") : "Off"}</span>${NA.has(s.state) ? html`<span></span>` : dims ? this.control(s, "light", name) : html`<button class="btn ${on ? "is" : ""}" @click=${() => this.toggle(s.entity_id)}>Turn ${on ? "off" : "on"}</button>`}</div>`;
  }
}
if (!customElements.get("mds-popup")) customElements.define("mds-popup", MdsPopup);
