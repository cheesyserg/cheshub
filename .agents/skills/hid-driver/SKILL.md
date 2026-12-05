---
name: hid-driver
description: Implement or debug a ChesHub device transport over WebHID or Web Serial — serialized command queue, mandatory timing gaps, reply echo checks, chunked block writes, and diagnostics logging. Use when a device times out, writes fail, the wrong HID collection is bound, or a new driver needs its transport layer.
---

# HID / Serial driver

Read an existing driver before writing one. The shape below is what all three
working WebHID drivers converge on; deviating breaks timing.

Reference files from this repo (read the top ~560 lines of each):

- `devices/ilovbee-b75/driver.js` — feature reports, chunked 0x208 blocks, a
  second wireless channel with per-packet ACKs
- `devices/tecknet-tk-gm012/driver.js` — output reports, read-modify-write blocks
- `devices/tozo-ht3/driver.js` — Web Serial read loop with hex line framing

## 1. Pick the right collection

Devices expose several HID collections. The writable one is normally a
**vendor-defined** collection, usage page `0xFF00`–`0xFFFF`. Standard mouse
(0x01/0x02) and consumer (0x0C) collections usually have no output report.

Score collections instead of taking the first:

```js
function pickCollection(dev) {
  let best = null;
  (dev.collections || []).forEach((col) => {
    (col.featureReports || []).forEach((report) => {
      const bits = (report.items || []).reduce((n, it) => n + it.reportSize * it.reportCount, 0);
      const bytes = Math.round(bits / 8);
      const vendor = col.usagePage >= 0xFF00;
      const score = (vendor ? 2 : 0) + (bytes === PAYLOAD ? 4 : 0) + (bytes >= 64 ? 1 : 0);
      if (!best || score > best.score) best = { score, col, reportId: report.reportId, bytes };
    });
  });
  return best;
}
```

Log the chosen interface to `diag-interface` so a mis-bind is visible.

## 2. Serialize every transfer

Firmware handles one command at a time. One promise chain, never two concurrent
transfers:

```js
let queue = Promise.resolve();
function exclusive(task) {
  const run = queue.then(task, task);
  queue = run.catch(() => {});
  return run;
}
```

Wrap each public read/write in `exclusive`.

## 3. Honor the vendor gaps

Timing values come from the vendor tool and are protocol, not preference. The B75
needs **25 ms** before every packet and **3 attempts** with **50 ms** between
feature writes; macros use 200 ms. Do not shorten these to "speed things up" —
the device drops packets and the symptom is a timeout, not an error.

```js
async function sendFrame(data) {
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      log(`>> ${reportId.toString(16).padStart(2, "0")}`, data);
      await device.sendFeatureReport(reportId, data);
      return;
    } catch (err) { lastErr = err; await sleep(50); }
  }
  throw lastErr;
}
```

## 4. Verify the reply echoes the command

A read that returns is not a success. Check that the command byte comes back,
accepting both layouts Chrome produces:

```js
const view = await device.receiveFeatureReport(reportId);
const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
if (bytes[0] !== cmd && bytes[1] !== cmd) throw new Error(`reply cmd echo mismatch`);
log("<<", bytes);
return bytes.subarray(bytes[0] === cmd ? 0 : 1);
```

For block reads, also check the signature (`5A A5` for the B75) and retry the
read up to five times before giving up.

## 5. Report sizes

`sendFeatureReport(id, data)` takes the payload **after** the report id;
`receiveFeatureReport(id)` returns a view whose first byte may be the id. The B75
feature report is 0x208 bytes including the id, so `PAYLOAD = 0x208 - 1`. Compute
these from the chosen collection rather than hardcoding when possible.

## 6. Input reports (events, ACKs, notifications)

```js
function watchReports() {
  device.removeEventListener("inputreport", onInputReport);
  device.addEventListener("inputreport", onInputReport);
}
```

ACK-style protocols resolve a pending promise from the listener; time out rather
than hang:

```js
wlWaiters.push((b) => { /* return true when consumed */ });
setTimeout(() => reject(new Error("device did not answer")), WL_TIMEOUT_MS);
```

## 7. Web Serial

No report ids. Frame on a delimiter the device actually uses and keep one read
loop:

```js
async function readLoop() {
  while (port && reader) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) handleIncomingHex(hexOf(value));
  }
}
```

Write hex strings with an `encode` helper; never write without a writer lock.

## 8. Diagnostics — required

Every driver logs frames and surfaces state, so failures are debuggable offline:

- `setDiag("diag-interface", "...", true|false)`
- `setDiag("diag-ids", "A8A4 : 2255")`
- `setDiag("diag-last", "0x84 read 128 B", true)`
- `setDiag("diag-error", err.message, false)`
- `log(">>" | "<<", bytes)` into a scrollable wire log

Errors must also become a toast with an actionable message: wrong collection,
udev rule missing, vendor app holding the handle, device asleep.

## Debug playbook

| Symptom | Cause to check |
|---|---|
| Picker shows device, writes throw | bound standard collection; rebind vendor page |
| Every command times out | wrong collection, or vendor app still holds the handle |
| First read works, later ones fail | gaps removed / transfers not serialized |
| Reply parses as garbage | offset wrong — id may or may not be byte 0 |
| Works wired, fails on dongle | dongle uses input reports + ACKs, different framing |
| `Failed to write the report.` | collection has no output report |
| Linux: device missing or `Failed to open` | udev rule absent (see README) |

## Rules

- Never invent a command byte. If the vendor binary does not show it, the studio
  does not send it.
- Read-modify-write config blocks; preserve unknown bytes.
- Keep `saved` (UI intent) and `cfg` (decoded block) separate.
- Take dirty flags up front in `apply()`, restore them on failure.
