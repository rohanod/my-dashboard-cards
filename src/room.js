import { html, css, nothing } from "lit";
import { MdsCard, NA, deg, num, register, grid, ACCENT } from "./base.js";

const ARM = 300, HOLD = 400;

/**
 * Lights and temperature of one room.
 * Tap switches. Drag sideways: brightness. Press for a moment, then drag up or down: thermostat.
 * A quick vertical swipe scrolls the page. Hold, or double tap, opens the room.
 */
export class MdsRoomCard extends MdsCard {
  static properties = { ...MdsCard.properties, _g: { state: true } };
  static styles = [...MdsCard.styles, css`
    .hit { touch-action: pan-y; }
    .foot { display: flex; align-items: flex-end; gap: 4px 12px; }
    .foot .tx { flex: 1; }
    .temp { display: flex; align-items: center; gap: 5px; --mdc-icon-size: 16px; white-space: nowrap; }
    .temp .c { font-size: 22px; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; } .temp .to { color: var(--fg2); font-variant-numeric: tabular-nums; }
    .on .temp { --_heat: #b02828; } :host([dark]) .on .temp { --_heat: #861414; }
    .temp ha-icon { color: var(--fg2); } .temp.heat :is(.ar, .to) { color: var(--_heat); font-weight: 600; }
    @container (max-width: 260px) { .foot { flex-direction: column; align-items: flex-start; } .foot .tx { width: 100%; } }
    /* Each hint sits beside the value it changes: sideways for brightness, up and down for the thermostat. */
    .hint { flex: none; display: inline-flex; color: var(--fg2); --mdc-icon-size: 14px; } .foot .s1 { display: flex; align-items: center; gap: 5px; } .foot .s1 > span:first-child { overflow: hidden; text-overflow: ellipsis; }
    @container (max-width: 156px) { .temp { gap: 3px; --mdc-icon-size: 14px; } .temp .c { font-size: 19px; } .hint { display: none; } }
    .ov { position: absolute; inset: 0; z-index: 3; display: grid; place-content: center; justify-items: center; gap: 2px; border-radius: var(--_radius); background: var(--accent); color: var(--ink-on); }
    /* Cancelling keeps the layout: the words change, the number fades. */
    .ov.out :is(.n, .m) { opacity: 0.45; }
    @media (prefers-reduced-motion: no-preference) { .ov { transition: opacity 120ms ease-out; } .ov :is(.n, .m) { transition: opacity 120ms ease-out; } .ov .m i { transition: transform 140ms ease-out; } @starting-style { .ov { opacity: 0; } } }
    /* The thermostat's bar stands beside the number, because you drag up and down. */
    .ov.y { grid-template-columns: 112px 8px; column-gap: 10px; } /* fixed, so "Release to cancel" does not push the bar */ .ov.y .l, .ov.y .n { grid-column: 1; } .ov.y .l { align-self: end; }
    .ov.y .m { grid-area: 1 / 2 / 3 / 3; width: 8px; height: 88px; margin: 0; } .ov.y .m i { transform-origin: 0 100%; }
    .ov .l { font-size: 13px; white-space: nowrap; } .ov .n { font-size: 40px; letter-spacing: -0.04em; line-height: 1.05; font-variant-numeric: tabular-nums; }
    .ov .m { width: 104px; height: 8px; margin-top: 10px; border-radius: 4px; background: var(--track); overflow: hidden; } .ov .m i { display: block; height: 100%; background: var(--tone); transform-origin: 0 0; }
    @container (max-width: 156px) { .ov.y { grid-template-columns: 102px 8px; column-gap: 6px; } .ov .l { font-size: 12px; letter-spacing: -0.02em; } .ov .n { font-size: 34px; } }
  `];
  static getConfigForm() {
    return { schema: [
      { name: "entity", required: true, selector: { entity: { domain: ["light", "switch"] } } },
      { name: "climate", selector: { entity: { domain: "climate" } } },
      { name: "lights", selector: { entity: { domain: "light", multiple: true } } },
      grid({ name: "name", selector: { text: {} } }, { name: "icon", selector: { icon: {} } }, ACCENT),
      { name: "path", selector: { navigation: {} } },
      grid(...["slide", "slide_climate", "hints", "details"].map((name) => ({ name, default: true, selector: { boolean: {} } }))),
      grid({ name: "temp_min", selector: { number: { min: 5, max: 30, step: 0.5, mode: "box" } } }, { name: "temp_max", selector: { number: { min: 5, max: 35, step: 0.5, mode: "box" } } }),
    ] };
  }
  static getStubConfig(hass) { return { entity: Object.keys(hass.states).find((e) => e.startsWith("light.")) ?? "light.example", name: "Living room" }; }
  check(c) { if (!c.entity) throw new Error("Pick the light of the room"); }
  watch() { return [this._config.entity, this._config.climate, ...(this._config.lights ?? [])]; }
  getCardSize() { return 3; }
  getGridOptions() { return { columns: 12, rows: 3, min_columns: 6, min_rows: 3 }; }
  disconnectedCallback() { super.disconnectedCallback(); this._stop?.(); }

  get #level() { const s = this.st(); return s?.state === "on" ? Math.max(1, Math.round((s.attributes.brightness ?? 255) / 2.55)) : 0; }
  get #limits() { return [this._config.temp_min ?? 16, this._config.temp_max ?? 26]; }
  #open() { return this._config.path ? this.go(this._config.path) : this.details(); }
  details(id = this._config.entity) { const { lights, climate } = this._config; super.details(id, id === this._config.entity ? { lights, climate, icon: this._config.icon ?? "mdi:sofa-outline", accent: this._config.accent ?? "purple" } : undefined); }
  #light(v, extra) { return v ? this.call(this._config.entity, "turn_on", { brightness_pct: v, ...extra }) : this.call(this._config.entity, "turn_off"); }
  #heat(v) { return this.call(this._config.climate, "set_temperature", { temperature: v }); }

  #down = (e) => {
    if (e.button > 0 || this._stop) return;
    const touch = e.pointerType === "touch", dir = getComputedStyle(this).direction === "rtl" ? -1 : 1, card = this.getBoundingClientRect(), target = this._config.slide_climate === false ? null : num(this.st(this._config.climate)?.attributes.temperature), b0 = this.#level, [lo, hi] = this.#limits;
    const dims = this._config.slide !== false && this.st()?.attributes.supported_color_modes?.some((m) => m !== "onoff");
    const g = { id: e.pointerId, axis: null, armed: !touch, t: Date.now(), val: null, sent: 0 };
    this._skip = false;
    const arm = touch && target !== null ? setTimeout(() => { g.armed = true; this._g = { axis: "y", val: target }; }, ARM) : 0;
    const hold = setTimeout(() => { if (!g.axis && !touch) { this._skip = true; stop(); this.#open(); } }, HOLD);
    // Touch may leave the card a little; a sideways drag on a full-width card never cancels.
    const wide = card.width >= innerWidth * 0.8;
    const inside = (x, y) => { const my = touch ? 56 : 8, mx = !touch ? 8 : g.axis === "x" && wide ? Infinity : 40; return x >= card.left - mx && x <= card.right + mx && y >= card.top - my && y <= card.bottom + my; };
    const block = (ev) => { if (ev.cancelable && (g.axis === "x" || (g.armed && touch))) ev.preventDefault(); };
    const move = (ev) => {
      if (ev.pointerId !== g.id) return;
      const dx = ev.clientX - e.clientX, dy = ev.clientY - e.clientY;
      if (!g.axis) {
        if (Math.hypot(dx, dy) < 10) return;
        g.axis = Math.abs(dx) >= Math.abs(dy) ? (dims ? "x" : "none") : g.armed && target !== null ? "y" : "none";
        this._skip = true; clearTimeout(arm); clearTimeout(hold);
        if (g.axis === "none") this._g = undefined;
      }
      if (g.axis === "none") return;
      const ok = inside(ev.clientX, ev.clientY);
      if (g.axis === "x") {
        g.val = Math.max(0, Math.min(100, Math.round(b0 + dir * (dx / card.width) * 100)));
        if (ok && Date.now() - g.sent > 300) { g.sent = Date.now(); this.#light(g.val); }
      } else g.val = Math.max(lo, Math.min(hi, Math.round((target - dy / 16) * 2) / 2));
      this._g = { axis: g.axis, val: ok ? g.val : g.axis === "x" ? b0 : target, out: !ok }; // outside: what you go back to
    };
    const cancel = () => { stop(); if (g.axis === "x" && g.sent) this.#light(b0); };
    const up = (ev) => {
      if (ev.pointerId !== g.id) return;
      if (ev.type === "pointercancel") return cancel();
      const ok = inside(ev.clientX, ev.clientY);
      if (g.axis && g.axis !== "none" && !ok) return cancel();
      stop();
      if (g.axis === "x") this.#light(g.val, { transition: 0.3 });
      else if (g.axis === "y" && g.val !== target) this.#heat(g.val);
      else if (!g.axis && touch && Date.now() - g.t >= HOLD) { this._skip = true; this.#open(); }
    };
    const other = (ev) => { if (ev.pointerId !== g.id) cancel(); };
    const esc = (ev) => { if (ev.key === "Escape") { ev.preventDefault(); this._skip = true; cancel(); } };
    const on = [["pointermove", move], ["pointerup", up], ["pointercancel", up], ["pointerdown", other], ["keydown", esc]];
    const stop = this._stop = () => { clearTimeout(arm); clearTimeout(hold); on.forEach(([n, f]) => removeEventListener(n, f, true)); this.removeEventListener("touchmove", block); this._stop = undefined; this._g = undefined; };
    on.slice(0, 3).forEach(([n, f]) => addEventListener(n, f, true));
    setTimeout(() => { if (this._stop === stop) on.slice(3).forEach(([n, f]) => addEventListener(n, f, true)); });
    this.addEventListener("touchmove", block, { passive: false });
  };
  #click = (e) => {
    if (e.detail === 0) return this.toggle(); // keyboard or screen reader
    if (this._skip) { this._skip = false; return; }
    if (this._tap) { clearTimeout(this._tap); this._tap = undefined; return this.#open(); }
    this._tap = setTimeout(() => { this._tap = undefined; this.toggle(); }, 220);
  };
  // Arrow keys do what dragging does
  #key = (e) => {
    const d = { ArrowRight: 5, ArrowLeft: -5 }[e.key], t = { ArrowUp: 0.5, ArrowDown: -0.5 }[e.key], target = num(this.st(this._config.climate)?.attributes.temperature), [lo, hi] = this.#limits;
    if (!d && !(t && target !== null)) return;
    e.preventDefault();
    const v = d ? Math.max(0, Math.min(100, this.#level + d)) : Math.max(lo, Math.min(hi, target + t));
    if (d ? v !== this.#level : v !== target) d ? this.#light(v) : this.#heat(v);
  };

  render() {
    const c = this._config, s = this.st();
    if (!s) return this.missing();
    const na = NA.has(s.state), on = s.state === "on", ids = c.lights ?? s.attributes.entity_id ?? [], n = ids.filter((i) => this.st(i)?.state === "on").length || (on ? 1 : 0);
    const cl = this.st(c.climate), a = cl?.attributes, target = num(a?.temperature), heat = a?.hvac_action ? a.hvac_action === "heating" : cl?.state === "heat" && a.current_temperature < target;
    const sub = na ? "Unavailable" : on ? `${n} ${n === 1 ? "light" : "lights"} on${s.attributes.brightness != null ? ` · ${this.#level}%` : ""}` : "Lights off", name = this.name(s), g = this._g;
    const tl = cl ? `, ${deg(a.current_temperature)}${target !== null ? `, ${heat ? "heating to" : "target"} ${deg(target)}` : ""}` : "";
    const hint = (i) => (na || c.hints === false ? nothing : html`<span class="hint"><ha-icon .icon=${i} aria-hidden="true"></ha-icon></span>`), dims = c.slide !== false && s.attributes.supported_color_modes?.some((m) => m !== "onoff");
    return html`<ha-card class="${on ? "on" : ""} ${na ? "off-line" : ""} ${c.accent ?? "purple"}">
      <button class="hit" aria-label="${name}, ${sub}${tl}" aria-pressed=${String(on)} aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown" @pointerdown=${this.#down} @click=${this.#click} @keydown=${this.#key} @contextmenu=${(e) => e.preventDefault()}></button>
      <div class="top"><span class="chip">${this.icon(s, "mdi:sofa-outline")}</span>${this.info(c.entity, name)}</div><div class="sp"></div>
      <div class="foot"><div class="tx"><div class="t">${name}</div><div class="s1"><span>${on && !na && s.attributes.brightness != null ? `${n} on · ${this.#level}%` : sub}</span>${dims ? hint("mdi:arrow-left-right") : nothing}</div></div>
      ${cl ? html`<div class="temp ${heat ? "heat" : ""}"><span class="c">${deg(a.current_temperature)}</span>${target !== null && cl.state !== "off" ? html`<ha-icon class="ar" icon="mdi:chevron-right" aria-hidden="true"></ha-icon><span class="to">${deg(target)}</span>${c.slide_climate === false ? nothing : hint("mdi:arrow-up-down")}` : nothing}</div>` : nothing}</div>
      ${g ? html`<div class="ov ${g.axis} ${g.out ? "out" : ""}" aria-hidden="true"><span class="l">${g.out ? "Release to cancel" : g.axis === "x" ? "Brightness" : "Thermostat"}</span><span class="n">${g.axis === "x" ? (g.val ? g.val + "%" : "Off") : deg(g.val)}</span>
        <span class="m"><i style="transform:${g.axis === "x" ? `scaleX(${g.val / 100})` : `scaleY(${(g.val - this.#limits[0]) / (this.#limits[1] - this.#limits[0])})`}"></i></span></div>` : nothing}</ha-card>`;
  }
}
register("mds-room-card", MdsRoomCard, "My Dashboard: Room", "Lights and temperature of a room, with drag gestures");
