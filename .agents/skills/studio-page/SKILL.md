---
name: studio-page
description: Build or edit a ChesHub device studio page on the shared shell — sidebar tabs, nav ids, lock overlay, HUD, and shared CSS classes. Use when creating a studio's index.html, adding or renaming a tab, fixing an overlay that will not hide, or styling device-only layout without touching shared CSS.
---

# Studio page

A studio page is a shell (`index.html`) plus one device-only stylesheet. Almost
all behaviour lives in `assets/js/studio.js`; you supply markup that matches its
contract.

## Non-negotiables

1. `<body data-device="<registry id>">` — the sidebar uses it to mark the current
   device and to skip it in the paired list.
2. Tab ids are derived, not configured: panel `id="<tabid>"` and nav
   `id="nav-<tabid>"` with `onclick="switchTab('<tabid>')"`. A typo here means the
   tab silently does nothing.
3. `#lock-overlay` must exist. `studio.js` hides it except on `tab-diagnostics`
   and `tab-appearance`.
4. `#btn-connect` and `#btn-sync` must exist if the studio has those actions.
5. `#hud-battery-text`, `#hud-battery-bar`, `#hud-mode` must exist if the device
   reports battery or a link type.
6. `#toast-container` at the end of `<body>`, before the scripts.

## Skeleton

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#101012">
  <title>ChesHub | VENDOR MODEL Studio</title>
  <link rel="stylesheet" href="../../assets/css/base.css">
  <link rel="stylesheet" href="../../assets/css/studio.css">
  <link rel="stylesheet" href="device.css?v=YYYYMMDDa">
  <script src="../../assets/js/theme.js"></script>
</head>
<body data-device="vendor-model">

  <div class="ambient" aria-hidden="true">
    <span class="ambient-blob blob-a"></span>
    <span class="ambient-blob blob-b"></span>
    <span class="ambient-blob blob-c"></span>
  </div>
  <div class="wallpaper" id="wallpaper" aria-hidden="true"></div>

  <aside id="sidebar">
    <a class="sidebar-brand" href="../../index.html" title="Back to hub">…</a>
    <div class="nav-menu">
      <div class="nav-section-title">Configuration</div>
      <div class="nav-item active" id="nav-tab-light" onclick="switchTab('tab-light')">
        <svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true">…</svg>
        <span>Lighting</span>
      </div>
    </div>
    <div class="nav-menu">
      <div class="nav-section-title">System</div>
      <div class="nav-item" id="nav-tab-diagnostics" onclick="switchTab('tab-diagnostics')">…</div>
      <div class="nav-item" id="nav-tab-appearance" onclick="switchTab('tab-appearance')">…</div>
    </div>
  </aside>

  <main id="main">
    <header id="topbar">
      <div class="hud">
        <span id="hud-battery-text">--%</span>
        <div class="hud-bar"><span id="hud-battery-bar"></span></div>
        <span id="hud-mode">None</span>
      </div>
      <button class="btn-primary" id="btn-connect" type="button">Connect</button>
      <button class="btn-ghost" id="btn-sync" type="button" disabled>Write All</button>
    </header>

    <div class="tab-panel active" id="tab-light">…</div>
    <div class="tab-panel" id="tab-diagnostics">…</div>
    <div class="tab-panel" id="tab-appearance">…</div>

    <div class="lock-overlay" id="lock-overlay" hidden>
      <div class="lock-card">
        <div class="lock-title">Device not connected</div>
        <p class="lock-text">Plug in the device, then connect to configure it.</p>
        <div class="lock-actions">
          <button class="btn-primary" id="btn-lock-connect" type="button">Connect</button>
          <button class="btn-ghost" type="button" onclick="switchTab('tab-diagnostics')">Diagnostics</button>
        </div>
        <a class="lock-link" href="../../index.html">Back to Hub</a>
      </div>
    </div>
  </main>

  <div id="toast-container"></div>
  <script src="../../assets/js/devices.js"></script>
  <script src="../../assets/js/studio.js"></script>
  <script src="driver.js?v=YYYYMMDDa"></script>
</body>
</html>
```

Copy the real markup from an existing studio instead of retyping the shell; the
icon paths and class combinations matter for layout.

## Shared classes — reuse, do not reinvent

| Class | Use |
|---|---|
| `.btn-primary` | the one main action on a panel (Connect / Apply) |
| `.btn-ghost` | secondary actions |
| `.icon-btn` | square icon-only button |
| `.seg-btn` | one option inside a segmented control; `.active` marks selection |
| `.form-row` | a labelled row in a settings panel |
| `.val-badge` | current value beside a slider |
| `.section-note` | explanatory text under a control group |
| `.lock-*` | lock overlay internals |
| `.toast` | transient message inside `#toast-container` |

Device geometry (keyboard art, mouse hotspots, effect cards) belongs in
`device.css` only. Never edit `base.css` or `studio.css` for one device — another
studio will inherit the change.

## Tabs: what goes where

- Configuration panels: any number, ordered by importance, first one `.active`.
- `tab-diagnostics` and `tab-appearance` must exist; they are the only panels
  reachable without a connection.
- Diagnostics needs stable ids your driver writes to with `setDiag`:
  `diag-interface`, `diag-ids`, `diag-last`, `diag-error`, plus a wire log
  container. It must render usefully with no device attached.

## Inline handlers

Classic-script drivers use inline `onclick`/`oninput`/`onchange` freely — that is
the house style. Functions must therefore be page globals (declared inside the
driver IIFE at top level, or assigned to `window`). If you convert a page to
`type="module"`, inline handlers stop resolving: attach every listener in JS and
set the `?v=` token. Only `devices/tozo-ht3` does this.

## Checks

- Every `switchTab('x')` has a `#x` panel and a `#nav-x` item.
- Opening the page with no hardware shows the lock overlay, not a blank panel.
- Diagnostics and Appearance open while disconnected.
- Console has no reference errors before Connect is pressed.
