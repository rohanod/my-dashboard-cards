import { LitElement, html, nothing } from "lit";
import { tokens, card } from "./style.js";
import { preset } from "./data.js";

export const ACCENTS = ["yellow", "orange", "red", "green", "blue", "teal", "pink", "purple"];
export const NA = new Set(["unavailable", "unknown", undefined]);
export const domain = (id) => id?.split(".")[0];
export const num = (v) => (v === null || v === "" || v === undefined || !Number.isFinite(+v) ? null : +v);
export const deg = (v) => (num(v) === null ? "–" : (+v).toFixed(1) + "°");
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1).replaceAll("_", " ") : "");

/** "5 min ago", in the user's language. */
export function ago(iso, lang = "en", now = Date.now()) {
  const s = Math.max(0, (now - new Date(iso)) / 1000), f = new Intl.RelativeTimeFormat(lang === "en" ? "en-GB" : lang, { style: "short" });
  if (!Number.isFinite(s)) return "";
  return s < 3600 ? f.format(-Math.max(1, Math.round(s / 60)), "minute") : s < 86400 ? f.format(-Math.round(s / 3600), "hour") : f.format(-Math.round(s / 86400), "day");
}

/** One message at the bottom of the screen, only for problems. It stays until you dismiss it or send the next command. */
let toastEl;
export function toast(text) {
  if (!toastEl) {
    if (!text) return;
    toastEl = document.createElement("div");
    toastEl.dataset.toast = "";
    toastEl.style.cssText = "position:fixed;inset-inline:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:9999;width:fit-content;max-width:480px;min-height:52px;margin-inline:auto;padding:4px 8px 4px 20px;display:flex;align-items:center;gap:8px;border-radius:26px;background:#0a0a0a;color:#fff;border:1px solid rgb(255 255 255/.16);font:400 15px/1.35 var(--primary-font-family,sans-serif);transition:opacity 150ms ease-out,visibility 150ms";
    toastEl.innerHTML = '<span role="status"></span><button type="button" style="flex:none;min-height:44px;padding:0 14px;border:0;border-radius:22px;background:none;color:inherit;font:inherit;font-weight:500;cursor:pointer">Dismiss</button>';
    toastEl.lastChild.addEventListener("click", () => toast(""));
  }
  // An open popup makes the page behind it inert, so the message goes inside it.
  const host = MdsCard.popup?.renderRoot.querySelector("dialog[open]") ?? document.body;
  if (toastEl.parentNode !== host) host.append(toastEl);
  toastEl.style.opacity = text ? 1 : 0;
  toastEl.style.visibility = text ? "visible" : "hidden";
  if (text) setTimeout(() => { toastEl.firstChild.textContent = text; }, 50); // after the live region exists
}

/** Tells a hold apart from a tap on one button. */
export function press(onTap, onHold, onDouble) {
  let timer, held = false, x, y, tapTimer;
  const stop = () => clearTimeout(timer);
  return {
    down(e) { if (e.button > 0) return; held = false; x = e.clientX; y = e.clientY; stop(); timer = setTimeout(() => { held = true; onHold?.(e); }, 325); },
    move(e) { if (Math.hypot(e.clientX - x, e.clientY - y) > 10) stop(); },
    end: stop,
    /** A drag took over: the click that follows does nothing. False if the hold already ran. */
    skip() { if (held) return false; stop(); return (held = true); },
    click(e) {
      stop();
      if (held) { held = false; if (e.detail) return; } // detail 0 is the keyboard, which never holds
      if (!onDouble || e.detail === 0) return onTap?.(e);
      if (tapTimer) { clearTimeout(tapTimer); tapTimer = undefined; return onDouble(e); }
      tapTimer = setTimeout(() => { tapTimer = undefined; onTap?.(e); }, 220);
    },
  };
}

/** kiosk-mode keeps the sidebar hidden after you leave a dashboard that hides it. This puts it back. */
const mine = new Set(), root = () => location.pathname.split("/")[1];
const restore = () => setTimeout(() => { if (mine.size && !mine.has(root())) window.KioskMode?.processConfig?.({}); }, 80);
addEventListener("location-changed", restore); addEventListener("popstate", restore);

export class MdsCard extends LitElement {
  /** The open popup, if any. */
  static popup;
  static properties = { hass: { attribute: false }, _config: { state: true } };
  static styles = [tokens, card];

  connectedCallback() { super.connectedCallback(); mine.add(root()); }
  setConfig(config) {
    if (!config) throw new Error("No configuration");
    this.check?.(config);
    this._config = config;
  }
  /** For cards inside a template. */
  set conf(c) { if (JSON.stringify(c) !== JSON.stringify(this._config)) this.setConfig(c); }

  /** Entities this card shows. It re-renders only when one of them changes. */
  watch() { return [this._config.entity]; }

  shouldUpdate(changed) {
    if (!this._config || !this.hass) return false;
    const pop = MdsCard.popup;
    if (changed.has("hass") && pop?.source === this) pop.hass = this.hass;
    this.toggleAttribute("dark", !!this.hass.themes?.darkMode);
    const old = changed.get("hass");
    if (changed.size > 1 || !changed.has("hass") || !old) return true;
    const ids = this.watch();
    return ids === true ? old.states !== this.hass.states : old.language !== this.hass.language || ids.some((id) => id && old.states[id] !== this.hass.states[id]);
  }

  /** st() is the card's own entity; st(undefined), an option that is not set, is nothing. */
  st(...id) { return this.hass.states[id.length ? id[0] : this._config.entity]; }
  name(s = this.st()) { return this._config.name ?? s?.attributes.friendly_name ?? s?.entity_id ?? this._config.entity; }
  icon(s, fallback) {
    const i = this._config.icon ?? fallback;
    return i ? html`<ha-icon .icon=${i} aria-hidden="true"></ha-icon>` : html`<ha-state-icon .hass=${this.hass} .stateObj=${s} aria-hidden="true"></ha-state-icon>`;
  }
  text(s) { return this.hass.formatEntityState?.(s) ?? cap(s.state); }

  /** Opens our popup. It has a button for Home Assistant's own dialog. `popup: false` goes straight there. */
  details(id = this._config.entity, extra) {
    if (this._config.popup === false) return this.moreInfo(id);
    MdsCard.popup?.remove();
    const { name, icon, accent, secondary_entity, presets, fan_speed } = id === this._config.entity ? this._config : {};
    document.createElement("mds-popup").show(this, { entity: id, name, icon, accent, secondary_entity, presets, fan_speed, ...extra });
  }
  moreInfo(id = this._config.entity) { this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: id }, bubbles: true, composed: true })); }
  go(path) { history.pushState(null, "", path); window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } })); }

  /** One plain service call. Nothing changes on screen until Home Assistant reports it; a failure shows a message. */
  async call(id, service, data = {}) {
    const [d, s] = service.includes(".") ? service.split(".") : [domain(id), service];
    toast("");
    // the last argument stops Home Assistant from adding its own error message to ours
    try { await this.hass.callService(d, s, { ...data, ...(id && { entity_id: id }) }, undefined, false); return true; }
    catch { this.renderRoot.querySelectorAll("mds-slider, mds-wheel").forEach((x) => x.release()); toast(`${(id && this.st(id)?.attributes.friendly_name) || "Home Assistant"} did not respond. Check that it is online, then try again.`); return false; }
  }
  toggle(id = this._config.entity) {
    const s = this.st(id);
    if (!s || NA.has(s.state)) return this.details(id);
    // turn_off goes out without a transition: with one, some Zigbee bulbs stay faintly lit
    return this.call(id, s.state === "off" ? "turn_on" : "turn_off");
  }
  /** Runs a standard Home Assistant action from the config, or the card's own default. */
  act(key, fallback) {
    const a = this._config[key];
    if (!a) return fallback?.();
    if (a.action === "toggle") return this.toggle(a.entity);
    if (a.action === "more-info") return this.moreInfo(a.entity);
    if (a.action === "navigate") return this.go(a.navigation_path);
    if (a.action === "url") return window.open(a.url_path, "_blank", "noopener");
    if (a.action === "perform-action" || a.action === "call-service") return this.call(undefined, a.perform_action ?? a.service, { ...a.data, ...a.service_data, ...a.target });
  }

  /** The full-size button. Everything the card says is in its label. */
  hit(label, { tap, hold, double, pressed, key } = {}) {
    this._p ??= {};
    const p = this._p.h ??= press((e) => this._do.tap?.(e), (e) => this._do.hold?.(e), double && ((e) => this._do.double?.(e)));
    this._do = { tap, hold, double };
    return html`<button class="hit" aria-label=${label} aria-pressed=${pressed ?? nothing} @pointerdown=${p.down} @pointermove=${p.move} @pointerup=${p.end} @pointercancel=${p.end} @pointerleave=${p.end} @click=${p.click} @keydown=${key ?? nothing} @contextmenu=${(e) => e.preventDefault()}></button>`;
  }
  info(id = this._config.entity, name = this.name()) {
    return this._config.details === false ? nothing : html`<button class="info" aria-label="Details of ${name}" @click=${() => this.details(id)}><ha-icon .icon=${"mdi:information-outline"} aria-hidden="true"></ha-icon></button>`;
  }
  row({ icon, title, sub, cls = "", tap }) {
    return html`<ha-card class="row ${cls}">${tap ? this.hit(`${title}, ${typeof sub === "string" ? sub : ""}`, { tap }) : nothing}
      <span class="chip s"><ha-icon .icon=${icon} aria-hidden="true"></ha-icon></span>
      <div class="tx"><div class="t s">${title}</div>${sub ? html`<div class="s1">${sub}</div>` : nothing}</div></ha-card>`;
  }
  missing(id = this._config.entity) {
    return this.row({ icon: "mdi:help-circle-outline", title: id, sub: "Not found. Check the entity name", cls: "off-line" });
  }
}

export const ACCENT = { name: "accent", selector: { select: { mode: "dropdown", options: ACCENTS.map((value) => ({ value, label: cap(value) })) } } };
export const grid = (...schema) => ({ type: "grid", name: "", schema });

const LABELS = { fan_speed: "Fan speed (humidifiers)", presets: "Light presets: warm, cool, 60%, 4000 or #ff8800", slide: "Drag sideways to adjust", slide_climate: "Drag up and down for the thermostat", hints: "Show drag arrows", popup: "Open the card's own popup first", accent: "Colour", path: "Page to open", lights: "Lights to count", climate: "Thermostat", controls: "Show controls", details: "Show details button", secondary: "Second line", secondary_entity: "Second reading", live: "Coloured icon when true", low: "Low below %", max: "Rows before “Show more”", temp_min: "Lowest temperature", temp_max: "Highest temperature", active_states: "States that count as running", kind: "Shows" };
/** Buttons for colours in a light's popup. */
export const PRESETS = { name: "presets", selector: { text: { multiple: true } } };
export function checkPresets({ presets }) {
  if (presets === undefined) return;
  if (!Array.isArray(presets)) throw new Error("presets must be a list");
  const bad = presets.find((p) => !preset(p));
  if (bad !== undefined) throw new Error(`Preset "${bad}" is not valid. Use warm, cool, a percentage such as 60%, kelvin such as 4000, or a colour such as "#ff8800"`);
}
const POPUP = { name: "popup", default: true, selector: { boolean: {} } };
export function register(type, cls, name, description) {
  const form = cls.getConfigForm;
  if (form) cls.getConfigForm = () => ({ schema: [...form().schema, POPUP], computeLabel: (s) => LABELS[s.name] ?? cap(s.name) });
  if (!customElements.get(type)) customElements.define(type, cls);
  window.customCards ??= [];
  if (!window.customCards.some((c) => c.type === type)) window.customCards.push({ type, name, description, preview: true });
}
