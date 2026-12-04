# Fourfold prototype contract

## Guest flow

Welcome with working brand Fourfold and original pastel Korean four-cut artwork. Choose a frame before shooting. Enable a browser camera or explicit demo mode. Capture eight timed shots. Choose exactly four in selection order. Apply filters and frame colors after capture. Publish with clear seven-day retention notice. Show a QR and link. Guest can download the strip and all eight original photos without sign-in. Start next session clears guest data and returns to welcome. Printing and offline phone transfer are deferred.

## Browser ownership

`app.js` owns one lifecycle state with a phase, eight immutable original canvases, four selected indices, style settings, and an operation generation for rejecting stale asynchronous work. UI eligibility derives from this state. Camera methods own stream lifetime. One compositor renders the displayed and exported strip. Output is 600 by 1800 pixels. No remote images, fonts, or demo assets. Use local generated illustration for demo; label it visibly.

Frontend owner can replace `index.html`, `style.css`, and write `app.js`, `share.html`, `share.js`. Backend owner writes only `server.mjs` and `tests/server.test.mjs`. Root owns package.json, docs, scripts, and integration fixes.

## Upload and pickup API

`GET /api/config` returns `{ publicUrl: string|null, retentionDays: 7 }`. PublicUrl is an explicitly configured origin, not an incoming Host header. UI tells operator when phone pickup is localhost-only; do not claim a loopback QR works on phones.

`POST /api/sessions` accepts JSON `{ strip: string, photos: string[], eventName: string }`. Strip is PNG data URL, photos contains exactly eight JPEG data URLs. Limit JSON body to 24 MiB, event name to 80 characters. Server validates formats, count, and binary image headers. Upload is same-origin. Creates a random unguessable token and stores images with expiry metadata. Response 201 is `{ id, url, expiresAt, qrDataUrl }`. URL uses PUBLIC_URL if configured, otherwise `http://localhost:PORT/s/TOKEN`. QR encodes that exact URL. Error responses use `{error: string}` and meaningful HTTP status.

`GET /s/TOKEN` serves share.html.

`GET /api/sessions/TOKEN` returns `{ id, eventName, expiresAt, stripUrl, photoUrls }`, where relative image URLs are `/media/TOKEN/strip.png` and `/media/TOKEN/photo-1.jpg` through `photo-8.jpg`.

`GET /media/TOKEN/FILENAME` serves binary images with private/no-store caching and checks expiry on every request. `?download=1` adds attachment Content-Disposition. Unknown or expired records return a friendly 404/410 JSON response through the API; the share page renders an expired/not-found state. No public gallery, no list endpoint.

Server serves only allowlisted static frontend files, never repository files or storage directly. Persistence directory defaults to `.data`, configurable with DATA_DIR. Expired folders are deleted at startup and periodically. Listen HOST defaults 127.0.0.1, PORT defaults 4173. PUBLIC_URL accepts an http(s) origin with no path, credentials, query, or fragment. For phone internet pickup deploy behind HTTPS and set this origin. This prototype is not silently deployed.

## Verification

Browser end-to-end must run demo capture for eight shots, select four in a non-default order, verify styles change strip pixels, publish and open pickup page, fetch strip plus eight photos, cancel a capture, and reset. Exercise fake browser camera, denial, and mobile layout if possible. Server integration tests must exercise uploads, malformed inputs, image retrieval, expiry denial/deletion, restart persistence, and static allowlist. Hardware acceptance and public hosting are distinct from local browser verification.
