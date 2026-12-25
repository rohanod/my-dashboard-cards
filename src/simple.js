import { html, css, nothing } from "lit";
import { MdsCard, NA, num, cap, register, grid, ACCENT } from "./base.js";

/** Compact row: a link, a status or "nothing to report". Title and secondary accept Home Assistant templates. */
export class MdsRowCard extends MdsCard {
  static properties = { ...MdsCard.properties, _t: { state: true } };
  static getConfigForm() {
    return { schema: [grid({ name: "title", required: true, selector: { text: {} } }, { name: "icon", selector: { icon: {} } }), { name: "secondary", selector: { template: {} } }, { name: "live", selector: { template: {} } }, grid(ACCENT), { name: "entity", selector: { entity: {} } }, { name: "tap_action", selector: { ui_action: {} } }] };
  }
  static getStubConfig() { return { title: "All quiet", secondary: "Nothing running right now", icon: "mdi:sleep" }; }
  setConfig(c) { super.setConfig(c); this.#unsub(); }
  check(c) { if (!c.title && !c.entity) throw new Error("Add a title or an entity"); }
  getCardSize() { return 1; }
  getGridOptions() { return { columns: 6, rows: "auto", min_columns: 5 }; }
  willUpdate() { if (!this._subs && this.isConnected) this.#sub(); }
  disconnectedCallback() { super.disconnectedCallback(); this.#unsub(); }
  #unsub() { this._subs?.forEach((p) => p.then((u) => u()).catch(() => {})); this._subs = undefined; }
  #sub() {
    this._subs = ["title", "secondary", "live"].filter((k) => String(this._config[k] ?? "").match(/{[{%]/)).map((k) =>
      this.hass.connection.subscribeMessage((m) => { this._t = { ...this._t, [k]: m.error ? "" : String(m.result) }; }, { type: "render_template", template: this._config[k] }));
  }
  render() {
    const c = this._config, s = this.st(), v = (k) => (String(c[k] ?? "").match(/{[{%]/) ? this._t?.[k] ?? "" : c[k]), live = ["true", "on", "yes", "1"].includes(String(v("live")).toLowerCase());
    return this.row({ icon: c.icon ?? "mdi:information-outline", title: v("title") ?? this.name(s), sub: v("secondary") ?? (s && this.text(s)), cls: `${live ? "live" : ""} ${c.accent ?? "green"}`, tap: c.tap_action || c.entity ? () => this.act("tap_action", () => this.details()) : undefined });
  }
}
register("mds-row-card", MdsRowCard, "My Dashboard: Row", "A compact link or status line");

/** Greeting with date, weather and who is home. */
export class MdsHeaderCard extends MdsCard {
  static styles = [...MdsCard.styles, css`
    .h { display: flex; align-items: flex-start; gap: 16px; padding: 8px 4px 0; color: var(--_ink); font-family: var(--_font); }
    .tx { flex: 1; } h1 { margin: 0; font-size: 30px; font-weight: 400; letter-spacing: -0.03em; line-height: 1.15; text-wrap: balance; } p { margin: 6px 0 0; font-size: 14px; letter-spacing: 0; color: var(--_sub); }
    .av { position: relative; width: 48px; height: 48px; border-radius: 24px; background: var(--_card); color: var(--_ink); font-size: 16px; } .av img { width: 100%; height: 100%; border-radius: inherit; object-fit: cover; outline: 1px solid rgb(128 128 128 / 0.2); outline-offset: -1px; }
    .av i { position: absolute; inset-inline-end: -1px; bottom: -1px; width: 14px; height: 14px; border-radius: 7px; border: 2px solid var(--primary-background-color, #fff); background: #2f9e6e; }
  `];
  static getConfigForm() { return { schema: [{ name: "name", selector: { text: {} } }, { name: "weather", selector: { entity: { domain: "weather" } } }, { name: "person", selector: { entity: { domain: "person" } } }] }; }
  static getStubConfig(hass) { return { weather: Object.keys(hass.states).find((e) => e.startsWith("weather.")), person: Object.keys(hass.states).find((e) => e.startsWith("person.")) }; }
  watch() { return [this._config.weather, this._config.person]; }
  getCardSize() { return 2; }
  getGridOptions() { return { columns: "full", rows: "auto" }; }
  connectedCallback() { super.connectedCallback(); this._t = setInterval(() => this.requestUpdate(), 60000); }
  disconnectedCallback() { super.disconnectedCallback(); clearInterval(this._t); }
  render() {
    const h = new Date().getHours(), w = this.st(this._config.weather), p = this.st(this._config.person), name = this._config.name ?? this.hass.user?.name?.split(" ")[0] ?? "";
    const day = new Date().toLocaleDateString(this.hass.language === "en" ? "en-GB" : this.hass.language, { weekday: "long", day: "numeric", month: "long" });
    return html`<div class="h"><div class="tx"><h1>${h >= 5 && h < 12 ? "Good morning" : h >= 12 && h < 18 ? "Good afternoon" : "Good evening"}${name ? `, ${name}` : ""}</h1><p>${day}${w && !NA.has(w.state) ? ` · ${Math.round(w.attributes.temperature)}° ${this.text(w)}` : ""}</p></div>
      ${p ? html`<button class="av" aria-label="${p.attributes.friendly_name}, ${this.text(p)}" @click=${() => this.details(this._config.person)}>${p.attributes.entity_picture ? html`<img src=${p.attributes.entity_picture} alt="">` : (p.attributes.friendly_name ?? "?")[0]}${p.state === "home" ? html`<i></i>` : nothing}</button>` : nothing}</div>`;
  }
}
register("mds-header-card", MdsHeaderCard, "My Dashboard: Header", "Greeting, date, weather and who is home");

const RUN = { printing: ["Printing", "green"], running: ["Running", "green"], on: ["Running", "green"], finish: ["Finished", "green"], finished: ["Finished", "green"], pause: ["Paused", "yellow"], paused: ["Paused", "yellow"], prepare: ["Preparing", "yellow"], preparing: ["Preparing", "yellow"], slicing: ["Preparing", "yellow"], failed: ["Failed", "red"], error: ["Failed", "red"] };
/**
 * A job with an end: 3D printer, dryer, dishwasher. The card itself is the progress bar: a deeper tone of its own
 * colour fills in behind the text. It shrinks to one row while nothing runs. Pause, resume and stop take button entities.
 */
export class MdsProgressCard extends MdsCard {
  static styles = [...MdsCard.styles, css`
    .big { --fg: var(--ink-on); --fg2: color-mix(in srgb, var(--ink-on) 80%, var(--accent)); --soft: rgb(255 255 255 / 0.45); background: var(--accent); isolation: isolate; padding: 18px 20px; }
    /* Done, a gap, then what is left with a dot at the finish. */
    .prog { display: flex; gap: 4px; height: 14px; margin-top: 14px; } .prog i { height: 100%; border-radius: 7px; } .prog .a { flex: none; width: max(14px, calc((100% - 4px) * var(--v))); background: var(--ink-on); } .prog .b { position: relative; flex: 1; background: color-mix(in srgb, var(--ink-on) 16%, transparent); }
    .prog .b::after { content: ""; position: absolute; top: 5px; inset-inline-end: 5px; width: 4px; height: 4px; border-radius: 2px; background: var(--ink-on); } .prog.full { gap: 0; } .prog.full .b { display: none; }
    .hd { position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0 16px; align-items: center; }
    .art { position: relative; width: clamp(80px, 26cqi, 132px); aspect-ratio: 1; border-radius: 26px; overflow: hidden; background: var(--soft); } .art img { position: absolute; inset: 6%; width: 88%; height: 88%; object-fit: contain; } .art .dim { filter: grayscale(1); opacity: 0.3; } .art img + img { clip-path: inset(calc(100% - var(--p)) 0 0 0); }
    .tag { display: inline-flex; align-items: center; gap: 6px; min-height: 30px; padding: 3px 12px 3px 9px; border-radius: 15px; background: var(--soft); font-size: 13px; font-weight: 500; --mdc-icon-size: 17px; }
    .job { margin-top: 8px; font-size: clamp(20px, 6cqi, 28px); font-weight: 500; line-height: 1.2; letter-spacing: -0.015em; overflow-wrap: anywhere; text-wrap: balance; }
    .hd > .tx:only-child { grid-column: 1 / -1; }
    .vals { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 0 16px; margin-top: 14px; font-variant-numeric: tabular-nums; }
    .pct { font-size: clamp(40px, 14cqi, 60px); font-weight: 500; line-height: 0.98; letter-spacing: -0.045em; } .left { font-size: 18px; font-weight: 500; }
    .minor { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 16px; margin-top: 10px; color: var(--fg2); font-size: 14px; font-variant-numeric: tabular-nums; }
    .big .ctl { margin-top: 16px; } .big .btn { height: 52px; border-radius: 26px; font-size: 15px; font-weight: 500; background: var(--soft); } .big .btn.main { flex-grow: 1.6; background: var(--ink-on); color: var(--accent); }
    .big .btn:not(:disabled):active { border-radius: 16px; }
    dialog { width: min(400px, calc(100vw - 32px)); padding: 24px; border: 0; border-radius: 32px; background: var(--_card); color: var(--_ink); font: 400 16px/1.5 var(--_font); overscroll-behavior: contain; } dialog::backdrop { background: rgb(0 0 0 / 0.5); }
    dialog h2 { margin: 0; font-size: 22px; font-weight: 500; line-height: 1.25; } dialog p { margin: 8px 0 24px; color: var(--_sub); } dialog div { display: flex; flex-wrap: wrap; gap: 8px; } dialog .btn { flex: 1 1 140px; height: 52px; border-radius: 26px; background: var(--_well); color: var(--_ink); font-size: 15px; font-weight: 500; } dialog .btn.stop { background: var(--accent); color: var(--_on-accent); }
    @media (prefers-reduced-motion: no-preference) { .prog .a { transition: width 800ms cubic-bezier(0.2, 0, 0, 1); } }
    @media (forced-colors: active) { .prog .a { background: Highlight; forced-color-adjust: none; } .prog .b { border: 1px solid CanvasText; } }
  `];
  static getConfigForm() {
    const e = (name, domain) => ({ name, selector: { entity: domain ? { domain } : {} } });
    return { schema: [{ name: "entity", required: true, selector: { entity: {} } }, grid(e("progress"), e("remaining"), e("job"), e("image", ["image", "camera"]), e("layer"), e("layers")), grid(e("pause", "button"), e("resume", "button"), e("stop", "button")), grid({ name: "name", selector: { text: {} } }, { name: "icon", selector: { icon: {} } }, ACCENT)] };
  }
  static getStubConfig() { return { entity: "sun.sun" }; }
  check(c) { if (!c.entity) throw new Error("Pick the status entity"); }
  watch() { const c = this._config; return [c.entity, c.progress, c.remaining, c.job, c.image, c.layer, c.layers, c.pause, c.resume, c.stop]; }
  getCardSize() { return 4; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }
  #press(id) { return this.call(id, "press"); }
  render() {
    const c = this._config, s = this.st();
    if (!s) return this.missing();
    const [word, tone] = RUN[s.state] ?? [], name = this.name(s), val = (id) => { const x = id && this.st(id); return x && !NA.has(x.state) && x.state !== "none" ? x : undefined; };
    if (!word) return this.row({ icon: c.icon ?? "mdi:progress-clock", title: name, sub: NA.has(s.state) ? "Offline" : cap(s.state), cls: NA.has(s.state) ? "off-line" : "", tap: () => this.details() });
    const done = word === "Finished", paused = word === "Paused", active = !done && word !== "Failed", pct = num(val(c.progress)?.state), r = val(c.remaining), left = active ? num(r?.state) : null, u = r?.attributes.unit_of_measurement;
    const m = left > 0 ? Math.ceil(u === "s" ? left / 60 : u === "h" ? left * 60 : left) : null, end = m === null ? null : new Date(Date.now() + m * 60000), lang = this.hass.language === "en" ? "en-GB" : this.hass.language;
    const time = m === null ? "" : m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min` : `${m} min`, ends = !end ? "" : `Finishes ${end.toDateString() === new Date().toDateString() ? "" : end.toLocaleDateString(lang, { weekday: "long" }) + " "}at ${end.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" })}`;
    const job = val(c.job)?.state ?? name, layer = active && val(c.layer) && val(c.layers) ? `Layer ${val(c.layer).state} of ${val(c.layers).state}` : "", img = val(c.image)?.attributes.entity_picture, p = Math.round(pct ?? 0), next = paused ? c.resume : c.pause;
    return html`<ha-card class="big ${c.accent ?? tone}">
      ${this.hit(`${name}, ${word}, ${job}${pct === null ? "" : `, ${p}%`}${time ? `, ${time} left` : ""}`, { tap: () => this.details() })}
      <div class="hd">${img ? html`<div class="art" style="--p:${pct === null ? 100 : p}%"><img class="dim" src=${img} alt=""><img src=${img} alt=""></div>` : nothing}<div class="tx"><span class="tag"><ha-icon .icon=${c.icon ?? "mdi:progress-clock"} aria-hidden="true"></ha-icon>${word}</span><div class="job">${job}</div></div></div>
      ${pct === null && !time ? nothing : html`<div class="vals"><span class="pct">${pct === null ? time : p + "%"}</span>${pct !== null && time ? html`<span class="left">${time} left</span>` : nothing}</div>`}
      ${pct === null ? nothing : html`<div class="prog ${p >= 100 ? "full" : ""}" style="--v:${p / 100}" aria-hidden="true"><i class="a"></i><i class="b"></i></div>`}
      ${layer || ends ? html`<div class="minor"><span>${layer}</span><span>${ends}</span></div>` : nothing}
      ${active && (next || c.stop) ? html`<div class="ctl">${next ? html`<button class="btn main" @click=${() => this.#press(next)}><ha-icon icon=${paused ? "mdi:play" : "mdi:pause"} aria-hidden="true"></ha-icon>${paused ? "Resume" : "Pause"}</button>` : nothing}${c.stop ? html`<button class="btn" @click=${() => this.renderRoot.querySelector("dialog").showModal()}><ha-icon icon="mdi:stop" aria-hidden="true"></ha-icon>Stop</button>` : nothing}</div>` : nothing}</ha-card>
      ${c.stop ? html`<dialog aria-labelledby="q" @click=${(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}><form method="dialog"><h2 id="q">Stop “${job}”?</h2><p>You cannot resume it afterwards.</p><div><button class="btn" autofocus>Keep running</button><button class="btn stop red" @click=${() => this.#press(c.stop)}>Stop job</button></div></form></dialog>` : nothing}`;
  }
}
register("mds-progress-card", MdsProgressCard, "My Dashboard: Progress", "Printer, dryer or any job with an end");
