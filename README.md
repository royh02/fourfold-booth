# Fourfold

A Korean four-cut photo booth web app for event guests. Take eight photos, choose four in order, then make two matching strips or use all eight photos. Add a frame, a filter, and emoji stickers before collecting a private download link. Published strips carry a QR code to that private pickup page. Guests can download each half separately or keep the paired sheet together. Optional voice shutter sits beside the manual button.

## Run locally

Use Node.js 22 or newer. Netlify builds and runs its functions with Node.js 24.

```sh
npm install
npm start
```

Set an organizer password and signing secret, then start the server:

```sh
ADMIN_PASSWORD='choose-a-long-password' ADMIN_SECRET='replace-with-a-random-secret' npm start
```

Open http://localhost:4173. Use **demo mode** to try the full flow without a camera. A local QR link opens on the same computer; it cannot reach this server from a guest's phone.

Open [http://localhost:4173/admin.html](http://localhost:4173/admin.html) to sign in to the organizer view. It shows aggregate counts for the past 30 days and strips that guests explicitly chose to share. The booth stores no IP addresses, names, or per-guest browsing history. Shared strips and private download sessions expire after seven days. Original photos never appear in the organizer gallery.

To use a camera, allow camera access in the browser. Built-in cameras and USB cameras exposed by the browser are supported. DSLR tethering and Pi camera modules may need a separate adapter.

## Deploy to Netlify

The Netlify build publishes only the booth's HTML, CSS, and JavaScript files. Netlify Functions handle the API and photo pickup routes. Netlify Blobs stores photo sessions and anonymous telemetry. An hourly scheduled function deletes sessions after their seven-day expiry and telemetry records after 30 days. The current Legacy Free plan includes 125,000 function invocations per site each month; exceeding a free-tier limit can pause the team's sites.

```sh
npx netlify login
npx netlify init
```

Set `ADMIN_PASSWORD` and `ADMIN_SECRET` in the Netlify project environment variables. Netlify supplies the public URL automatically. Set `PUBLIC_URL` only when you need to override it for a custom domain.

Deploy the app after you set both secrets:

```sh
npx netlify deploy --prod
```

The implementation uses standard Netlify Functions, so it can remain on the existing Legacy Free team without changing its billing plan. Netlify applies its 6 MB function request limit; Fourfold caps photo-save requests at 5 MiB to leave room for request overhead.

## Run behind another host

Run the Node server behind an HTTPS reverse proxy with persistent storage:

```sh
HOST=0.0.0.0 PORT=4173 PUBLIC_URL=https://booth.example.com DATA_DIR=/var/lib/fourfold npm start
```

`PUBLIC_URL` must be an origin with no path. Allow upload bodies of at least 24 MiB at the proxy. Mount `DATA_DIR` on persistent storage so pickup sessions survive restarts.

## Check the prototype

```sh
npm run check
npm test
npm run build
```

Start the app with the same test password that the browser script will use:

```sh
DATA_DIR=/tmp/fourfold-browser ADMIN_PASSWORD=browser-test-password ADMIN_SECRET=browser-test-secret npm start
```

In another terminal, run:

```sh
ADMIN_PASSWORD=browser-test-password npm run test:browser
```

The browser check uses a local Chrome installation. Set `CHROME_PATH` when Chrome is not in a standard location. It tests a synthetic camera, voice and manual triggers, both strip layouts, sticker placement, QR downloads, the upload-size limit, organizer login, gallery sharing, and mobile layout. It does not certify physical cameras or a Raspberry Pi.

## Read the design

- [Feature research and product decisions](docs/research.md).
- [Architecture and design tradeoffs](docs/design.md).
- [Interface contract](docs/implementation-contract.md).
- [Verification record](docs/verification.md).

Printing, offline phone pickup, and production kiosk operation are deferred. Local guests' files are kept in `.data` by default and excluded from Git. Pickup links grant access to anyone who has the link, and expire after seven days. Downloaded copies are outside the server's retention policy.
