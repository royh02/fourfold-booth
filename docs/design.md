# Fourfold design

Fourfold is an event photo booth with a separate phone pickup page. The booth captures eight originals, guests choose four, and one compositor makes a paired sheet. Publishing stores the sheet and originals together before revealing a pickup link.

## Guest experience

The core flow is frame selection, camera preparation, eight photo prompts, selection of four favorites, styling two strips, and pickup. A guest can enable voice shutter or use the large manual trigger. The demo source makes the experience reviewable without camera permission.

The temporary identity uses pink, warm white, and dark text. The interface and frame designs are original. This prototype does not copy a commercial Korean booth brand. Product strings and CSS remain separate from the server so a designer can replace the visual direction without changing the delivery contract.

## State and ownership

The session has one owner. Its data contains the current phase, eight original snapshots, an ordered selection of four distinct indices, strip layout and sticker edits, style choices, a capture date, a cancellable capture run, and an optional published session.

Originals remain unfiltered. Each strip render starts from those originals, so changing a filter does not repeatedly alter the pixels. A reset invalidates pending camera, countdown, and upload work. A late completion cannot restore the previous guest's session.

The server owns publication and expiry. The browser never decides its own expiration timestamp. Uploaded photos are accessible through an unguessable bearer link, without a public gallery or account. Anyone with that link can access its contents until expiry.

```mermaid
flowchart LR
    Camera[Browser camera or demo] --> Originals[Eight original photos]
    Originals --> Selection[Four selected indices]
    Selection --> Print[Two matching strips or all eight photos]
    Print --> Edit[Frames, filters, and stickers]
    Edit --> Upload[Publish paired JPEG]
    Originals --> Upload
    Upload --> Store[Expiring server files]
    Store --> QR[Private pickup URL and QR]
    QR --> Phone[Phone download page]
```

## Alternatives and synthesis

The paired renderer derives both strip sides from the eight originals and the ordered selection. It does not keep another mutable photo list. The capture run owns its camera stream, speech recognizer, and abort signal. Sticker placements are normalized within one strip and repeated on both sides.

| Criterion | Controller | Explicit state transitions |
| --- | --- | --- |
| Eight-shot selection and upload | Requires more implicit coordination | Distinct states describe guest progress |
| Cancellation | Operation generations | Operation generations with explicit accepted transitions |
| Rendering | One four-cut strip | One paired sheet |
| Device ownership | Local camera functions | Local camera functions form a clear boundary |
| Maintenance | Less initial code | More structure around the expanded workflow |

Model the Domain shaped the state representation. Experience First shaped the guided guest flow. Separate Before Serializing Shared State gave the frontend and backend workers disjoint files. Boundary Discipline puts upload validation and camera errors at the external boundaries. Prove It Works requires actual browser and HTTP checks before delivery.

## Deliberate limits

The QR is only useful to a phone if its URL is reachable from that phone. A local development URL is labeled accordingly. Public internet use requires HTTPS hosting with persistent storage and a configured public origin. New paired strips use JPEG to stay under Netlify's 5 MiB request limit; old PNG sessions still load.

This prototype has no payment, print integration, public gallery, face reshaping, or offline phone network setup. The seven-day lifetime applies to server files, not copies guests have already downloaded. When the server is offline, deletion occurs when it starts again; expiry is still checked before any file is served.

A Raspberry Pi deployment can serve the same web assets locally and display them in Chromium kiosk mode. Native camera modules, DSLR tethering, printer queues, watchdogs, and remote operator alerts are future hardware integrations.
