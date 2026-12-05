# ChesHub — agent instructions

Static, client-side hardware configurator. The page talks to mice, keyboards and
headsets directly over WebHID / Web Serial. No backend, no accounts, no telemetry.

## Hard constraints

- **No build step, no dependencies, no frameworks.** You edit the files GitHub
  Pages serves. Do not add `package.json`, bundlers, transpilers, npm packages,
  CSS preprocessors or CDN imports.
- **Vanilla JS only.** `const`/`let`, 2-space indent, semicolons, double quotes.
  No classes unless the file already uses them, no TypeScript, no JSX.
- **Chrome / Edge 98+ only.** WebHID and Web Serial do not exist in Firefox or
  Safari, and WebHID requires `https://` or `localhost`. Never "polyfill" this;
  the studio shows a blocking notice instead.
- Do not commit vendor binaries or vendor tools. Link to the vendor download.
- Settings are written to real firmware. Prefer read-modify-write over blind
  overwrites, and never invent a command byte you have not seen in the vendor
  tool — mark anything unverified as inferred.

## File map

```
index.html                     hub
assets/css/{base,studio,hub}.css   shared shell, tokens, backdrop
assets/js/devices.js           window.CHESHUB_DEVICES registry + window.ChesHubRegistry
assets/js/theme.js             appearance (accent / wallpaper), runs in <head>
assets/js/studio.js            sidebar switcher, tabs, lock overlay -> window.ChesHub
assets/js/hub.js               hub card grid
devices/<slug>/
  index.html                   studio page
  driver.js                    transport + protocol + UI for that device
  device.css                   device-only layout
  keymap.js                    optional key table (B75 only)
  images/                      product renders
  docs/PROTOCOL.md             wire format, marked verified vs inferred
  docs/REGISTERS.md            optional compact register map
.agents/skills/                project skills (see below)
```

## Script conventions

- Shared modules are classic `<script>` files wrapped in an IIFE that publish to
  `window`: `CHESHUB_DEVICES`, `ChesHubRegistry`, `ChesHub`, `switchTab`.
- Drivers are IIFEs (`"use strict"`) whose inline `onclick=`/`oninput=` handlers
  rely on page globals. Keep them classic scripts **unless** you switch the whole
  page to `type="module"` and attach every listener in JS — `tozo-ht3` is the only
  module driver and it never uses inline handlers.
- Read order at the end of a studio page:
  `devices.js` → `studio.js` → `keymap.js` → `driver.js`.
- Bump the query token on any edited asset: `driver.js?v=YYYYMMDDx`,
  `device.css?v=YYYYMMDDx`, `keymap.js?v=YYYYMMDDx`. GitHub Pages caches hard.

## Registry (`assets/js/devices.js`)

`CHESHUB_DEVICES` entries feed the hub grid **and** every studio sidebar, so a
new device needs exactly one entry:

```js
{
  id: "vendor-model",        // must equal <body data-device="..."> and the folder slug
  name: "VENDOR MODEL", short: "MODEL",
  type: "Wireless Gaming Mouse", kind: "mouse",   // mouse | keyboard | headset
  image: "devices/vendor-model/images/x.png",      // optional
  path: "devices/vendor-model/index.html",
  filters: [ { vendorId: 0x1234, productId: 0x5678, usagePage: 0xFF01, usage: 0x10 } ]
}
```

`filters` go straight to `navigator.hid.requestDevice()`; serial devices use
`{ namePrefix: "..." }`. Prefer the vendor collection (usage page `0xFF00`–
`0xFFFF`) with an output or feature report — the standard mouse/keyboard
collections usually cannot be written.

## Studio page contract (do not break these)

- `<body data-device="<registry id>">`
- Head: `base.css`, `studio.css`, `device.css?v=...`, then `theme.js` (theme is
  applied before first paint).
- Sidebar tabs: `<div class="nav-item" id="nav-<tabid>" onclick="switchTab('<tabid>')">`
  and a matching `<div class="tab-panel" id="<tabid>">`. `studio.js` derives both
  names, so the `nav-` prefix and the panel id must line up.
- Lock overlay: `#lock-overlay`, `#btn-connect`, `#btn-sync`. `studio.js` hides
  the overlay except on `tab-diagnostics` and `tab-appearance`.
- HUD: `#hud-battery-text`, `#hud-battery-bar`, `#hud-mode`.
- On connect/disconnect call `window.ChesHub.setConnected(bool)` and
  `window.ChesHubRegistry.saveTelemetry(document.body.dataset.device, {...})`.
- `#toast-container` for transient messages.
- Reuse existing classes: `.btn-primary`, `.btn-ghost`, `.icon-btn`, `.seg-btn`,
  `.form-row`, `.val-badge`, `.section-note`, `.lock-*`, `.toast`.

## Driver architecture

Keep this separation; every existing driver follows it.

1. **Constants** — ids in hex, report ids, lengths, gaps, command table, factory
   defaults. Comment where each value came from.
2. **Transport** — one serialized queue (`exclusive(task)`), the vendor's
   mandatory gaps (`sleep`/`spaceOut`), retries, and a reply check that the
   command byte echoes. Log every frame via `log(">>" | "<<", bytes)`.
3. **Protocol builders** — pure `buildX()` / `encodeX()` returning typed arrays.
4. **State** — `saved` (UI intent, persisted) vs `cfg` (last decoded device
   block). Keep them distinct.
5. **Apply** — dirty flags (`{ cfg, rgbTab, matrix, keyRgb }`), take flags up
   front so edits during a write stay pending, restore flags on failure, and
   re-read the block before writing so unknown bytes survive. Signature-check
   (`5A A5`) with retries.
6. **UI** — `renderAll()`, `$` = `getElementById`, `hex()`/`hex4()` helpers.
7. **Diagnostics** — `setDiag(id, text, ok)` for interface, ids, last command,
   error, and a wire log. Diagnostics must work offline.

Timing is protocol, not style: 25 ms before a packet and 3× retries are firmware
requirements. Do not "optimize" them away.

## Persistence keys

Namespace everything: `cheshub.*` for new keys (`cheshub.wallpaper`,
`cheshub.telemetry`), `cheshub_*` for older ones (`cheshub_mouse_shell`). Wrap
`localStorage` in try/catch — it throws in private mode and when the wallpaper is
too large.

## Protocol docs

Device docs use three markers and nothing else:

- `**[bin]**` read from the vendor binary (give function + address)
- `**[ini]**` taken from a vendor config/ini/xml
- `**[inferred]**` a reading the evidence does not settle

Structure: device selection (VID/PID, collection, report id, transfer) → packet
layout → command table → config-block offsets → known gaps. The studio must
expose only features the vendor config enables (`<menu light="0"/>` means no
lighting page). When a fact is confirmed on hardware, drop the inferred marker
and update the README.

## Verification (there is no test suite)

1. `node --check <file>` on any edited JS (skip if node is absent).
2. Serve over `http://localhost:8000` — never test from `file://`.
3. Check the browser console and the Diagnostics panel; connect real hardware
   when possible, otherwise confirm the offline/blocking paths still render.
4. Bump `?v=` and hard-reload (`Ctrl+Shift+R`) when GitHub Pages serves stale files.
5. A push to `main` deploys the repo root — do not commit debug scaffolding.

## Skills

Project skills live in `.agents/skills/`. Use them when the task matches:

- `add-device` — scaffold a new device studio end to end
- `hid-driver` — implement or debug a WebHID / Web Serial transport
- `protocol-docs` — write PROTOCOL.md / REGISTERS.md with evidence markers
- `studio-page` — build a studio page on the shared shell
- `preflight` — validate a change before handing it back

## Tone for docs and UI

Plain, specific prose. Say what is verified and what is not. UI text is short and
direct; device capability limits are stated, not hidden.
