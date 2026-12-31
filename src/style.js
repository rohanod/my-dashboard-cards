import { css } from "lit";

/**
 * Tokens. The public ones are --mds-*; without them a card takes its colours from the active Home Assistant theme.
 * State classes on the card set --fg, --fg2, --chip, --track and --fill once, so parts never choose a colour themselves:
 *   on    you switched it on: the whole card takes the pastel
 *   live  it reports or runs: only the icon chip takes the pastel
 */
export const tokens = css`
  :host {
    --_card: var(--mds-card, var(--contrast2, var(--ha-card-background, var(--card-background-color, #f5f5f5))));
    --_ink: var(--mds-ink, var(--contrast20, var(--primary-text-color, #0a0a0a)));
    --_sub: var(--mds-sub, color-mix(in srgb, var(--_ink) 64%, var(--_card)));
    --_well: var(--mds-well, color-mix(in srgb, var(--_ink) 9%, var(--_card)));
    --_on-accent: #0a0a0a;
    --_heat: #b02828;
    --_temp: var(--mds-temp, #f09a4a);
    --_line: var(--mds-line, #5b9fd0);
    --_radius: var(--mds-radius, 32px);
    --_font: var(--mds-font, var(--primary-font-family, var(--ha-font-family-body, inherit)));
    --_spring: cubic-bezier(0.34, 1.4, 0.64, 1);
    display: block;
    container-type: inline-size;
    min-width: 0;
    height: 100%;
    -webkit-tap-highlight-color: transparent;
  }
  :host([dark]) { --_heat: #f28b82; }
  @supports (transition-timing-function: linear(0, 1)) {
    :host { --_spring: linear(0, 0.35 12%, 0.82 26%, 1.05 38%, 1.09 46%, 1.04 60%, 0.99 78%, 1); }
  }
  .yellow { --hue: var(--mds-yellow, var(--yellow, rgb(252 228 128))); }
  .orange { --hue: var(--mds-orange, var(--orange, rgb(253 210 170))); }
  .red { --hue: var(--mds-red, var(--red, rgb(248 180 180))); }
  .green { --hue: var(--mds-green, var(--green, rgb(191 240 220))); }
  .blue { --hue: var(--mds-blue, var(--blue, rgb(207 220 236))); }
  .teal { --hue: var(--mds-teal, var(--teal, rgb(180 228 228))); }
  .pink { --hue: var(--mds-pink, var(--pink, rgb(244 190 206))); }
  .purple { --hue: var(--mds-purple, var(--purple, rgb(205 196 236))); }
  /* --accent is the pastel, --tone its dark partner (icons, main button), --ink-on its text, --deep its progress fill */
  :is(.yellow, .orange, .red, .green, .blue, .teal, .pink, .purple) { --accent: var(--hue); --tone: var(--_on-accent); --ink-on: var(--_on-accent); --deep: color-mix(in srgb, var(--accent) 84%, #000); }
  @supports (color: oklch(from red l c h)) {
    :is(.yellow, .orange, .red, .green, .blue, .teal, .pink, .purple) { --tone: oklch(from var(--hue) 0.36 calc(c * 1.15) h); --ink-on: oklch(from var(--hue) 0.24 calc(c * 0.9) h); --deep: oklch(from var(--accent) calc(l - 0.09) calc(c * 1.35) h); }
    /* A full pastel glares on black, so dark themes get a softer one. */
    :host([dark]) :is(.yellow, .orange, .red, .green, .blue, .teal, .pink, .purple) { --accent: oklch(from var(--hue) calc(l - 0.1) calc(c * 0.92) h); }
  }
`;

export const card = css`
  * { box-sizing: border-box; min-width: 0; }
  ha-card, .sheet {
    --fg: var(--_ink); --fg2: var(--_sub); --chip: var(--_well); --chip-ink: var(--_ink); --track: var(--_well); --fill: var(--_ink); --on-fill: var(--_card); --slide-on: #fff;
  }
  ha-card {
    position: relative; display: flex; flex-direction: column; height: 100%; overflow: hidden; padding: 14px 16px;
    border: 1px solid transparent; border-radius: var(--_radius); background: var(--_card); color: var(--fg);
    box-shadow: none; font: 400 13px/1.3 var(--_font); text-align: start; transition: background-color 320ms ease-out;
  }
  .on { --fg: var(--ink-on); --fg2: color-mix(in srgb, var(--ink-on) 80%, var(--accent)); --chip: var(--tone); --chip-ink: var(--accent); --track: color-mix(in srgb, var(--tone) 18%, var(--accent)); --fill: var(--tone); --on-fill: var(--accent); --slide: var(--slide-on); background: var(--accent); }
  :host([dark]) :is(ha-card, .sheet) { --slide-on: color-mix(in srgb, #fff 84%, var(--accent)); }
  .live { --chip: var(--accent); --chip-ink: var(--_on-accent); }
  .off-line { --fg: var(--_sub); --chip-ink: var(--_sub); }

  /* The whole card is one real button under the content. Controls sit above it, so nothing nests. */
  /* Children of ha-card sit in its slot, so border-radius: inherit gives them 0. Use the variable. */
  .hit { position: absolute; inset: 0; border-radius: var(--_radius); }
  .hit ~ * { pointer-events: none; }
  .hit ~ .top .info, .hit ~ .top .chipbtn, .hit ~ .ctl, .ctl * { pointer-events: auto; }
  ha-card:has(> .hit:active) { border-radius: 20px; }
  button { appearance: none; border: 0; margin: 0; padding: 0; background: none; color: inherit; font: inherit; cursor: pointer; touch-action: manipulation; }
  button:disabled { cursor: default; opacity: 0.4; }
  :focus-visible { outline: 2px solid var(--fg, var(--_ink)); outline-offset: 2px; }
  .hit:focus-visible { outline-offset: -4px; }

  .top { position: relative; display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
  .chip { flex: none; display: grid; place-items: center; width: 48px; height: 48px; border-radius: 24px; background: var(--chip); color: var(--chip-ink); --mdc-icon-size: 22px; transition: background-color 200ms ease-out; }
  .chip.s { width: 40px; height: 40px; border-radius: 20px; --mdc-icon-size: 20px; }
  ha-card.m { padding-bottom: 10px; } /* a two-row tile is 120px: room between icon and name, with the icon as big as everywhere */
  /* The glyph, not its 44px target, lines up with the padding. */
  .info { flex: none; display: grid; place-items: center; width: 44px; height: 44px; margin: 2px 0 0; margin-inline-end: -13px; border-radius: 22px; color: var(--fg2); --mdc-icon-size: 18px; }
  .sp { flex: 1 1 10px; } .sp ~ :is(.t, .s1, .num) { flex: none; } /* a two-row tile is 120px: the gap gives way, never the text */
  .t { font-size: 17px; font-weight: 500; letter-spacing: -0.02em; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .t.s { font-size: 15px; }
  .s1 { margin-top: 2px; font-size: 13px; color: var(--fg2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .num { font-size: 34px; letter-spacing: -0.04em; line-height: 1.08; font-variant-numeric: tabular-nums; }
  .num small { font-size: 13px; letter-spacing: 0; color: var(--fg2); margin-inline-start: 3px; }

  .row { flex-direction: row; align-items: center; gap: 10px; padding: 12px; min-height: 72px; }
  .row .tx { flex: 1; }
  .row :is(.t, .s1) { white-space: normal; overflow-wrap: anywhere; } /* a row has no details to fall back on, so it wraps */
  .ctl { position: relative; display: flex; gap: 8px; margin-top: 12px; }
  .btn { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 40px; border-radius: 20px; background: var(--track); color: var(--fg); font-weight: 500; --mdc-icon-size: 20px; transition: background-color 150ms ease-out; position: relative; overflow: hidden; }
  .btn.round { flex: none; width: 40px; }
  .btn.is { background: var(--accent); color: var(--_on-accent); }
  .on .btn.is { background: var(--fill); color: var(--on-fill); }
  .btn:not(:disabled):active { border-radius: 14px; }
  @media (hover: hover) { .btn:not(:disabled):hover, .info:hover, .chipbtn:hover { box-shadow: inset 0 0 0 40px color-mix(in srgb, currentColor 8%, transparent); } }
  /* Colours always fade. Anything that moves or changes shape does so only without the reduced-motion preference. */
  @media (prefers-reduced-motion: no-preference) {
    ha-card { transition: border-radius 350ms var(--_spring), background-color 320ms ease-out; }
    .chip, .btn, .info { transition: border-radius 350ms var(--_spring), flex-grow 350ms var(--_spring), background-color 200ms ease-out, scale 150ms ease-out; }
    .btn:not(:disabled):active, .chipbtn:active, .info:active { scale: 0.96; }
    .btn:not(.round):not(:disabled):active { flex-grow: 1.15; }
  }

  /* Row corners share a centre with the card's: 32px radius minus 14px padding. */
  .li { position: relative; display: flex; align-items: center; gap: 10px; width: 100%; min-height: 52px; padding: 6px 16px; border-radius: max(8px, calc(var(--_radius) - 14px)); background: var(--_well); overflow: hidden; font-size: 14px; }
  :is(.li + .li, li + li) { margin-top: 4px; }
  .li > * { position: relative; }
  .li .n { flex: 1; text-align: start; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .li .v { flex: none; color: var(--_sub); font-variant-numeric: tabular-nums; } .li:is(.red, .orange) .v { color: var(--_ink); font-weight: 500; } /* only what needs you is loud */
  /* The level has its own track beside the name, so a low one never runs under the icon or text. */
  .li > .bar { flex: none; width: 56px; height: 8px; border-radius: 4px; background: color-mix(in srgb, var(--_ink) 12%, transparent); }
  .li > .bar i { display: block; width: var(--p); min-width: 8px; height: 100%; border-radius: 4px; background: var(--level); }
  .li:has(> .bar) .v { min-width: 38px; text-align: end; }
  .li { --level: var(--tone); }
  @supports (color: oklch(from red l c h)) { .li { --level: oklch(from var(--hue) 0.55 calc(c * 2) h); } }
  :host([dark]) .li { --level: var(--accent); }
  @container (max-width: 360px) { .li > .bar { width: 40px; } }
  @container (max-width: 320px) { .li > .bar { display: none; } } /* the name needs the room, and the number says the same */
  .li .ic { flex: none; display: grid; place-items: center; width: 20px; height: 20px; --mdc-icon-size: 20px; }
  button.li:focus-visible { outline-offset: -3px; }
  .more { align-self: stretch; margin-top: 8px; }
  /* Half a small phone: smaller text and padding instead of cut names. */
  @container (max-width: 156px) {
    ha-card { padding: 12px; }
    .t { font-size: 15px; letter-spacing: -0.03em; } .t.s { font-size: 14px; } .s1 { font-size: 12px; letter-spacing: -0.02em; }
  }
  @media (forced-colors: active) { ha-card, .btn, .chip, .li { border: 1px solid; } }
`;
