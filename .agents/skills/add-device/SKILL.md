---
name: add-device
description: Scaffold a complete new device studio in ChesHub — registry entry, studio page, device.css, driver.js and docs — for a mouse, keyboard or headset. Use when adding support for a new hardware model, copying an existing studio to a new vendor/model, or when a device's VID/PID needs a new entry in the hub.
---

# Add a device

Work top to bottom. Do not skip the registry step: one entry feeds the hub grid
**and** every studio sidebar.

## 0. Gather facts first

You need, before writing code:

| Fact | Where to get it |
|---|---|
| Vendor + model, marketing name | Product page / box |
| Interface | WebHID (USB / dongle) or Web Serial (Bluetooth RFCOMM) |
| VID / PID | `lsusb`, Windows Device Manager, or the hub's **Scan Vendor HID** |
| Usage page / usage of the writable collection | **Scan Vendor HID** output |
| Report id + byte length, or serial line framing | the vendor tool, `hid_probe.py`, or a capture |
| Which features the vendor config enables | vendor ini/xml (`<menu light="0"/>` etc.) |

If the collection is unknown, start from the closest existing studio and use its
Diagnostics panel to confirm the interface before building UI.

Pick the closest template:

- `devices/ajazz-aj139` — shortest WebHID mouse driver (lighting, DPI, polling)
- `devices/tecknet-tk-gm012` — large WebHID mouse driver (macros, profiles)
- `devices/ilovbee-b75` — WebHID keyboard (matrix, per-key RGB, wireless channel)
- `devices/tozo-ht3` — Web Serial headset (ES module driver)

## 1. Create the folder

```
devices/<vendor>-<model>/
  index.html
  device.css
  driver.js
  docs/PROTOCOL.md
  images/                 (optional renders)
```

The slug must be lowercase, hyphenated, and identical in three places: the folder
name, `data-device` on `<body>`, and `id` in the registry.

Copy the template folder's four files, then change them rather than starting from
an empty page — the shell markup is long and the contract is easy to break.

## 2. Register the device

Edit `assets/js/devices.js` and add one entry to `CHESHUB_DEVICES`:

```js
{
  id: "vendor-model",
  name: "VENDOR MODEL",
  short: "MODEL",
  type: "Wireless Gaming Mouse",
  kind: "mouse",
  image: "devices/vendor-model/images/front.png",
  path: "devices/vendor-model/index.html",
  filters: [
    { vendorId: 0x248A, productId: 0x5D2E, usagePage: 0xFF01, usage: 0x0010 }
  ]
}
```

- `kind` is `mouse`, `keyboard` or `headset` — it selects the sidebar icon.
- WebHID filters go verbatim to `navigator.hid.requestDevice()`. Include every
  transport that must work (cable, dongle, Bluetooth) as separate filters.
- Web Serial uses `{ namePrefix: "TOZO HT3" }`, not ids.
- If the vendor usage page is unknown, `vendorId` + `productId` alone is valid.

## 3. Point the page at the device

In `devices/<slug>/index.html`:

```html
<body data-device="vendor-model">
```

Head order is fixed:

```html
<link rel="stylesheet" href="../../assets/css/base.css">
<link rel="stylesheet" href="../../assets/css/studio.css">
<link rel="stylesheet" href="device.css?v=YYYYMMDDa">
<script src="../../assets/js/theme.js"></script>
```

End-of-body order is fixed:

```html
<div id="toast-container"></div>
<script src="../../assets/js/devices.js"></script>
<script src="../../assets/js/studio.js"></script>
<script src="driver.js?v=YYYYMMDDa"></script>
```

## 4. Build the UI

Follow the `studio-page` skill for tabs, nav ids, lock overlay and HUD. Use the
`hid-driver` skill for the transport and protocol. Keep features limited to what
the vendor config enables.

## 5. Document the protocol

Write `docs/PROTOCOL.md` using the `protocol-docs` skill. Every field carries
`**[bin]**`, `**[ini]**` or `**[inferred]**`. If nothing has been captured from
hardware yet, say so at the top.

## 6. Update the README

Add a row to the **Supported devices** table and a short section describing what
the studio can actually change. State limits plainly (e.g. "can't be configured
over Bluetooth").

## 7. Verify

Run the `preflight` skill. Minimum: serve on localhost, open the new page, confirm
the hub card appears, the sidebar shows the device, and the offline lock overlay
renders before any hardware is connected.

## Checklist

- [ ] folder slug == `data-device` == registry `id`
- [ ] registry entry has every transport filter
- [ ] head + body script order matches the template
- [ ] `?v=` token present on `device.css` and `driver.js`
- [ ] `PROTOCOL.md` exists, markers used, gaps listed
- [ ] README table + section updated
- [ ] `node --check driver.js` clean
