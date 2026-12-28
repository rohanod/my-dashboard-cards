# My Dashboard Cards

Calm, rounded Home Assistant cards with a Material 3 Expressive touch. Eight cards, one style, every option in the visual editor.

- A fully coloured card is something you switched on. A coloured icon alone means it is reporting or running. Red means a real problem.
- Colours follow your Home Assistant theme. On dark themes the pastels are softened, so they do not glare.
- Cards show what Home Assistant reports. They never pretend a command worked.

## Install

**Marketplace** (Home Assistant 2026.11 or newer): Settings > Marketplace > Add from link > paste this repository, type **Dashboard** > download.

**HACS** (older versions): three dots > Custom repositories > add this repository as type **Dashboard** > download > reload the page.

**By hand:** copy `dist/my-dashboard-cards.js` to `/config/www/`, then add `/local/my-dashboard-cards.js` as a JavaScript module in Settings > Dashboards > Resources.

## Cards

Edit a dashboard, choose **Add card** and search for "My Dashboard". Or use YAML:

| Card | Shows |
|---|---|
| `custom:mds-tile-card` | Any device. The entity decides the control: slider, stepper, lock, media buttons, choices, 24 h line |
| `custom:mds-room-card` | Lights and temperature of a room, with drag gestures |
| `custom:mds-row-card` | A link or a status line. Accepts templates |
| `custom:mds-list-card` | Batteries, updates, alerts, offline devices or a to-do list |
| `custom:mds-progress-card` | 3D printer, dryer or any job with an end |
| `custom:mds-graph-card` | A sensor's last hours, with highest and lowest |
| `custom:mds-weather-card` | Now, the next hours and the coming days |
| `custom:mds-header-card` | Greeting, date, weather and who is home |

[examples/dashboard.yaml](examples/dashboard.yaml) uses every card. The smallest card is two lines:

```yaml
type: custom:mds-tile-card
entity: light.bedside_lamp
```

```yaml
type: custom:mds-room-card
entity: light.living_room            # the light or group to switch
lights: [light.living_room_1, light.living_room_2]   # optional: counted as "2 lights on"
climate: climate.living_room
name: Living room
icon: mdi:sofa-outline
accent: purple                  # yellow orange red green blue teal pink purple
path: /lovelace/living-room      # opened by hold or double tap
```

```yaml
type: custom:mds-list-card
kind: alerts                    # batteries, updates, alerts, offline, todo
rules:                          # optional, for alerts
  - {entity: binary_sensor.door, text: Door open, accent: orange}
  - {entity: sensor.printer_errors, above: 0, text: "{state} printer errors"}
```

```yaml
type: custom:mds-progress-card
entity: sensor.printer_status
progress: sensor.printer_progress
remaining: sensor.printer_remaining_time
job: sensor.printer_job
image: image.printer_cover
pause: button.printer_pause     # buttons are optional; Stop always asks first
resume: button.printer_resume
stop: button.printer_stop
```

Cards speak English. Dates and numbers follow the language set in Home Assistant.

## Gestures

| Where | Do | Result |
|---|---|---|
| Room | Tap | Lights on or off |
| Room | Drag sideways | Brightness |
| Room | Press for a moment, then drag up or down | Thermostat |
| Room | Hold, or double tap | Opens the room |
| Tile | Tap | Switches it, or opens its popup |
| Tile | Hold, or tap the icon | Popup |
| Light, fan or humidifier tile | Drag sideways anywhere | Brightness, speed or target. The slider moves with you |
| Thermostat tile | Drag sideways anywhere | Target temperature, sent when you let go |
| Lock | Hold the button | Unlocks. Locking is one tap |

A quick vertical swipe always scrolls the page. A drag can go as far as you like in its own direction. To cancel it, move off the card the other way: up or down while dragging sideways, left or right while dragging the thermostat up or down. On a phone, the very edge of the screen cancels the thermostat too. On a room card, Esc also cancels. With a keyboard, the arrow keys do what dragging does.

## Turn features off

Every option is on by default, and in the visual editor.

| Option | Cards | `false` does |
|---|---|---|
| `slide` | Tile, room | No dragging on the card. A tile's slider and buttons still work |
| `slide_climate` | Room | No dragging up and down for the thermostat |
| `hints` | Room | Hides the small drag arrows |
| `controls` | Tile | Hides the slider, buttons or chart |
| `details` | Tile, room | Hides the ⓘ button |
| `popup` | All | Opens Home Assistant's own dialog at once |

## Light presets

The colour buttons in a light's popup. Without this option they are the favourite colours you set in Home Assistant.

```yaml
presets: [warm, 60%, cool]      # on a tile or a room
```

`warm` and `cool` are the ends of what the lamp can do, `60%` is that far from warm to cool, `4000` is kelvin and `"#ff8800"` is a colour (with quotes). An empty list hides the buttons.

## Humidifier fan speed

Many humidifiers keep their fan speed in a separate select entity. Name it, and the tile shows the speed and a fan button that opens all the speeds.

```yaml
type: custom:mds-tile-card
entity: humidifier.dehumidifier
fan_speed: select.dehumidifier_fan_speed
```

## Popups

Cards open their own popup first: controls, history for 24 hours, 3 or 7 days, or the last changes of a door or lock. Its **More info** button opens Home Assistant's own dialog. To skip ours, set `tap_action: {action: more-info}` on a tile. Lights get one tall slider with the colour of the lamp, a colour wheel, a warm to cool scale and your favourite colours. A temperature tile with `secondary_entity: sensor.humidity` shows both histories.

## Theme

Set these in a theme to change every card: `mds-radius`, `mds-font`, `mds-card`, `mds-ink`, `mds-sub`, `mds-well`, `mds-temp`, `mds-line`, and one per accent, such as `mds-purple`.

## Develop

```sh
bun install
bun test
bun run build   # writes dist/
```
