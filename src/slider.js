import { LitElement, html, css } from "lit";

// Registered as a number, so the browser can animate it. The fill and dot trail the finger a little.
try { CSS.registerProperty({ name: "--mds-p", syntax: "<number>", inherits: true, initialValue: "0" }); } catch {} // already registered, or not supported: it jumps instead

/**
 * Is a drag still on? Along its own axis it may go anywhere. Leaving `box` across it cancels: up or down for a sideways
 * drag, left or right for an upright one. A finger gets some slack, but on an upright drag the very edge of the screen
 * always cancels, because a full-width card has no outside.
 */
export function onTrack(axis, box, start, ev) {
  const touch = start.pointerType === "touch";
  if (axis === "x") { const slack = touch ? 56 : 8; return ev.clientY >= box.top - slack && ev.clientY <= box.bottom + slack; }
  const slack = touch ? 40 : 8, left = touch ? Math.min(20, start.clientX - 12) : -Infinity, right = touch ? Math.max(innerWidth - 20, start.clientX + 12) : Infinity;
  return ev.clientX >= Math.max(box.left - slack, left) && ev.clientX <= Math.min(box.right + slack, right);
}

/**
 * <mds-slider>: 40 px track. The native range input carries keyboard and screen reader support;
 * the pointer is handled here, because iOS only lets you drag the thumb of a native range.
 * Vertical movement scrolls the page. With `vertical` it stands up and has a bar for a handle. Events: "slide" while dragging, then "set"
 * once, or "cancel" with the value from before.
 */
export class MdsSlider extends LitElement {
  static properties = { value: { type: Number }, min: { type: Number }, max: { type: Number }, step: { type: Number }, label: {}, unit: {}, off: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true }, vertical: { type: Boolean, reflect: true }, _drag: { state: true }, _sent: { state: true }, _out: { state: true } };
  static styles = css`
    * { box-sizing: border-box; }
    :host { flex: 1; min-width: 0; display: block; height: 40px; position: relative; touch-action: pan-y; cursor: pointer; }
    :host([disabled]) { opacity: 0.4; pointer-events: none; }
    input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; pointer-events: none; }
    .box { --x: calc((100% - 34px) * var(--mds-p)); position: absolute; inset: 0; border-radius: 20px; background: var(--track); }
    input:focus-visible + .box { outline: 2px solid var(--fg); outline-offset: 2px; }
    .in, .h, .n { position: absolute; pointer-events: none; }
    .in { inset-block: 0; inset-inline-start: 0; width: calc(34px + var(--x)); border-radius: 20px; background: var(--slide, var(--fill)); }
    .h { top: 14px; inset-inline-start: calc(11px + var(--x)); width: 12px; height: 12px; border-radius: 6px; background: var(--dot, var(--fg)); }
    :host([off]) .box:not(.drag) .in { opacity: 0; background: var(--slide-on, #fff); } :host([off]) .box:not(.drag) .h { background: var(--fg2); }
    /* Adjusting something that is off: the slider already looks on, the card waits for the device. */
    :host([off]) .box.drag { --track: color-mix(in srgb, var(--tone) 18%, var(--accent)); --slide: var(--slide-on, #fff); --dot: var(--ink-on); }
    .n { bottom: calc(100% + 8px); left: clamp(26px, var(--x) + 17px, 100% - 26px); translate: -50% 0; padding: 4px 10px; border-radius: 13px; background: var(--_ink); color: var(--_card); font-size: 13px; font-weight: 500; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .box:dir(rtl) .n { left: auto; right: clamp(26px, var(--x) + 17px, 100% - 26px); translate: 50% 0; }
    :host([vertical]) { height: 100%; touch-action: none; } :host([vertical]) .box { border-radius: 36px; overflow: hidden; --x: calc((100% - 28px) * var(--mds-p)); }
    :host([vertical]) .in { inset: auto 0 0; width: auto; height: calc(28px + var(--x)); border-radius: 0; } :host([vertical]) .n { display: none; }
    :host([vertical]) .h { top: auto; inset-inline-start: calc(50% - 28px); bottom: calc(12px + var(--x)); width: 56px; height: 4px; border-radius: 2px; }
    @media (prefers-reduced-motion: no-preference) {
      .box { transition: --mds-p 450ms cubic-bezier(0.2, 0, 0, 1), background-color 200ms ease-out; } .box.drag { transition: --mds-p 130ms ease-out, background-color 200ms ease-out; }
      /* Off: fill and dot go back together, and the fill is gone before it arrives. On: both run up from zero. */
      :host([off]) .box:not(.drag) { transition: --mds-p 420ms cubic-bezier(0.4, 0, 0.2, 1), background-color 320ms ease-out; }
      .in { transition: opacity 100ms ease-out; } :host([off]) .box:not(.drag) .in { transition: opacity 320ms ease-out; }
      .h { transition: scale 250ms cubic-bezier(0.34, 1.4, 0.64, 1), background-color 200ms ease-out; } .live .h { scale: 1.35; }
      .n { transition: opacity 120ms ease-out, scale 200ms cubic-bezier(0.05, 0.7, 0.1, 1); transform-origin: 50% 100%; } @starting-style { .n { opacity: 0; scale: 0.8; } }
    }
    @media (forced-colors: active) { .in { background: Highlight; forced-color-adjust: none; } .h { background: CanvasText; } .box { border: 1px solid CanvasText; } }
  `;
  constructor() { super(); this.min = 0; this.max = 100; this.step = 1; this.unit = "%"; }

  connectedCallback() { super.connectedCallback(); this.addEventListener("pointerdown", this.#down); }
  disconnectedCallback() { super.disconnectedCallback(); this.removeEventListener("pointerdown", this.#down); this.#stop?.(); clearTimeout(this._t); }
  willUpdate(ch) { if (ch.has("value") && this.value === this._sent) this._sent = undefined; }
  /** Stays where you let go until the device answers, or 4 s. Otherwise it would swing back and forth. */
  #set(v) { this._sent = v; clearTimeout(this._t); this._t = setTimeout(() => { this._sent = undefined; }, 4000); this.#emit("set", v); }
  /** The command failed: back to the real value. */
  release() { this._sent = undefined; }

  snap(v) { return Math.min(this.max, Math.max(this.min, +(this.min + Math.round((v - this.min) / this.step) * this.step).toFixed(4))); }
  #emit(type, value) { this.dispatchEvent(new CustomEvent(type, { detail: { value } })); }
  #stop;
  #down = (e) => { if (e.button > 0) return; e.stopPropagation(); this.follow(e); };
  /**
   * Follows the pointer. On the slider itself the fill goes to the finger. With `begin`, the drag started elsewhere on the
   * card: the value moves by the distance, after 10 px sideways, and only if begin() agrees.
   */
  follow(e, begin) {
    if (e.button > 0 || this.disabled || this.#stop) return;
    const box = this.getBoundingClientRect(), id = e.pointerId, touch = e.pointerType === "touch", rtl = getComputedStyle(this).direction === "rtl";
    const v0 = this._sent ?? (this.off ? this.min : this.value ?? this.min);
    let moving = this.vertical || (!touch && !begin);
    const at = (ev) => this.vertical ? this.snap(this.min + ((box.bottom - ev.clientY - 14) / (box.height - 28)) * (this.max - this.min)) : this.snap(begin ? v0 + (((rtl ? -1 : 1) * (ev.clientX - e.clientX)) / (box.width - 34)) * (this.max - this.min) : this.min + (((rtl ? box.right - ev.clientX : ev.clientX - box.left) - 17) / (box.width - 34)) * (this.max - this.min));
    // A sideways slider belongs to its card. In a popup, and for an upright one, there is nothing to leave.
    const card = this.vertical ? null : this.getRootNode().host?.getBoundingClientRect(), on = (ev) => !card?.height || onTrack("x", card, e, ev);
    let slid = false;
    const slide = (ev) => { this._out = !on(ev); if (this._out) { this._drag = v0; return; } const v = at(ev); slid = true; if (v !== this._drag) { this._drag = v; this.#emit("slide", v); } };
    const move = (ev) => { if (ev.pointerId !== id) return; 
      if (!moving) {
        const dx = Math.abs(ev.clientX - e.clientX), dy = Math.abs(ev.clientY - e.clientY);
        if (begin ? Math.max(dx, dy) < 10 : dx < 6) return;
        if (begin && (dy >= dx || !begin())) return this.#stop();
        moving = true;
      }
      slide(ev);
    };
    const end = (ev) => {
      if (ev.pointerId !== id) return;
      this.#stop();
      if (begin && !moving) return; // a tap: the card handles it
      this._out = false;
      if (ev.type === "pointercancel" || !on(ev)) { this._drag = undefined; if (slid) this.#emit("cancel", v0); return; }
      const v = at(ev);
      this._drag = undefined;
      this.#set(v);
    };
    this.#stop = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end); this.#stop = undefined; };
    addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
    if (moving) slide(e);
  }
  render() {
    const held = this._drag ?? this._sent, v = held ?? (this.off ? this.min : this.value ?? this.min), p = (v - this.min) / (this.max - this.min || 1);
    return html`<input type="range" aria-label=${this.label} aria-orientation=${this.vertical ? "vertical" : "horizontal"} aria-valuetext=${this.off ? "Off" : v + this.unit} min=${this.min} max=${this.max} step=${this.step} .value=${String(v)} ?disabled=${this.disabled} @change=${(e) => { e.stopPropagation(); this.#set(+e.target.value); }}>
      <div class="box ${held === undefined ? "" : "drag"} ${this._drag === undefined ? "" : "live"}" style="--mds-p:${Math.min(1, Math.max(0, p))}"><span class="in"></span><span class="h"></span>${this._drag === undefined ? "" : html`<span class="n" aria-hidden="true">${this._out ? "Cancel" : v + this.unit}</span>`}</div>`;
  }
}
if (!customElements.get("mds-slider")) customElements.define("mds-slider", MdsSlider);
