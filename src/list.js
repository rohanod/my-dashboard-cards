import { html, css, nothing } from "lit";
import { MdsCard, NA, num, cap, register, grid } from "./base.js";

const ALERT = new Set(["smoke", "gas", "carbon_monoxide", "moisture", "tamper", "safety", "problem"]);
const KINDS = {
  batteries: { title: "Batteries", icon: "mdi:battery", empty: ["No batteries", "Nothing reports a battery level"] },
  updates: { title: "Updates", icon: "mdi:update", empty: ["Everything up to date", "No updates waiting"] },
  alerts: { title: "Alerts", icon: "mdi:alert-circle-outline", empty: ["All good", "Nothing needs attention"] },
  offline: { title: "Offline", icon: "mdi:lan-disconnect", empty: ["All online", "Every device is reachable"] },
  todo: { title: "To do", icon: "mdi:bell-outline", empty: ["All done", "Nothing to do"] },
};

/** One list card for batteries, updates, alerts, offline devices and to-do lists. With nothing to show it becomes one quiet row. */
export class MdsListCard extends MdsCard {
  static properties = { ...MdsCard.properties, _all: { state: true }, _todo: { state: true } };
  static styles = [...MdsCard.styles, css`.hd { position: relative; display: flex; align-items: center; gap: 12px; margin-bottom: 12px; } .hd .tx { flex: 1; } ul { list-style: none; margin: 0; padding: 0; } li + li { margin-top: 6px; } .late { font-weight: 500; }`];
  static getConfigForm() {
    return { schema: [
      { name: "kind", required: true, selector: { select: { mode: "dropdown", options: Object.entries(KINDS).map(([value, k]) => ({ value, label: k.title })) } } },
      { name: "entity", selector: { entity: { domain: "todo" } } },
      grid({ name: "title", selector: { text: {} } }, { name: "max", default: 5, selector: { number: { min: 1, max: 30, mode: "box" } } }, { name: "low", default: 20, selector: { number: { min: 1, max: 100, mode: "box" } } }),
      { name: "rules", selector: { object: {} } },
      { name: "label", selector: { label: {} } }, { name: "exclude", selector: { entity: { multiple: true } } },
    ] };
  }
  static getStubConfig() { return { kind: "batteries" }; }
  check(c) { if (!KINDS[c.kind]) throw new Error(`kind must be one of: ${Object.keys(KINDS).join(", ")}`); if (c.kind === "todo" && !c.entity) throw new Error("Pick a to-do list"); }
  watch() { return this._config.kind === "todo" ? [this._config.entity] : true; }
  getCardSize() { return 4; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }

  /** Re-reads every state only when something changed that this list could show. */
  shouldUpdate(changed) {
    if (!super.shouldUpdate(changed)) return false;
    if (this._config.kind === "todo") return true;
    const items = this.#find(), sig = items.map((i) => i.id + i.value + i.pct).join();
    const same = sig === this._sig && changed.size === 1 && changed.has("hass");
    this._items = items; this._sig = sig;
    return !same;
  }
  willUpdate() {
    if (this._config.kind !== "todo") return;
    const s = this.st();
    if (s && s !== this._seen) { this._seen = s; this.hass.callWS({ type: "todo/item/list", entity_id: s.entity_id }).then((r) => { this._todo = r.items; }).catch(() => { this._todo = []; }); }
    this._items = (this._todo ?? []).filter((t) => t.status === "needs_action").map((t) => ({ id: t.uid, name: t.summary, icon: "mdi:circle-outline", ...this.#due(t.due) })).sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity));
  }
  #due(due) {
    if (!due) return { value: "" };
    const at = new Date(due.length === 10 ? due + "T23:59" : due), days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000), late = at < Date.now();
    const lang = this.hass.language === "en" ? "en-GB" : this.hass.language;
    return { at: +at, late, icon: late ? "mdi:clock-alert-outline" : "mdi:circle-outline", value: late && days < 0 ? `${-days} ${days === -1 ? "day" : "days"} late` : late ? "Late" : days === 0 ? "Today" : days === 1 ? "Tomorrow" : days < 7 ? at.toLocaleDateString(lang, { weekday: "long" }) : at.toLocaleDateString(lang, { day: "numeric", month: "short", ...(at.getFullYear() !== new Date().getFullYear() && { year: "numeric" }) }) };
  }
  /** rules: [{entity, state | above | below, text, icon, accent}]. "{state}" in text is replaced. */
  #rules(rules) {
    return rules.flatMap((r) => {
      const s = this.st(r.entity);
      if (!s || NA.has(s.state)) return [];
      const n = num(s.state), hit = r.above != null ? n !== null && n > r.above : r.below != null ? n !== null && n < r.below : s.state === String(r.state ?? "on");
      return hit ? [{ id: r.entity, name: (r.text ?? this.name(s)).replace("{state}", s.state), icon: r.icon ?? s.attributes.icon, value: "", bad: !r.accent || r.accent === "red", accent: r.accent }] : [];
    });
  }
  #find() {
    if (this._config.rules) return this.#rules(this._config.rules);
    const { kind, label, exclude = [], low = 20 } = this._config, skip = exclude.map((e) => new RegExp("^" + e.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replaceAll("*", ".*") + "$")), out = [];
    for (const id in this.hass.states) {
      const s = this.hass.states[id], a = s.attributes, reg = this.hass.entities?.[id];
      if (reg?.hidden || skip.some((r) => r.test(id)) || (label && !reg?.labels?.includes(label))) continue;
      const name = (a.friendly_name ?? id).replace(kind === "batteries" ? / battery( level)?$/i : kind === "updates" ? /( update| firmware)$/i : /$^/, "");
      if (kind === "batteries") { if (id.startsWith("sensor.") && a.device_class === "battery" && num(s.state) !== null) out.push({ id, name, pct: +s.state, bad: +s.state <= low, value: Math.round(s.state) + "%", icon: +s.state <= low ? "mdi:battery-alert-variant-outline" : "mdi:battery" }); }
      else if (kind === "updates") { if (id.startsWith("update.") && s.state === "on") out.push({ id, name, value: a.in_progress ? (a.update_percentage != null ? a.update_percentage + "%" : "Installing") : a.latest_version ?? "", pct: a.in_progress ? a.update_percentage : undefined, icon: "mdi:package-up" }); }
      else if (kind === "alerts") { if ((id.startsWith("binary_sensor.") && s.state === "on" && ALERT.has(a.device_class)) || (id.startsWith("lock.") && s.state === "jammed")) out.push({ id, name, bad: true, value: this.text(s) }); }
      else if (NA.has(s.state) && label) out.push({ id, name, value: "Offline" });
    }
    return kind === "batteries" ? out.sort((x, y) => x.pct - y.pct) : out.sort((x, y) => x.name.localeCompare(y.name));
  }
  render() {
    const c = this._config, k = KINDS[c.kind], items = this._items ?? [], bad = items.filter((i) => i.bad).length, late = items.filter((i) => i.late).length;
    if (!items.length) return this.row({ icon: c.kind === "updates" || c.kind === "alerts" ? "mdi:check" : k.icon, title: c.empty_title ?? k.empty[0], sub: c.empty_text ?? k.empty[1] });
    const n = items.length, one = (w) => `${n} ${n === 1 ? w : w + "s"}`, max = c.max ?? 5, list = this._all ? items : items.slice(0, max);
    const [title, sub] = { batteries: bad ? [`${bad} low ${bad === 1 ? "battery" : "batteries"}`, `${one("device")}, lowest first`] : ["Batteries", `All above ${c.low ?? 20}%`], updates: [one("update"), "Ready to install"], alerts: [one("alert"), "Needs attention"], offline: [`${n} offline`, "Check power and network"], todo: [one("reminder"), late ? `${late} overdue` : "None overdue"] }[c.kind];
    const cls = bad || c.kind === "offline" ? "live red" : c.kind === "alerts" ? "live orange" : late ? "live orange" : c.kind === "updates" ? "live green" : "green";
    return html`<ha-card class=${cls}><div class="hd"><span class="chip"><ha-icon .icon=${bad && c.kind === "batteries" ? "mdi:battery-alert-variant-outline" : k.icon} aria-hidden="true"></ha-icon></span><div class="tx"><div class="t">${c.title ?? title}</div><div class="s1">${sub}</div></div></div>
      <ul>${list.map((i) => html`<li><button class="li ${i.accent ?? (i.bad ? "red" : i.late ? "orange" : "green")}" @click=${() => c.kind === "todo" ? this.details(c.entity, { items, name: c.title ?? "Reminders", icon: k.icon }) : this.details(i.id)}><span class="ic">${i.icon ? html`<ha-icon .icon=${i.icon} aria-hidden="true"></ha-icon>` : html`<ha-state-icon .hass=${this.hass} .stateObj=${this.st(i.id)} aria-hidden="true"></ha-state-icon>`}</span><span class="n">${i.name}</span>${i.pct != null ? html`<span class="bar" style="--p:${i.pct}%"><i></i></span>` : nothing}<span class="v">${i.value}</span></button></li>`)}</ul>
      ${n > max ? html`<button class="btn more" aria-expanded=${String(!!this._all)} style="flex:none" @click=${() => { this._all = !this._all; }}>${this._all ? "Show less" : `Show ${n - max} more`}</button>` : nothing}</ha-card>`;
  }
}
register("mds-list-card", MdsListCard, "My Dashboard: List", "Batteries, updates, alerts, offline devices or a to-do list");
