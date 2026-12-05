---
name: protocol-docs
description: Write or update a ChesHub device's PROTOCOL.md or REGISTERS.md with evidence markers ([bin], [ini], [inferred]) and the standard section order. Use when reverse-engineering a device, documenting a command table, recording config-block offsets, or promoting an inferred field after hardware verification.
---

# Protocol docs

Docs are the contract between the reverse-engineering work and the driver. A claim
without a marker is a bug.

## Markers (use these three, nothing else)

| Marker | Meaning | Must include |
|---|---|---|
| `**[bin]**` | read from the vendor binary | function name + address |
| `**[ini]**` | taken from a vendor config/ini/xml | file and section |
| `**[inferred]**` | a reading the evidence does not settle | nothing, but be explicit |

If nothing has been captured from hardware, say so in the first paragraph. Do not
soften it.

## Section order

1. **Title + provenance** — vendor tool name/version, config file, what was and
   was not captured.
2. **Device selection** — VID/PID, driver class, collection (usage page + usage +
   byte length), report id, transfer method.
3. **Packet** — offset table for the header, then the payload.
4. **Commands** — one table: cmd, direction, sub, length, vendor name, purpose.
5. **Config block** — offset table for the read/write block, signature, which
   offsets the studio owns.
6. **Wireless / alternate transport** — only if it differs.
7. **Known gaps** — what is not understood, what is untested, what the studio
   deliberately hides.

## Device selection table

| | |
|---|---|
| VID / PID | `258A:01E7` ("iLovbee B75", `Cfg.ini DevName5`) **[ini]** |
| Driver class | `CDevG5KB` because `KB.ini` has `Fw=2` **[bin 0x4155c0]** |
| Collection | usage page `0xFF00`/usage `1`, or `0xFF02`/`1`/`2`, **and** feature report `0x208` **[bin 0x40f290]** |
| Report id | the id on that collection's feature report **[bin]** |
| Transfer | `HidD_SetFeature` / `HidD_GetFeature`, 0x208 bytes incl. id **[bin]** |

## Packet table

| Offset | Meaning |
|---|---|
| 0 | report id |
| 1 | command |
| 2 | sub-command |
| 4 | packet count |
| 5 | packet index |
| 6–7 | data length, little endian |
| 8–519 | data |

## Command table

| Cmd | Dir | Sub | Length | Vendor name | Purpose |
|---|---|---|---|---|---|
| `0x03` | W | layer | 504 | SetMatrix | key matrix, 126 × 4 B **[bin 0x40f8d0]** |
| `0x84` | R | 0 | 128 | GetLED | config block **[bin 0x40f9e0]** |

## Config block

State the read-modify-write rule up front: the tool reads the block, checks the
signature, patches known bytes and writes the whole block back; unknown bytes
survive. Then table the offsets.

Mark which offsets the studio owns. Offsets it does not understand must be
preserved untouched.

## REGISTERS.md (optional)

Use it when the device has a flat register map that is easier to scan than the
packed block: one row per register, address, width, meaning, marker. Link it from
PROTOCOL.md.

## When a fact is verified on hardware

1. Delete the `[inferred]` marker, replace with `[bin]`/`[ini]` if the source is
   still the binary/config, or state "verified on hardware" with the date.
2. Update the device's README section if behaviour changed.
3. If the studio hid a feature because it was uncertain, either expose it with a
   note or keep it hidden and say why in **Known gaps**.

## Style

Plain, specific sentences. Hex in backticks. One claim per line where possible.
No marketing. Never present a guess as a fact.
