# Photo booth research and MVP decisions

The prototype adapts a Korean four-cut booth for free, self-service event use. It targets an investor demonstration on a browser-capable computer or tablet. Physical printing and offline phone pickup are later hardware work.

## What established booths provide

Traditional booths automate a short private portrait session and deliver a physical keepsake. Four portraits in a narrow strip are a familiar format, but shot counts and layouts vary. Modern booths extend this into event branding, digital pickup, and image effects. [Photo booth overview](https://en.wikipedia.org/wiki/Photo_booth)

A commercial Hollywood Photos manual documents an attract screen, camera alignment, a countdown for each exposure, multiple poses, print processing, and event-specific template artwork. Its example uses six poses rather than four. [Hollywood Photos event manual](https://www.smartind.com/userdocs/documents/hollywoodphotos-eventmode.pdf)

Korean booth workflows vary by machine. Choosing the frame or layout before shooting is common. Guests then select their photos and apply available edits. [Korean booth walkthrough](https://oomphyedit.com/korean-photo-booth-guide-photoism-life4cuts/)

An observed Life4Cuts session includes eight captures, photo selection, filters, and QR pickup of digital files. This supports the eight-to-four interaction selected for this prototype; it does not establish a universal rule for every booth. [Life4Cuts walkthrough](https://travel.yam.com/article/131502)

## Feature inventory

This inventory covers the main guest and operator functions. Individual products differ.

| Area | Established booth behavior | Fourfold MVP decision |
| --- | --- | --- |
| Attraction | Welcome screen, sample strips, event branding | Branded welcome with original Korean-style frame samples |
| Entry | Payment or free event sessions | Free sessions; no payment flow |
| Preparation | Mirror/live preview, seating, props, lighting | Browser preview and preparation step; physical props and lighting remain venue choices |
| Capture | Repeated countdowns, shutter feedback, pose changes | Eight ready prompts; optional voice shutter takes a photo immediately, while the manual mode keeps a configurable countdown |
| Camera | Integrated camera or supported connected device | Built-in and USB cameras visible to the browser |
| Photo selection | Automatic strip or choose favorites | Choose four of eight in strip order |
| Effects | Color, monochrome, decorative frames | Color treatments, original themed frames, and emoji stickers; no face reshaping |
| Review | Confirm result; some digital booths allow retakes | Review and restart capture before delivery |
| Layout | Narrow strip, grid, event template | Two matching four-cut strips by default, or two different strips using all eight photos |
| Delivery | Prints, extra copies, digital files | QR-stamped paired JPEG strips and eight JPEG originals through a private QR link |
| Sharing | QR, email, social sharing in modern booths | No account or email; link works for seven days |
| Turnover | Return to welcome for next guest | Explicit next guest action and an inactivity warning/reset |
| Privacy | Curtain and session separation | Clear booth state between guests; opaque links and expiring server files |
| Operator setup | Event artwork, cameras, print settings | Camera, countdown, event name, and deployment configuration |
| Printer health | Paper, ink/media, jams, queue handling | Deferred; later failures alert operator and show “Digital only for now” |
| Offline use | Local capture and physical output | Capture/local strip saving remain available; offline phone transfer deferred |
| Other formats | Passport, GIF/video, green screen | Deferred to keep the demo focused |

## Confirmed product choices

The user chose unattended event guests, free sessions, Korean four-cut styling, eight shots followed by four selected favorites, and internet-based digital pickup for the MVP. Both the final strip and all eight originals are downloadable. Pickup has no sign-in, and files expire after seven days. A temporary visual identity is sufficient because another designer will refine it later.

Guests can choose two matching copies or use the four unselected photos for the second strip. Sticker placements repeat on both strips and are part of the downloaded image. Voice capture is optional. It accepts a spoken ready phrase or the on-screen button, with no countdown while voice mode is on.

Both physical prints and offline phone pickup remain future requirements. Guests review before printing. If printing fails, the intended behavior is to alert the operator, warn arriving guests, and continue digitally. No copy-count policy was finalized.

## Device constraints

Browser camera enumeration and capture require a secure context such as HTTPS or localhost, plus camera permission. A connected camera must be exposed through the browser's media APIs. “Any connected camera” cannot safely mean every DSLR, network camera, or Pi camera module without a hardware-specific integration. [MDN camera capture](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia), [MDN device enumeration](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/enumerateDevices)

Raspberry Pi documents Chromium kiosk operation on Raspberry Pi OS. That makes a local web app a plausible path to a dedicated booth, but the actual camera, image processing, touchscreen, and printer still require hardware acceptance. No Pi performance claim has been measured for this prototype. [Raspberry Pi kiosk guide](https://www.raspberrypi.com/tutorials/how-to-use-a-raspberry-pi-in-kiosk-mode/)
