import { LitElement, html, css } from "lit";

/**
 * <mds-wheel>: hue around, saturation outwards. Two hidden native ranges carry keyboard and screen reader support.
 * `value` is [hue 0-360, saturation 0-100]. Events: "slide" while dragging, "set" once at the end.
 */
export class MdsWheel extends LitElement {
  static properties = { value: { attribute: false }, label: {}, _drag: { state: true }, _sent: { state: true } };
  static styles = css`
    * { box-sizing: border-box; }
    :host { display: block; position: relative; width: 100%; aspect-ratio: 1; touch-action: none; cursor: pointer; }
    input { position: absolute; opacity: 0; pointer-events: none; }
    .w { position: absolute; inset: 0; border-radius: 50%; background: radial-gradient(closest-side, #fff, rgb(255 255 255 / 0)), conic-gradient(from 90deg, #f00, #f0f, #00f, #0ff, #0f0, #ff0, #f00); forced-color-adjust: none; }
    input:focus-visible ~ .w { outline: 2px solid var(--_ink); outline-offset: 3px; }
    .h { position: absolute; width: 36px; height: 36px; margin: -18px; border-radius: 50%; border: 4px solid #fff; box-shadow: 0 1px 4px rgb(0 0 0 / 0.4); pointer-events: none; }
    @media (prefers-reduced-motion: no-preference) { .h { transition: scale 200ms cubic-bezier(0.34, 1.4, 0.64, 1); } .live { scale: 1.2; } }
  `;
  connectedCallback() { super.connectedCallback(); this.addEventListener("pointerdown", this.#down); }
  disconnectedCallback() { super.disconnectedCallback(); this.#stop?.(); clearTimeout(this._t); }
  /** Stays where you let go until the lamp answers, or 4 s. */
  #set(v) { this._sent = v; clearTimeout(this._t); this._t = setTimeout(() => { this._sent = undefined; }, 4000); this.#emit("set", v); }
  release() { this._sent = undefined; }
  #emit(type, value) { this.dispatchEvent(new CustomEvent(type, { detail: { value } })); }
  #stop;
  #down = (e) => {
    if (e.button > 0 || this.#stop) return;
    const b = this.getBoundingClientRect(), r = b.width / 2;
    const at = (ev) => { const x = ev.clientX - b.left - r, y = b.top + r - ev.clientY; return [Math.round((Math.atan2(y, x) * 180) / Math.PI + 360) % 360, Math.min(100, Math.round((Math.hypot(x, y) / r) * 100))]; };
    const move = (ev) => { if (ev.pointerId === e.pointerId) { this._drag = at(ev); this.#emit("slide", this._drag); } };
    const end = (ev) => { if (ev.pointerId !== e.pointerId) return; this.#stop(); this._drag = undefined; this.#set(ev.type === "pointercancel" ? this.value : at(ev)); };
    this.#stop = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end); this.#stop = undefined; };
    addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
    move(e);
  };
  render() {
    const [h, s] = this._drag ?? this._sent ?? this.value ?? [0, 0], a = (h * Math.PI) / 180;
    const range = (name, max, v, set) => html`<input type="range" aria-label="${name} of ${this.label}" min="0" max=${max} step="5" .value=${String(Math.round(v))} @change=${(e) => { e.stopPropagation(); this.#set(set(+e.target.value)); }}>`;
    return html`${range("Hue", 360, h, (v) => [v % 360, s])}${range("Saturation", 100, s, (v) => [h, v])}<div class="w"></div>
      <span class="h ${this._drag ? "live" : ""}" style="left:${50 + Math.cos(a) * s / 2}%;top:${50 - Math.sin(a) * s / 2}%;background:hsl(${h} 100% ${100 - s / 2}%)"></span>`;
  }
}
if (!customElements.get("mds-wheel")) customElements.define("mds-wheel", MdsWheel);
