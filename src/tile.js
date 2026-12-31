import { html, css, svg, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { MdsCard, NA, domain, num, deg, cap, ago, register, grid, ACCENT, PRESETS, checkPresets } from "./base.js";
import { history, scale, path, bounds } from "./data.js";
import { onTrack } from "./slider.js";

const SWITCHED = new Set(["light", "switch", "fan", "humidifier", "input_boolean", "automation", "siren"]);
const ACCENT_OF = { light: "yellow", fan: "teal", humidifier: "teal", climate: "orange", media_player: "purple", cover: "blue", switch: "green", input_boolean: "green", automation: "green" };
const PROBLEM = new Set(["smoke", "gas", "carbon_monoxide", "moisture", "tamper", "safety", "problem"]);
const OPENING = new Set(["door", "window", "garage_door", "opening"]);
const HOLD = 700; // ms to unlock

/** One card for almost any device. The entity decides what it shows and which control it gets. */
export class MdsTileCard extends MdsCard {
  static properties = { ...MdsCard.properties, _pts: { state: true }, _target: { state: true }, _ask: { state: true }, _busy: { state: true } };
  static styles = [...MdsCard.styles, css`
    .art { position: absolute; inset: -24px; background-size: cover; background-position: center; filter: blur(24px); opacity: 0.25; z-index: -1; }
    ha-card:has(> .art) { isolation: isolate; --track: color-mix(in srgb, var(--_ink) 16%, transparent); --fg2: color-mix(in srgb, var(--_ink) 80%, var(--_card)); } /* text stays readable on any cover */
    .slides .hit { touch-action: pan-y; }
    .read { display: flex; align-items: center; gap: 8px; } .read .tx { flex: 1; } .read .num { font-size: 28px; } .read .s1 { margin: 0; display: flex; align-items: center; gap: 3px; --mdc-icon-size: 15px; }
    .spark { direction: ltr; flex: 1; display: grid; grid-template: minmax(0, 1fr) 16px / minmax(0, 1fr) auto; gap: 4px 6px; margin-top: 10px; min-height: 60px; color: var(--fg2); font-size: 12px; line-height: 16px; font-variant-numeric: tabular-nums; }
    .spark .p { position: relative; border-block: 1px solid color-mix(in srgb, var(--_ink) 12%, transparent); } .spark svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    .spark .y, .spark .x { display: flex; justify-content: space-between; } .spark .y { flex-direction: column; margin-block: -7px; text-align: end; }
    .spark .mid { display: none; } @container (min-width: 220px) { .spark .mid { display: inline; } }
    .pic { display: grid; }
    @keyframes up { from { translate: 0 7px; opacity: 0; } } @keyframes dn { from { translate: 0 -7px; opacity: 0; } }
    @keyframes pop { from { scale: 0.5; rotate: -14deg; opacity: 0; } }
    @keyframes wait { 50% { opacity: 0.35; } }
    .step { display: flex; align-items: center; justify-content: space-between; flex: 1; height: 40px; border-radius: 20px; background: var(--track); }
    .step .v span { display: block; } .step .v { font-size: 15px; font-weight: 500; font-variant-numeric: tabular-nums; }
    .step .btn, .step .btn:not(.round):not(:disabled):active { flex: none; width: 48px; background: none; scale: none; }
    .step .btn { justify-content: flex-start; padding-inline: 4px; } .step .v + .btn { justify-content: flex-end; } /* same gap all round */
    @container (max-width: 156px) { .step .btn, .step .btn:not(.round):not(:disabled):active { width: 34px; padding-inline: 2px; } } /* leaves room for the number */
    .step .btn:not(:disabled):active ha-icon { background: color-mix(in srgb, var(--_ink) 16%, var(--_card)); }
    .step .btn ha-icon { flex: none; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 16px; background: var(--_card); --mdc-icon-size: 18px; }
    .lock i { position: absolute; inset: 0; background: color-mix(in srgb, var(--fg) 22%, transparent); border-radius: inherit; translate: -100%; }
    .lock span { position: relative; }
    .lock:dir(rtl) i { translate: 100%; }
    .lock:is(.down, .busy) i { translate: 0; } .lock.busy { opacity: 1; }
    /* The fill runs for as long as you must hold, falls back when you let go, and breathes while the lock is moving. */
    @media (prefers-reduced-motion: no-preference) {
      .lock i { transition: translate 260ms cubic-bezier(0.2, 0, 0, 1); } .lock.down i { transition: translate ${HOLD}ms linear; } .lock.busy i { animation: wait 1.2s ease-in-out infinite; }
      .step .up { animation: up 160ms ease-out; } .step .dn { animation: dn 160ms ease-out; }
      .step ha-icon { transition: background-color 150ms ease-out; }
      .pic.pop { animation: pop 450ms var(--_spring); }
    }
    .grp { gap: 4px; flex-wrap: wrap; } .grp .btn { flex: 1 1 auto; padding-inline: 8px; }
    .problem .s1 { color: var(--_ink); }
  `];
  static getConfigForm() {
    return { schema: [
      { name: "entity", required: true, selector: { entity: {} } },
      grid({ name: "name", selector: { text: {} } }, { name: "icon", selector: { icon: {} }, context: { icon_entity: "entity" } }, ACCENT),
      grid({ name: "controls", default: true, selector: { boolean: {} } }, { name: "details", default: true, selector: { boolean: {} } }, { name: "slide", default: true, selector: { boolean: {} } }),
      { name: "secondary_entity", selector: { entity: {} } }, { name: "fan_speed", selector: { entity: { domain: ["select", "input_select"] } } }, PRESETS,
      { name: "tap_action", selector: { ui_action: {} } }, { name: "hold_action", selector: { ui_action: {} } },
    ] };
  }
  static getStubConfig(hass) { return { entity: Object.keys(hass.states).find((e) => e.startsWith("light.")) ?? "sun.sun" }; }
  check(c) { if (!c.entity) throw new Error("Pick an entity"); checkPresets(c); }
  watch() { return [this._config.entity, this._config.secondary_entity, this._config.fan_speed]; }
  getCardSize() { return 3; }
  getGridOptions() { return { columns: 6, rows: domain(this._config.entity).endsWith("select") ? "auto" : this.#tall() ? 3 : 2, min_columns: 5, min_rows: 2 }; }
  /** Has a control or a chart, so it needs three rows. Used before hass is known, so it reads the domain only. */
  #tall() { return this._config.controls !== false && !["binary_sensor", "switch", "input_boolean", "automation", "button", "input_button", "scene", "script", "update", "person"].includes(domain(this._config.entity)); }

  get #temp() { return this.#chart && this.st().attributes.device_class === "temperature"; }
  get #chart() { const s = this.st(); return domain(s?.entity_id) === "sensor" && ["temperature", "humidity"].includes(s.attributes.device_class); }
  willUpdate() { if (this.#chart && this._config.controls !== false && !this._loading) this.#load(); }
  async #load() {
    this._loading = true;
    try { this._pts = await history(this.hass, this._config.entity); } catch { this._pts = []; }
    clearTimeout(this._timer);
    this._timer = setTimeout(() => { this._loading = false; this.requestUpdate(); }, 600000);
  }
  disconnectedCallback() { super.disconnectedCallback(); clearTimeout(this._timer); clearTimeout(this._hold); clearTimeout(this._send); this._unturn?.(); this._loading = false; }

  render() {
    const s = this.st(), c = this._config;
    if (!s) return this.missing();
    const d = domain(c.entity), na = NA.has(s.state), k = this.look(s, d, na), name = this.name(s);
    const tap = () => this.act("tap_action", k.tap ?? (() => this.details())), hold = () => this.act("hold_action", () => this.details());
    const control = !na && c.controls !== false ? this.control(s, d, name) : nothing;
    const value = k.value !== undefined;
    // On lights and fans the icon opens the details; the rest of the card switches.
    // The icon springs in when the device changes, not when the page loads.
    const look = `${k.cls}/${k.icon ?? ""}`; if (this._look !== look) { this._pop = this._look !== undefined; this._look = look; }
    const chip = keyed(look, html`<span class="pic ${this._pop ? "pop" : ""}">${this.icon(s, k.icon)}</span>`);
    if (this.#chart && c.controls !== false && !na) return html`<ha-card class=${c.accent ?? k.accent ?? "blue"}>${this.hit(`${name}, ${k.value}${k.unit ?? ""}, ${k.sub}`, { tap, hold })}
      <div class="read"><span class="chip s">${chip}</span><div class="tx"><div class="num">${k.value}${k.unit ? html`<small>${k.unit}</small>` : nothing}</div><div class="s1">${k.hum ? html`<ha-icon icon="mdi:water-percent" aria-hidden="true"></ha-icon>${k.hum}` : k.sub}</div></div></div>${this.#spark()}</ha-card>`;
    const mid = control === nothing && !na ? "m" : "";
    // Drag sideways anywhere on the card. It moves the slider, or the target of a thermostat.
    const slides = c.slide === false ? false : ["light", "fan", "humidifier"].includes(d) ? control !== nothing : d === "climate" && control !== nothing && s.state !== "off";
    const drag = (e) => { if (!slides || !e.target.classList.contains("hit")) return; if (d === "climate") this.#turn(e, s); else this.renderRoot.querySelector("mds-slider")?.follow(e, () => this._p.h.skip()); };
    return html`<ha-card @pointerdown=${drag} class="${slides ? "slides" : ""} ${mid} ${k.cls} ${c.accent ?? k.accent ?? "blue"} ${na ? "off-line" : ""}">
      ${k.art ? html`<div class="art" style=${`background-image:url("${k.art.replaceAll('"', "%22")}")`}></div>` : nothing}
      ${this.hit(`${name}, ${value ? k.value + ", " : ""}${k.sub ?? ""}`, { tap, hold, pressed: SWITCHED.has(d) ? String(k.cls === "on") : undefined })}
      <div class="top">${k.cls === "on" || SWITCHED.has(d) ? html`<button class="chip chipbtn" aria-label="Details of ${name}" @click=${() => this.details()}>${chip}</button>` : html`<span class="chip">${chip}</span>`}${k.tap || c.tap_action ? this.info(c.entity, name) : nothing}</div>
      <div class="sp"></div>
      ${value ? html`<div class="num">${k.value}${k.unit ? html`<small>${k.unit}</small>` : nothing}</div><div class="s1">${k.sub}</div>` : html`<div class="t">${name}</div>${d.endsWith("select") && control !== nothing ? nothing : html`<div class="s1">${k.sub}</div>`}`}
      ${control}</ha-card>`;
  }

  /** Colour role, texts and tap action per device type. */
  look(s, d, na) {
    const a = s.attributes, on = s.state === "on", lang = this.hass.language, accent = ACCENT_OF[d];
    if (na) return { cls: "", sub: "Unavailable" };
    if (SWITCHED.has(d)) {
      const pct = d === "light" ? num(a.brightness) && Math.max(1, Math.round(a.brightness / 2.55)) : num(a.percentage);
      const sub = d === "humidifier" ? (on ? `${a.current_humidity ?? "–"}${this.speed ? "" : "%"} → ${a.humidity}%${this.speed ? ` · ${cap(this.speed.state)}` : ""}` : a.current_humidity != null ? `Off · ${a.current_humidity}%` : "Off") : !on ? "Off" : pct ? pct + "%" : "On";
      const icon = d === "fan" ? (on ? "mdi:fan" : "mdi:fan-off") : d === "humidifier" ? (on ? "mdi:air-humidifier" : "mdi:air-humidifier-off") : undefined;
      return { cls: on ? "on" : "", accent, sub, icon, tap: () => this.toggle() };
    }
    if (d === "climate") {
      const act = a.hvac_action, live = act ? ["heating", "cooling", "drying", "fan", "preheating"].includes(act) : s.state === "heat" && num(a.current_temperature) < num(a.temperature);
      return { cls: live ? "live" : "", accent: act === "cooling" ? "blue" : "orange", icon: s.state === "off" ? "mdi:power" : live && act !== "cooling" ? "mdi:fire" : "mdi:thermostat", sub: `${s.state === "off" ? "Off" : act ? cap(act) : live ? "Heating" : "Idle"} · ${deg(a.current_temperature)}` };
    }
    if (d === "lock") {
      const locked = s.state === "locked", bad = s.state === "jammed" || a.is_jammed;
      return { cls: locked || s.state === "locking" ? "" : "live", accent: "red", icon: bad ? "mdi:lock-alert" : locked ? "mdi:lock" : "mdi:lock-open-variant", sub: bad ? "Jammed" : this.text(s) };
    }
    if (d === "binary_sensor") {
      const dc = a.device_class, open = OPENING.has(dc), bad = PROBLEM.has(dc);
      return { cls: on ? (bad ? "live problem" : "live") : "", accent: bad ? "red" : open ? "orange" : "blue", sub: `${this.text(s)} · ${ago(s.last_changed, lang)}` };
    }
    if (d === "media_player") {
      const live = s.state === "playing";
      return { cls: live ? "live" : "", accent, icon: a.media_title ? "mdi:music-note" : undefined, art: ["playing", "paused"].includes(s.state) ? a.entity_picture_local ?? a.entity_picture : undefined, sub: a.media_title ? [a.media_title, a.media_artist].filter(Boolean).join(" · ") : this.text(s) };
    }
    if (d === "cover") return { cls: s.state === "closed" ? "" : "live", accent, sub: a.current_position != null && s.state === "open" ? `Open · ${a.current_position}%` : this.text(s) };
    if (["scene", "script", "button", "input_button"].includes(d)) return { cls: on ? "live" : "", accent: "purple", sub: on ? "Running" : "Ready to run", tap: () => this.call(s.entity_id, d.endsWith("button") ? "press" : "turn_on") };
    if (num(s.state) !== null) {
      const o = this._config.secondary_entity && this.st(this._config.secondary_entity), extra = o && !NA.has(o.state) ? (o.attributes.device_class === "humidity" ? `${Math.round(o.state)}% humidity` : this.text(o)) : this.name(s);
      return this.#temp ? { cls: "", accent: "orange", value: deg(s.state), sub: extra, hum: extra.endsWith("% humidity") && extra.split(" ")[0] } : { cls: "", value: (+s.state).toLocaleString(lang, { maximumFractionDigits: 1 }), unit: a.unit_of_measurement, sub: extra };
    }
    return { cls: "", sub: this.text(s) };
  }

  control(s, d, name) {
    const a = s.attributes, id = s.entity_id, off = s.state === "off";
    if (d === "light" && a.supported_color_modes?.some((m) => m !== "onoff")) {
      let last = 0;
      const send = (v, extra) => (v ? this.call(id, "turn_on", { brightness_pct: v, ...extra }) : this.call(id, "turn_off"));
      return html`<div class="ctl"><mds-slider label="Brightness of ${name}" .value=${Math.round((a.brightness ?? 0) / 2.55)} ?off=${off}
        @slide=${(e) => { const n = Date.now(); if (n - last > 300) { last = n; send(e.detail.value); } }} @set=${(e) => send(e.detail.value, { transition: 0.3 })} @cancel=${(e) => send(e.detail.value, { transition: 0.3 })}></mds-slider></div>`;
    }
    if (d === "fan" && a.supported_features & 1) return html`<div class="ctl"><mds-slider label="Speed of ${name}" .value=${a.percentage ?? 0} step=${a.percentage_step ?? 1} ?off=${off}
        @set=${(e) => (e.detail.value ? this.call(id, "set_percentage", { percentage: e.detail.value }) : this.call(id, "turn_off"))}></mds-slider>
        ${a.supported_features & 2 ? html`<button class="btn round ${a.oscillating && !off ? "is" : ""}" aria-label="Oscillate" aria-pressed=${String(!!a.oscillating)} ?disabled=${off} @click=${() => this.call(id, "oscillate", { oscillating: !a.oscillating })}><ha-icon icon="mdi:arrow-oscillating" aria-hidden="true"></ha-icon></button>` : nothing}</div>`;
    if (d === "humidifier") return html`<div class="ctl"><mds-slider label="Target humidity of ${name}" .value=${a.humidity} min=${Math.floor((a.min_humidity ?? 0) / 5) * 5} max=${a.max_humidity ?? 100} step="5" ?off=${off} @set=${(e) => this.call(id, "set_humidity", { humidity: e.detail.value })}></mds-slider>${this.speed && !this.inPopup ? html`<button class="btn round" aria-label="Fan speed of ${name}, ${cap(this.speed.state)}" @click=${() => this.details()}><ha-icon icon="mdi:fan" aria-hidden="true"></ha-icon></button>` : nothing}</div>`;
    if (d === "cover" && a.current_position != null) return html`<div class="ctl"><mds-slider label="Position of ${name}" .value=${a.current_position} @set=${(e) => this.call(id, "set_cover_position", { position: e.detail.value })}></mds-slider></div>`;
    if (d === "climate" && num(a.temperature) !== null) {
      const v = this._target ?? a.temperature, step = a.target_temp_step ?? 0.5;
      const add = (n) => {
        this._dir = n > 0 ? "up" : "dn";
        this.#aim(s, (this._target ?? a.temperature) + n);
        this.#sendTarget(id, 600); // several quick taps become one call
      };
      return html`<div class="ctl"><div class="step" role="group" aria-label="Target temperature"><button class="btn" aria-label="Lower" ?disabled=${off} @click=${() => add(-step)}><ha-icon icon="mdi:minus" aria-hidden="true"></ha-icon></button><span class="v" aria-live="polite">${keyed(v, html`<span class=${this._dir ?? ""}>${off ? "Off" : deg(v)}</span>`)}</span><button class="btn" aria-label="Raise" ?disabled=${off} @click=${() => add(step)}><ha-icon icon="mdi:plus" aria-hidden="true"></ha-icon></button></div></div>`;
    }
    if (d === "media_player") {
      const f = a.supported_features ?? 0, playing = s.state === "playing", b = (icon, label, service, ok, is = "") => html`<button class="btn ${is}" aria-label=${label} ?disabled=${!ok} @click=${() => this.call(id, service)}><ha-icon .icon=${icon} aria-hidden="true"></ha-icon></button>`;
      return html`<div class="ctl">${b("mdi:skip-previous", "Previous", "media_previous_track", f & 16)}${b(playing ? "mdi:pause" : "mdi:play", playing ? "Pause" : "Play", "media_play_pause", f & 16385, playing ? "is" : "")}${b("mdi:skip-next", "Next", "media_next_track", f & 32)}</div>`;
    }
    if (d === "lock") return this.#lock(s);
    if ((d === "select" || d === "input_select") && a.options?.length <= 4) return this.choices(s, name);
    return nothing;
  }

  #aim({ attributes: a }, v) { clearTimeout(this._send); this._target = Math.min(a.max_temp ?? 35, Math.max(a.min_temp ?? 5, v)); }
  #sendTarget(id, wait) {
    clearTimeout(this._send);
    this._send = setTimeout(async () => { await this.call(id, "set_temperature", { temperature: this._target }); this._send = setTimeout(() => { this._target = undefined; }, 1500); }, wait);
  }
  /** Thermostat: 16 px sideways is one degree. The number follows; the command goes out on release. */
  #turn(e, s) {
    if (e.button > 0 || this._unturn) return;
    const step = s.attributes.target_temp_step ?? 0.5, v0 = this._target ?? s.attributes.temperature, dir = getComputedStyle(this).direction === "rtl" ? -1 : 1, card = this.getBoundingClientRect();
    let moving = false;
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      const dx = ev.clientX - e.clientX, dy = ev.clientY - e.clientY;
      if (!moving) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return;
        if (Math.abs(dy) >= Math.abs(dx) || !this._p.h.skip()) return this._unturn();
        moving = true; this._dir = ""; // no number slide while dragging
      }
      this.#aim(s, !onTrack("x", card, e, ev) ? v0 : v0 + Math.round((dir * dx) / 16 / step) * step);
    };
    const end = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      this._unturn();
      if (!moving) return;
      if (ev.type === "pointercancel" || !onTrack("x", card, e, ev) || this._target === s.attributes.temperature) this._target = undefined;
      else this.#sendTarget(s.entity_id, 0);
    };
    const on = [["pointermove", move], ["pointerup", end], ["pointercancel", end]];
    this._unturn = () => { on.forEach(([n, f]) => removeEventListener(n, f)); this._unturn = undefined; };
    on.forEach(([n, f]) => addEventListener(n, f));
  }

  /** The fan speed of a humidifier lives in its own select entity. */
  get speed() { const s = this.st(this._config.fan_speed); return s && !NA.has(s.state) ? s : undefined; }
  choices(s, name, off = false) {
    return html`<div class="ctl grp" role="group" aria-label=${name}>${s.attributes.options.map((o) => html`<button class="btn ${o === s.state ? "is" : ""}" aria-pressed=${String(o === s.state)} ?disabled=${off} @click=${() => o !== s.state && this.call(s.entity_id, "select_option", { option: o })}>${cap(o)}</button>`)}</div>`;
  }

  /** Locking is one tap. Unlocking needs a hold; with a keyboard or screen reader, a second press. */
  #lock(s) {
    const id = s.entity_id, unlock = async () => {
      this._busy = true; // until the lock reports, or 10 s
      window.dispatchEvent(new CustomEvent("haptic", { detail: "medium" })); // the Home Assistant app buzzes
      const ok = await this.call(id, "unlock");
      clearTimeout(this._wait); this._wait = setTimeout(() => { this._busy = false; }, ok ? 10000 : 0);
    };
    if (s.state !== "locked") { clearTimeout(this._wait); this._busy = false; }
    if (s.state !== "locked") return html`<div class="ctl"><button class="btn is" ?disabled=${["locking", "unlocking"].includes(s.state)} @click=${() => this.call(id, "lock")}>${s.state === "unlocking" ? "Unlocking" : s.state === "locking" ? "Locking" : "Lock"}</button></div>`;
    const stop = (e) => { clearTimeout(this._hold); e.currentTarget.classList.remove("down"); };
    return html`<div class="ctl"><button class="btn lock ${this._busy ? "busy" : ""}" ?disabled=${!!this._busy} @contextmenu=${(e) => e.preventDefault()}
      @pointerdown=${(e) => { const b = e.currentTarget; b.classList.add("down"); this._hold = setTimeout(() => { b.classList.remove("down"); unlock(); }, HOLD); }} @pointerup=${stop} @pointercancel=${stop} @pointerleave=${stop}
      @click=${(e) => { if (e.detail) return; if (this._ask) { this._ask = false; unlock(); } else { this._ask = true; setTimeout(() => { this._ask = false; }, 4000); } }}><i></i><span aria-live="polite">${this._busy ? "Unlocking" : this._ask ? "Press again" : "Hold to unlock"}</span></button></div>`;
  }

  /** The last day with its axes: highest and lowest value, start and now. */
  #spark() {
    if (!(this._pts?.length > 1)) return html`<div class="spark"></div>`;
    const p = scale(this._pts, 200, 60, { pad: 0 }), line = path(p), [lo, hi] = bounds(this._pts), c = this.#temp ? "var(--_temp)" : "var(--_line)", f = (v) => (this.#temp ? deg(v) : Math.round(v) + "%");
    const time = (t) => new Date(Math.round(t / 1800) * 1800000).toLocaleTimeString(this.hass.language === "en" ? "en-GB" : this.hass.language, { hour: "2-digit", minute: "2-digit" });
    return html`<div class="spark" aria-hidden="true"><div class="p"><svg viewBox="0 0 200 60" preserveAspectRatio="none">${svg`<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color=${c} stop-opacity=".35"/><stop offset="1" stop-color=${c} stop-opacity="0"/></linearGradient></defs><path d="${line}L200,60L0,60Z" fill="url(#g)"/><path d=${line} fill="none" stroke=${c} stroke-width="2" vector-effect="non-scaling-stroke"/>`}</svg></div>
      <div class="y"><span>${f(hi)}</span><span>${f(lo)}</span></div><div class="x"><span>${time(p[0].t)}</span><span class="mid">${time((p[0].t + p.at(-1).t) / 2)}</span><span>Now</span></div></div>`;
  }
}
register("mds-tile-card", MdsTileCard, "My Dashboard: Tile", "One card for lights, fans, climate, locks, media, sensors and more");
