import { expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
GlobalRegistrator.register();
const { buckets, path, scale } = await import("../src/data.js");
const { ago } = await import("../src/base.js");
await import("../src/index.js");

const calls = [];
const state = (id, s, attributes = {}) => ({ entity_id: id, state: s, attributes, last_changed: new Date().toISOString() });
const hass = (...list) => ({ language: "en", states: Object.fromEntries(list.map((s) => [s.entity_id, s])), entities: {}, callWS: async () => ({}), callService: async (...a) => { calls.push(a.slice(0, 3)); }, connection: { subscribeMessage: async () => () => {} } });
async function mount(type, config, h) {
  const c = document.createElement(type);
  c.setConfig({ type: "custom:" + type, ...config }); c.hass = h;
  document.body.append(c); await c.updateComplete;
  return c;
}
const text = (c) => c.shadowRoot.textContent.replace(/\s+/g, " ").trim();
const lamp = (s, b) => state("light.a", s, { brightness: b, supported_color_modes: ["brightness"], friendly_name: "Lamp" });

test("history becomes time-weighted means, with gaps for unavailable", () => {
  const pts = [{ t: -50, v: 10 }, { t: 300, v: 20 }, { t: 900, v: NaN }, { t: 1200, v: 30 }];
  expect(buckets(pts, 0, 1800)).toEqual([{ t: 0, v: 15 }, { t: 600, v: 20 }, { t: 1200, v: 30 }]);
  expect(buckets([{ t: 0, v: NaN }], 0, 600)).toEqual([]);
});
test("a flat day draws a flat line in the middle", () => {
  const p = scale([{ t: 0, v: 20 }, { t: 1, v: 20 }], 100, 40);
  expect(p.map((q) => q.y)).toEqual([20, 20]);
  expect(path(p)).not.toContain("NaN");
});
test("ages read naturally", () => { expect(ago(new Date(Date.now() - 7200000), "en")).toContain("2 hr"); });

test("a lamp switches on tap, and off goes out without a transition", async () => {
  calls.length = 0;
  const c = await mount("mds-tile-card", { entity: "light.a" }, hass(lamp("on", 128)));
  expect(text(c)).toContain("Lamp50%");
  await c.toggle();
  expect(calls).toEqual([["light", "turn_off", { entity_id: "light.a" }]]);
});
test("unknown devices never get a command", async () => {
  calls.length = 0;
  const c = await mount("mds-tile-card", { entity: "light.a" }, hass(lamp("unavailable")));
  await c.toggle();
  expect(calls).toEqual([]);
  expect(text(c)).toContain("Unavailable");
});
test("a card redraws only for its own entities", async () => {
  const a = lamp("on", 128), c = await mount("mds-tile-card", { entity: "light.a" }, hass(a, state("sensor.x", "1")));
  let n = 0; const u = c.render.bind(c); c.render = () => { n++; return u(); };
  c.hass = hass(a, state("sensor.x", "2")); await c.updateComplete; expect(n).toBe(0);
  c.hass = hass(lamp("off")); await c.updateComplete; expect(n).toBe(1);
});
test("a missing entity says so instead of breaking", async () => { expect(text(await mount("mds-room-card", { entity: "light.nope" }, hass()))).toContain("Check the entity name"); });
test("a locked door cannot be opened by one tap", async () => {
  calls.length = 0;
  const c = await mount("mds-tile-card", { entity: "lock.a" }, hass(state("lock.a", "locked")));
  c.shadowRoot.querySelector(".lock").dispatchEvent(new MouseEvent("click", { detail: 1 }));
  expect(calls).toEqual([]);
});
test("stop asks first", async () => {
  calls.length = 0;
  const c = await mount("mds-progress-card", { entity: "sensor.p", progress: "sensor.n", remaining: "sensor.r", stop: "button.s" }, hass(state("sensor.p", "printing"), state("sensor.n", "62"), state("sensor.r", "1.2", { unit_of_measurement: "h" }), state("button.s", "unknown")));
  expect(text(c)).toContain("62%"); expect(text(c)).toContain("1 h 12 min left");
  c.shadowRoot.querySelector(".ctl .btn").click();
  expect(calls).toEqual([]); expect(c.shadowRoot.querySelector("dialog").open).toBe(true);
});
test("lists: low batteries first, and rules", async () => {
  const b = (id, v) => state("sensor." + id, v, { device_class: "battery", friendly_name: id + " battery" });
  const c = await mount("mds-list-card", { kind: "batteries" }, hass(b("a", "80"), b("b", "8")));
  expect(text(c)).toMatch(/1 low battery.*b8%.*a80%/);
  const r = await mount("mds-list-card", { kind: "alerts", rules: [{ entity: "sensor.e", above: 0, text: "{state} errors" }] }, hass(state("sensor.e", "2")));
  expect(text(r)).toContain("2 errors");
});
test("bad configs explain themselves", () => {
  expect(() => document.createElement("mds-tile-card").setConfig({})).toThrow("Pick an entity");
  expect(() => document.createElement("mds-list-card").setConfig({ kind: "x" })).toThrow("kind must be one of");
});
test("every card has an editor form with readable labels", () => {
  for (const { type } of window.customCards.filter((c) => c.type.startsWith("mds-"))) {
    const f = customElements.get(type).getConfigForm();
    expect(f.schema.length).toBeGreaterThan(0);
    expect(f.computeLabel({ name: "accent" })).toBe("Colour");
  }
});
test("the stop dialog names the job and both answers", async () => {
  const c = await mount("mds-progress-card", { entity: "sensor.p", job: "sensor.j", stop: "button.s" }, hass(state("sensor.p", "printing"), state("sensor.j", "Cable clip"), state("button.s", "unknown")));
  const d = c.shadowRoot.querySelector("dialog").textContent;
  for (const t of ["Stop “Cable clip”?", "Keep running", "Stop job"]) expect(d).toContain(t);
});
test("details open our popup, which leads to Home Assistant's own dialog", async () => {
  const c = await mount("mds-tile-card", { entity: "sensor.t", secondary_entity: "sensor.h" }, hass(state("sensor.t", "21.8", { device_class: "temperature" }), state("sensor.h", "45", { device_class: "humidity" })));
  let asked; c.addEventListener("hass-more-info", (e) => { asked = e.detail.entityId; });
  c.details();
  const p = document.querySelector("mds-popup"); await p.updateComplete;
  expect(p.renderRoot.querySelectorAll("mds-graph-card").length).toBe(2);
  expect(asked).toBeUndefined();
  [...p.renderRoot.querySelectorAll("button")].at(-1).click();
  expect(asked).toBe("sensor.t");
});
test("a slider keeps the released value until the device answers, or the command fails", async () => {
  const s = document.createElement("mds-slider"); s.value = 0; s.off = true; s.label = "Speed"; document.body.append(s); await s.updateComplete;
  const i = s.renderRoot.querySelector("input"), at = () => s.renderRoot.querySelector(".box").getAttribute("style");
  i.value = "60"; i.dispatchEvent(new Event("change")); await s.updateComplete;
  expect(at()).toContain("0.6");
  s.release(); await s.updateComplete; expect(at()).toContain("--mds-p:0");
});
test("changes lists only real changes, newest first", async () => {
  const { changes } = await import("../src/data.js");
  const l = await changes({ callWS: async () => ({ "lock.a": [{ s: "locked", lu: 1 }, { s: "unlocked", lu: 2 }, { s: "unavailable", lu: 3 }, { s: "locked", lu: 4 }] }) }, "lock.a");
  expect(l).toEqual([{ t: 4, s: "locked" }, { t: 2, s: "unlocked" }]);
});
test("options that are not set never fall back to the card's own entity", async () => {
  const c = await mount("mds-room-card", { entity: "light.a", name: "Hall" }, hass(lamp("on", 128)));
  expect(c.shadowRoot.querySelector(".temp")).toBeNull();
  const t = await mount("mds-tile-card", { entity: "lock.a" }, hass(state("lock.a", "locked")));
  t.details();
  const p = document.querySelector("mds-popup"); await p.updateComplete;
  expect(p.renderRoot.querySelector("mds-graph-card")).toBeNull(); p.remove();
});
test("dragging sideways on a light card moves its slider and does not switch the lamp", async () => {
  calls.length = 0;
  const c = await mount("mds-tile-card", { entity: "light.a" }, hass(lamp("on", 128))), hit = c.shadowRoot.querySelector(".hit"), s = c.shadowRoot.querySelector("mds-slider");
  s.getBoundingClientRect = () => ({ left: 0, right: 234, width: 234, top: 0, bottom: 40 });
  const ev = (t, x, y, el = window) => el.dispatchEvent(new PointerEvent(t, { pointerId: 1, pointerType: "mouse", clientX: x, clientY: y, bubbles: true, composed: true }));
  ev("pointerdown", 50, 10, hit); ev("pointermove", 90, 12); ev("pointerup", 90, 12);
  hit.dispatchEvent(new MouseEvent("click", { detail: 1, bubbles: true }));
  await new Promise((r) => setTimeout(r, 260));
  expect(calls.at(-1)).toEqual(["light", "turn_on", { brightness_pct: 70, transition: 0.3, entity_id: "light.a" }]);
  expect(calls.some((x) => x[1] === "turn_off")).toBe(false);
  calls.length = 0;
  ev("pointerdown", 50, 10, hit); ev("pointermove", 52, 60); ev("pointerup", 52, 60);
  expect(calls).toEqual([]);
});
test("dragging sideways on a thermostat sends one target on release", async () => {
  calls.length = 0;
  const c = await mount("mds-tile-card", { entity: "climate.a" }, hass(state("climate.a", "heat", { temperature: 20, current_temperature: 19, min_temp: 5, max_temp: 30 }))), hit = c.shadowRoot.querySelector(".hit");
  c.getBoundingClientRect = () => ({ left: 0, right: 170, top: 0, bottom: 180, width: 170, height: 180 });
  const ev = (t, x, y, el = window) => el.dispatchEvent(new PointerEvent(t, { pointerId: 1, pointerType: "mouse", clientX: x, clientY: y, bubbles: true, composed: true })), wait = (n) => new Promise((r) => setTimeout(r, n));
  ev("pointerdown", 50, 10, hit); ev("pointermove", 70, 10); ev("pointermove", 90, 10); await c.updateComplete;
  expect(text(c)).toContain("22.5°"); expect(calls).toEqual([]);
  ev("pointerup", 90, 10); await wait(20);
  expect(calls).toEqual([["climate", "set_temperature", { temperature: 22.5, entity_id: "climate.a" }]]);
  calls.length = 0; ev("pointerdown", 50, 10, hit); ev("pointermove", 52, 80); ev("pointerup", 52, 80); await wait(20);
  expect(calls).toEqual([]);
});
test("sliding and popups can be turned off", async () => {
  calls.length = 0;
  const ev = (t, x, y, el = window) => el.dispatchEvent(new PointerEvent(t, { pointerId: 1, pointerType: "mouse", clientX: x, clientY: y, bubbles: true, composed: true }));
  for (const type of ["mds-tile-card", "mds-room-card"]) {
    const c = await mount(type, { entity: "light.a", slide: false, popup: false }, hass(lamp("on", 128))), hit = c.shadowRoot.querySelector(".hit");
    ev("pointerdown", 50, 10, hit); ev("pointermove", 90, 10); ev("pointerup", 90, 10);
    let asked; c.addEventListener("hass-more-info", (e) => { asked = e.detail.entityId; }); c.details();
    expect(asked).toBe("light.a"); expect(document.querySelector("mds-popup")).toBeNull();
  }
  expect(calls).toEqual([]);
});
test("a light's popup controls the whole group at once, with colour and warmth", async () => {
  calls.length = 0;
  const g = state("light.g", "on", { brightness: 128, entity_id: ["light.x", "light.y"], supported_color_modes: ["color_temp", "hs"], min_color_temp_kelvin: 2200, max_color_temp_kelvin: 6500, color_temp_kelvin: 3000, hs_color: [30, 60], rgb_color: [255, 180, 107], friendly_name: "Ceiling" });
  const c = await mount("mds-room-card", { entity: "light.g", lights: ["light.x", "light.y"] }, hass(g, lamp("on", 1)));
  c.details();
  const p = document.querySelector("mds-popup"), $ = (s) => p.renderRoot.querySelector(s), wait = () => new Promise((r) => setTimeout(r, 0)); await p.updateComplete;
  expect(p.renderRoot.querySelectorAll("mds-slider").length).toBe(1); expect($(".num").textContent).toBe("50%");
  $(".mode.color").click(); await p.updateComplete;
  $("mds-wheel").dispatchEvent(new CustomEvent("set", { detail: { value: [200, 80] } })); await wait();
  $(".mode.temp").click(); await p.updateComplete; expect($(".num").textContent).toBe("3000 K");
  $("mds-slider").dispatchEvent(new CustomEvent("set", { detail: { value: 4000 } })); await wait();
  $(".fav").click(); await wait();
  expect(calls.map((x) => x[2])).toEqual([{ hs_color: [200, 80], entity_id: "light.g" }, { color_temp_kelvin: 4000, entity_id: "light.g" }, { color_temp_kelvin: 2200, entity_id: "light.g" }]);
  p.remove();
});
test("white light has the right colour", async () => {
  const { kelvin } = await import("../src/data.js");
  const [r, , b] = kelvin(2200); expect(r).toBe(255); expect(b).toBeLessThan(80);
  const cool = kelvin(9000); expect(cool[2]).toBe(255); expect(cool[0]).toBeLessThan(230);
});
test("a drag cancels across its direction, never along it", async () => {
  const { onTrack } = await import("../src/slider.js"), box = { left: 0, right: 375, top: 100, bottom: 280 }, W = innerWidth;
  const at = (x, y) => ({ clientX: x, clientY: y }), mouse = { pointerType: "mouse", ...at(100, 200) }, touch = { pointerType: "touch", ...at(100, 200) };
  expect(onTrack("x", box, mouse, at(5000, 200))).toBe(true); expect(onTrack("x", box, mouse, at(100, 300))).toBe(false);
  expect(onTrack("y", box, mouse, at(100, -900))).toBe(true); expect(onTrack("y", box, mouse, at(400, 200))).toBe(false);
  expect(onTrack("x", box, touch, at(100, 320))).toBe(true); expect(onTrack("x", box, touch, at(100, 340))).toBe(false);
  const wide = { ...box, right: W };
  expect(onTrack("y", wide, touch, at(30, -50))).toBe(true); expect(onTrack("y", wide, touch, at(8, 200))).toBe(false); expect(onTrack("y", wide, touch, at(W - 8, 200))).toBe(false);
  expect(onTrack("y", wide, { pointerType: "touch", ...at(10, 200) }, at(10, 150))).toBe(true); // started at the edge
});
test("cancelling a light drag puts the old level back; a fan gets no command", async () => {
  const ev = (t, x, y, el = window) => el.dispatchEvent(new PointerEvent(t, { pointerId: 1, pointerType: "mouse", clientX: x, clientY: y, bubbles: true, composed: true }));
  for (const [e, want] of [[lamp("on", 128), 50], [state("fan.a", "on", { percentage: 50, supported_features: 1 }), null]]) {
    calls.length = 0;
    const c = await mount("mds-tile-card", { entity: e.entity_id }, hass(e)), s = c.shadowRoot.querySelector("mds-slider"), r = { left: 0, right: 234, width: 234, top: 0, bottom: 180, height: 180 };
    s.getBoundingClientRect = () => r; c.getBoundingClientRect = () => r;
    ev("pointerdown", 50, 10, c.shadowRoot.querySelector(".hit")); ev("pointermove", 90, 10); ev("pointermove", 90, 400); ev("pointerup", 90, 400);
    await new Promise((r) => setTimeout(r, 0));
    if (want) expect(calls.at(-1)[2].brightness_pct).toBe(want); else expect(calls).toEqual([]);
  }
});
test("light presets: ends, percentages, kelvin and colours, only what the lamp can do", async () => {
  const { preset } = await import("../src/data.js");
  expect(["warm", "60%", "cool", 4000, "9999", "#ff8800"].map((p) => preset(p, 2000, 7000))).toEqual([2000, 5000, 7000, 4000, 7000].map((color_temp_kelvin) => ({ color_temp_kelvin })).concat({ rgb_color: [255, 136, 0] }));
  expect(preset("blue-ish")).toBeUndefined();
  expect(() => document.createElement("mds-tile-card").setConfig({ entity: "light.a", presets: ["hot"] })).toThrow('Preset "hot" is not valid');
  calls.length = 0;
  const c = await mount("mds-tile-card", { entity: "light.a", presets: ["warm", "60%", "cool", "#ff8800"] }, hass(state("light.a", "on", { brightness: 255, supported_color_modes: ["color_temp"], min_color_temp_kelvin: 2000, max_color_temp_kelvin: 7000 })));
  c.details(); const p = document.querySelector("mds-popup"); await p.updateComplete;
  const f = p.renderRoot.querySelectorAll(".fav"); expect(f.length).toBe(3);
  f[1].click(); await new Promise((r) => setTimeout(r, 0));
  expect(calls).toEqual([["light", "turn_on", { color_temp_kelvin: 5000, entity_id: "light.a" }]]); p.remove();
});
test("the weather axis uses whole degrees and has one row of times", async () => {
  const { degrees } = await import("../src/data.js");
  expect(degrees([{ v: 2.6 }, { v: 8.2 }])).toEqual([2, 10]); expect(degrees([{ v: 5 }])).toEqual([5, 9]);
  const base = new Date("2026-12-26T10:00:00").getTime(), hourly = Array.from({ length: 13 }, (_, i) => ({ datetime: new Date(base + i * 3600000).toISOString(), temperature: 8 - Math.abs(i - 5) }));
  const h = hass(state("weather.a", "cloudy", { temperature: 3, supported_features: 3 }));
  h.connection = { subscribeMessage: async (cb, m) => { cb({ forecast: m.forecast_type === "hourly" ? hourly : [] }); return () => {}; } };
  const c = await mount("mds-weather-card", { entity: "weather.a" }, h); await c.updateComplete;
  const $ = (s) => c.shadowRoot.querySelectorAll(s);
  expect($(".axis").length).toBe(1); expect($(".mark")[0].textContent).toBe("8° at 15:00");
  $(".plot")[0].getBoundingClientRect = () => ({ left: 0, width: 300 });
  $(".plot")[0].dispatchEvent(new PointerEvent("pointermove", { clientX: 0 })); await c.updateComplete;
  expect($(".tip")[0].textContent).toBe("3° at 10:00"); expect($(".mark").length).toBe(0);
});
test("a humidifier shows its fan speed, and the popup changes it", async () => {
  calls.length = 0;
  const h = (on) => hass(state("humidifier.a", on, { humidity: 35, current_humidity: 47, min_humidity: 35, max_humidity: 85 }), state("select.f", "medium", { options: ["lowest", "low", "medium", "high", "auto", "off"] }));
  const c = await mount("mds-tile-card", { entity: "humidifier.a", fan_speed: "select.f" }, h("on"));
  expect(text(c)).toContain("47 → 35% · Medium");
  c.shadowRoot.querySelector(".btn.round").click(); expect(calls).toEqual([]);
  const p = document.querySelector("mds-popup"); await p.updateComplete;
  const b = [...p.renderRoot.querySelectorAll(".grp .btn")]; expect(b.length).toBe(6); expect(p.renderRoot.querySelector(".btn.round")).toBeNull();
  b[3].click(); expect(calls).toEqual([["select", "select_option", { option: "high", entity_id: "select.f" }]]);
  p.hass = h("off"); await p.updateComplete; expect(p.renderRoot.querySelector(".grp .btn").disabled).toBe(true); p.remove();
  const plain = await mount("mds-tile-card", { entity: "humidifier.a" }, h("on")); expect(plain.shadowRoot.querySelector(".btn.round")).toBeNull();
});
test("a room without a list of lamps shows only the level", async () => {
  const sub = async (config, ...s) => (await mount("mds-room-card", { entity: "light.a", ...config }, hass(...s))).shadowRoot.querySelector(".s1").textContent;
  expect(await sub({}, lamp("on", 128))).toBe("50%"); expect(await sub({}, lamp("off"))).toBe("Lights off");
  expect(await sub({ lights: ["light.b"] }, lamp("on", 128), state("light.b", "on"))).toBe("1 on · 50%");
});
