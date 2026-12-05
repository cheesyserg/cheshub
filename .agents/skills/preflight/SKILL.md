---
name: preflight
description: Validate a ChesHub change before handing it back — syntax-check edited JS, serve on localhost, check cache-busting tokens, registry/slug consistency and studio contract ids. Use when finishing any edit, before a commit or push, or when asked to check that a change is safe to deploy.
---

# Preflight

There is no test suite and no CI beyond the Pages deploy, so this is the gate.
Run it on every change that touches JS, HTML or CSS.

## 1. Run the checker

```bash
node .zed/check.mjs
```

It does not depend on `grep`, works on Windows, and covers:

- `vm.Script` compile of every `.js` file (catches syntax errors a page would die on)
- every `devices/<slug>` folder has an `index.html`, `driver.js` and a registry entry
- every registry `path` resolves to a real file
- `data-device` equals the folder name
- every `switchTab('x')` has a `#x` panel, and a `#nav-x` item or a direct button
- `#lock-overlay`, `#btn-connect`, `#toast-container` are present
- `driver.js` / `device.css` / `keymap.js` load with a `?v=` token
- end-of-body script order is `devices → studio → keymap → driver`

Exit code 0 means pass. `warn:` lines are known gaps (e.g. a device with no
`docs/PROTOCOL.md` yet) and do not fail.

Also run `node --check` directly on any file the checker skipped for
import/export, or when you want a single-file answer.

## 2. Manual checks the script cannot do

Bump the `?v=` token on any edited `driver.js`, `device.css` or `keymap.js`. The
checker only proves a token is present, not that it changed.

```bash
python -m http.server 8000
```

Open `http://localhost:8000` — never `file://`, WebHID needs a secure context.

- Hub loads, new/changed card renders with the right image and icon.
- Studio opens; sidebar lists the device and marks it current.
- With no hardware: lock overlay shows; **Diagnostics** and **Appearance** open.
- Console is clean before Connect.
- After Connect (real hardware): Diagnostics shows interface green, ids, and a
  wire log with the first read; apply one setting and confirm the round trip.

Stop the server when done.

## 3. Regression sweep for shared files

If `assets/` changed, open at least two studios and the hub — shared CSS/JS
breaks every page at once.

## 4. Deploy hygiene

- A push to `main` deploys the repo root immediately. No debug scaffolding,
  console spam, or test files.
- No vendored binaries or vendor tools.
- README updated if capabilities or device list changed.

## Report

State what you ran, what you could not test (e.g. "no hardware — offline paths
only"), and anything left inferred. Do not claim hardware verification you did not
do.
