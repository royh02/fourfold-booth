import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
if (!process.env.ADMIN_PASSWORD) throw new Error('Set ADMIN_PASSWORD to the organizer password used by the test server.');
const baseUrl = process.env.BASE_URL || 'http://127.0.0.1:4173';
const shareToGallery = process.env.SHARE_TO_GALLERY !== 'false';
await mkdir('artifacts', { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const failures = [];
page.on('response', response => { if (response.status() >= 400) failures.push(`${response.status()} ${new URL(response.url()).pathname}`); });
page.on('pageerror', error => failures.push(error.message));
await page.goto(baseUrl, { waitUntil: 'networkidle' });
await page.screenshot({ path: 'artifacts/desktop.png', fullPage: true });
const config = await (await page.request.get(`${baseUrl}/api/config`)).json();
const baselineAdmin = await browser.newPage();
await baselineAdmin.goto(`${baseUrl}/admin.html`, { waitUntil: 'domcontentloaded' });
await baselineAdmin.locator('#admin-password').fill(process.env.ADMIN_PASSWORD);
await baselineAdmin.locator('#login-form button').click();
await baselineAdmin.waitForSelector('#admin-dashboard:not([hidden])');
const baselineGalleryCount = await baselineAdmin.locator('#gallery .admin-photo').count();
const baselineTelemetry = (await baselineAdmin.locator('#telemetry article strong').allTextContents()).map(Number);
await baselineAdmin.close();
const frameCount = await page.locator('#frame-options button').count();
assert.equal(frameCount, 8);
const canvasPNG = selector => page.locator(selector).evaluate(canvas => canvas.toDataURL());
const canvasJPEG = selector => page.locator(selector).evaluate(canvas => canvas.toDataURL('image/jpeg', .92));
const canvasHalfJPEG = (selector, side) => page.locator(selector).evaluate((sheet, index) => {
  const half = document.createElement('canvas'); half.width = sheet.width / 2; half.height = sheet.height;
  half.getContext('2d').drawImage(sheet, index * half.width, 0, half.width, half.height, 0, 0, half.width, half.height);
  return half.toDataURL('image/jpeg', .92);
}, side);
const decodedImageDifference = (first, second) => page.evaluate(async ([firstUrl, secondUrl]) => {
  const pixels = async url => {
    const image = new Image(); image.src = url; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
    return { size: [canvas.width, canvas.height], data: context.getImageData(0, 0, canvas.width, canvas.height).data };
  };
  const a = await pixels(firstUrl); const b = await pixels(secondUrl);
  if (String(a.size) !== String(b.size)) return { size: a.size, match: false, changedFraction: 1, meanChannelDelta: 255 };
  let changed = 0; let totalDelta = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const delta = Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]);
    totalDelta += delta;
    if (delta > 30) changed++;
  }
  const pixelCount = a.data.length / 4;
  return { size: a.size, match: true, changedFraction: changed / pixelCount, meanChannelDelta: totalDelta / (pixelCount * 3) };
}, [`data:image/jpeg;base64,${first.toString('base64')}`, `data:image/jpeg;base64,${second.toString('base64')}`]);
const initialSample = await canvasPNG('#sample-front');
await page.getByRole('button', { name: 'Night Orbit', exact: true }).click();
assert.notEqual(await canvasPNG('#sample-front'), initialSample, 'frame changes the welcome sample');
const checkWidth = async width => {
  await page.setViewportSize({ width, height: width > 760 ? 1000 : 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'horizontal overflow at ' + width);
};
await checkWidth(320);
await page.screenshot({ path: 'artifacts/frame-mobile.png', fullPage: true });
await checkWidth(1440);
const before = await page.locator('#camera-screen').isVisible();
await page.locator('#frame-continue').click();
const advances = !before && await page.locator('#camera-screen').isVisible();
if (!advances) failures.push('Start button does not advance to camera preparation.');
assert.equal(await page.locator('#start-capture').isEnabled(), true, 'the camera screen has an active start control');
await page.setViewportSize({ width: 390, height: 844 });
assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'camera preparation fits on mobile');
await page.screenshot({ path: 'artifacts/camera-ready-390.png', fullPage: true });
await page.locator('#try-demo').click();
await page.locator('#ready-shot').click();
await page.waitForFunction(() => document.querySelector('#countdown').textContent === '3');
const countdownFontSize = Number.parseFloat(await page.locator('#countdown').evaluate(element => getComputedStyle(element).fontSize));
assert.ok(countdownFontSize >= 54, 'mobile countdown uses a legible number size');
await page.screenshot({ path: 'artifacts/countdown-390.png', fullPage: true });
await page.locator('#cancel-capture').click();
assert.equal(await page.locator('#countdown').textContent(), '');
assert.equal(await page.locator('#pose-prompt').isVisible(), false);
await page.setViewportSize({ width: 1440, height: 1000 });
await page.locator('#voice-capture').check();
await page.evaluate(() => {
  window.SpeechRecognition = class {
    start() { window.testRecognition = this; this.onstart?.(); }
    abort() { this.aborted = true; this.onend?.(); }
    speak(transcript) {
      const result = Object.assign([{ transcript }], { isFinal: true });
      this.onresult?.({ resultIndex: this.results?.length || 0, results: this.results = [...(this.results || []), result] });
    }
  };
});
await page.locator('#try-demo').click();
await page.locator('#ready-shot').waitFor();
await page.evaluate(() => { window.cancelledRecognition = window.testRecognition; });
await page.locator('#cancel-capture').click();
assert.equal(await page.evaluate(() => window.cancelledRecognition.aborted), true);
assert.equal(await page.locator('#pose-prompt').isVisible(), false);

const cameraSourceAspect = await page.evaluate(() => {
  const source = document.createElement('canvas');
  source.width = 640; source.height = 360;
  const context = source.getContext('2d');
  const paint = index => {
    if (index) {
      const image = context.createImageData(source.width, source.height);
      let seed = index * 27183 + 101;
      for (let offset = 0; offset < image.data.length; offset += 4) {
        seed = seed * 48271 % 2147483647;
        image.data[offset] = seed >>> 16 & 255;
        image.data[offset + 1] = seed >>> 8 & 255;
        image.data[offset + 2] = seed & 255;
        image.data[offset + 3] = 255;
      }
      context.putImageData(image, 0, 0);
      context.fillStyle = `hsl(${index * 43} 70% 70%)`;
      context.fillRect(112, 8, 48, 40);
    } else {
      context.fillStyle = '#fff'; context.fillRect(0, 0, source.width, source.height);
      context.fillStyle = '#111'; context.beginPath(); context.arc(320, 180, 78, 0, Math.PI * 2); context.fill();
    }
  };
  paint(0);
  const stream = source.captureStream(30);
  Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: async () => stream, configurable: true });
  window.testCameraStream = stream;
  window.paintNextPhoto = index => new Promise(resolve => {
    const video = document.querySelector('#video');
    const presentFrame = () => { paint(index); stream.getVideoTracks()[0].requestFrame(); };
    video.requestVideoFrameCallback(() => {
      video.requestVideoFrameCallback(resolve);
      requestAnimationFrame(presentFrame);
    });
    presentFrame();
  });
  return source.width / source.height;
});
assert.equal(cameraSourceAspect, 16 / 9);
await page.locator('#enable-camera').click();
await page.locator('#ready-shot').waitFor();
await page.evaluate(() => {
  window.cancelledRecognition.speak('ready');
  window.testRecognition.speak('not ready');
  window.countdownSeen = false;
  new MutationObserver(() => {
    if (document.querySelector('#countdown').textContent) window.countdownSeen = true;
  }).observe(document.querySelector('#countdown'), { childList: true });
});
assert.equal(await page.locator('#ready-label').textContent(), 'Photo 1 of 8');
const captureEvent = page.waitForResponse(response => new URL(response.url()).pathname === '/api/telemetry/capture');
for (let index = 0; index < 8; index++) {
  await page.waitForFunction(n => document.querySelector('#ready-label').textContent === `Photo ${n + 1} of 8`, index);
  if (index) await page.evaluate(i => window.paintNextPhoto(i), index);
  if (index % 2) await page.locator('#ready-shot').click();
  else await page.evaluate(i => window.testRecognition.speak(['Cheese!', 'Ready.', 'Kimchi', 'I’m ready'][i / 2]), index);
}
await captureEvent;
assert.equal(await page.evaluate(() => window.countdownSeen), false, 'voice and tap both skip the timer in voice mode');
await page.waitForSelector('#select-screen:not([hidden])', { timeout: 30000 });
const shotCount = await page.locator('#photo-grid img').count();
if (shotCount !== 8) failures.push(`Expected 8 captured photos, found ${shotCount}.`);
const capturedPhotoShape = await page.locator('#photo-grid img').first().evaluate(async image => {
  await image.decode();
  const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const centerX = Math.floor(canvas.width / 2), centerY = Math.floor(canvas.height / 2);
  let left = canvas.width, right = 0, top = canvas.height, bottom = 0;
  for (let x = 0; x < canvas.width; x++) if (pixels[(centerY * canvas.width + x) * 4] < 40) { left = Math.min(left, x); right = Math.max(right, x); }
  for (let y = 0; y < canvas.height; y++) if (pixels[(y * canvas.width + centerX) * 4] < 40) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
  const box = image.getBoundingClientRect();
  return { width: canvas.width, height: canvas.height, horizontalShape: right - left, verticalShape: bottom - top, displayedAspect: box.width / box.height };
});
assert.equal(capturedPhotoShape.width / capturedPhotoShape.height, 4 / 3, 'camera captures use a 4:3 photo canvas');
assert.ok(Math.abs(capturedPhotoShape.horizontalShape - capturedPhotoShape.verticalShape) <= 3, 'wide camera input is cropped instead of stretched');
await page.setViewportSize({ width: 390, height: 844 });
assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'photo selection fits on mobile');
await page.screenshot({ path: 'artifacts/selection-390.png' });
await page.setViewportSize({ width: 1440, height: 1000 });
const selectedIndices = [6, 1, 4, 0];
for (const index of selectedIndices) await page.locator('#photo-grid button').nth(index).click();
await page.locator('#select-continue').click();
const filterCount = await page.locator('#filter-options button').count();
assert.equal(filterCount, 16);
assert.equal(await page.locator('#color-name').textContent(), 'Night Orbit');
const matchingHalves = () => page.locator('#strip-preview').evaluate(canvas => {
  const ctx = canvas.getContext('2d');
  const half = canvas.width / 2;
  const left = ctx.getImageData(0, 0, half, canvas.height).data;
  const right = ctx.getImageData(half, 0, half, canvas.height).data;
  return left.every((value, index) => value === right[index]);
});
const stickerChangeCounts = dataUrl => page.locator('#strip-preview').evaluate(async (canvas, beforeUrl) => {
  const beforeImage = new Image(); beforeImage.src = beforeUrl; await beforeImage.decode();
  const beforeCanvas = document.createElement('canvas'); beforeCanvas.width = canvas.width; beforeCanvas.height = canvas.height;
  beforeCanvas.getContext('2d').drawImage(beforeImage, 0, 0);
  const before = beforeCanvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  const after = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  return [0, 600].map(offset => {
    let changes = 0;
    for (let y = 95; y < 220; y++) for (let x = 28 + offset; x < 148 + offset; x++) {
      const pixel = (y * canvas.width + x) * 4;
      if (before[pixel] !== after[pixel] || before[pixel + 1] !== after[pixel + 1] || before[pixel + 2] !== after[pixel + 2]) changes++;
    }
    return changes;
  });
}, dataUrl);
assert.equal(await matchingHalves(), true, 'matching sheets have identical pixels in each half');
await page.getByRole('button', { name: 'Sparkles' }).click();
const preview = page.locator('#strip-preview');
const stampSticker = () => preview.click({ position: { x: 25, y: 45 } });
const beforeSticker = await canvasPNG('#strip-preview');
await stampSticker();
assert.notEqual(await canvasPNG('#strip-preview'), beforeSticker, 'a placed sparkle changes the exported image');
assert.equal(await matchingHalves(), true, 'a sticker appears on both copies');
await page.getByRole('button', { name: 'Undo sticker' }).click();
assert.equal(await canvasPNG('#strip-preview'), beforeSticker, 'undo restores both copies');
await page.locator('[data-layout="all-eight"]').click();
const sheetContents = await page.evaluate(async () => {
  const canvas = document.querySelector('#strip-preview');
  const sheet = canvas.getContext('2d');
  const pixel = (ctx, x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data);
  const originals = await Promise.all(Array.from(document.querySelectorAll('#photo-grid img'), async image => {
    await image.decode();
    const sample = document.createElement('canvas');
    const ctx = sample.getContext('2d');
    ctx.drawImage(image, 0, 0);
    return pixel(ctx, 70, 20);
  }));
  const side = offset => [0, 1, 2, 3].map(i => pixel(sheet, offset + 120, 100 + i * 399));
  return { originals, left: side(0), right: side(600), size: [canvas.width, canvas.height] };
});
assert.deepEqual(sheetContents.size, [1200, 1800]);
assert.equal(new Set(sheetContents.originals.map(String)).size, 8, 'camera produced eight distinct shots');
assert.deepEqual(sheetContents.left, selectedIndices.map(i => sheetContents.originals[i]), 'left strip follows tap order');
assert.deepEqual(sheetContents.right, [2, 3, 5, 7].map(i => sheetContents.originals[i]), 'right strip uses all remaining shots');
const orbitStrip = await canvasPNG('#strip-preview');
await page.getByRole('button', { name: 'Change frame' }).click();
await page.locator('#color-options').getByRole('button', { name: 'Jeju Citrus' }).click();
assert.equal(await page.getByRole('button', { name: 'Change frame' }).getAttribute('aria-expanded'), 'false');
const originalStrip = await canvasPNG('#strip-preview');
assert.notEqual(originalStrip, orbitStrip, 'new frame changes the strip');
await page.getByRole('button', { name: 'Mono', exact: true }).click();
assert.equal(await page.locator('#filter-options button').count(), 4);
assert.equal(await page.locator('#filter-name').textContent(), 'Noir', 'a category selects its first matching look when needed');
const noir = page.getByRole('button', { name: 'Noir', exact: true });
assert.equal(await noir.getAttribute('aria-pressed'), 'true');
const silver = page.getByRole('button', { name: 'Silver', exact: true });
await silver.click();
assert.equal(await silver.getAttribute('aria-pressed'), 'true');
await noir.click();
const fullStrength = await canvasPNG('#strip-preview');
assert.notEqual(fullStrength, originalStrip, 'filter changes the actual strip');
const slider = page.getByRole('slider', { name: 'Strength' });
await slider.focus();
await slider.press('Home');
assert.equal(await canvasPNG('#strip-preview'), originalStrip, 'zero strength restores original pixels');
await slider.press('End');
assert.equal(await canvasPNG('#strip-preview'), fullStrength, 'restored strength reproduces full effect');
await slider.press('ArrowLeft');
assert.notEqual(await canvasPNG('#strip-preview'), fullStrength, 'intermediate strength affects pixels');
await page.getByRole('button', { name: 'All', exact: true }).click();
for (const width of [320, 390, 1440]) {
  await checkWidth(width);
  const box = await preview.boundingBox();
  assert.ok(Math.abs(box.width / box.height - 2 / 3) < .005, 'paired preview fits without stretching at ' + width);
  if (width <= 760) {
    const canvasBox = await preview.boundingBox();
    const captionBox = await page.locator('.style-preview figcaption').boundingBox();
    assert.ok(canvasBox.y + canvasBox.height <= captionBox.y, 'mobile preview caption stays below the paired image');
    const stickerBox = await page.locator('#sticker-options').boundingBox();
    const organizerBox = await page.locator('.organizer-link').boundingBox();
    assert.ok(organizerBox.y >= stickerBox.y + stickerBox.height, 'mobile organizer link stays clear of sticker controls');
  }
  if (width !== 320) await page.screenshot({ path: 'artifacts/style-' + width + '.png', fullPage: true });
}
const undecorated = await canvasPNG('#strip-preview');
await stampSticker();
assert.notEqual(await canvasPNG('#strip-preview'), undecorated);
assert.ok((await stickerChangeCounts(undecorated)).every(changes => changes > 0), 'all-eight stickers appear on both strips');
await page.getByRole('button', { name: 'Clear stickers' }).click();
assert.equal(await canvasPNG('#strip-preview'), undecorated);
await stampSticker();
const finishedStrip = Buffer.from((await canvasJPEG('#strip-preview')).split(',')[1], 'base64');
const downloadEvent = page.waitForEvent('download');
await page.locator('#save-local').click();
const localStrip = await downloadEvent;
assert.equal(localStrip.suggestedFilename(), 'fourfold-preview.jpg');
assert.ok((await readFile(await localStrip.path())).equals(finishedStrip), 'download matches preview');
const styleHalfDownloads = [];
for (const [side, selector] of [[0, '#save-local-left'], [1, '#save-local-right']]) {
  const event = page.waitForEvent('download');
  await page.locator(selector).click();
  const download = await event;
  assert.equal(download.suggestedFilename(), `fourfold-preview-${side === 0 ? 'left' : 'right'}.jpg`);
  styleHalfDownloads.push(await readFile(await download.path()));
  assert.ok(styleHalfDownloads[side].equals(Buffer.from((await canvasHalfJPEG('#strip-preview', side)).split(',')[1], 'base64')));
}
assert.notDeepEqual(styleHalfDownloads[0], styleHalfDownloads[1], 'the all-eight layout saves distinct sides separately');

await page.locator('#gallery-consent').waitFor({ state: 'visible' });
if (shareToGallery) await page.locator('#share-gallery').check();
const pendingSessionLink = page.waitForResponse(response => new URL(response.url()).pathname === '/api/session-link');
const pendingUpload = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname === '/api/sessions');
await page.locator('#publish').click();
const sessionLinkResponse = await pendingSessionLink;
assert.equal(sessionLinkResponse.status(), 201);
const sessionLink = await sessionLinkResponse.json();
assert.match(sessionLink.id, /^[a-f0-9]{64}$/);
assert.ok(sessionLink.qrDataUrl.startsWith('data:image/png;base64,'));
const uploadRequest = await pendingUpload;
const uploadBytes = uploadRequest.postDataBuffer().length;
const uploadParts = JSON.parse(uploadRequest.postData());
const stripBase64Bytes = uploadParts.strip.length;
const photoBase64Bytes = uploadParts.photos.reduce((total, photo) => total + photo.length, 0);
assert.ok(uploadBytes < 5 * 1024 * 1024, `paired sheet and eight originals fit the production JSON limit: ${uploadBytes} bytes`);
assert.equal(uploadParts.strip.startsWith('data:image/jpeg;base64,'), true);
assert.equal(uploadParts.id, sessionLink.id, 'the QR and uploaded session use the same private ID');
const publishedStrip = Buffer.from(uploadParts.strip.split(',')[1], 'base64');
assert.notDeepEqual(publishedStrip, finishedStrip, 'the published strip includes the session QR');
const qrBadgeDifferences = await page.evaluate(async ({ stripDataUrl, qrDataUrl }) => {
  const load = async source => { const image = new Image(); image.src = source; await image.decode(); return image; };
  const [strip, qr] = await Promise.all([load(stripDataUrl), load(qrDataUrl)]);
  const sheet = document.createElement('canvas'); sheet.width = strip.naturalWidth; sheet.height = strip.naturalHeight;
  const sheetContext = sheet.getContext('2d'); sheetContext.drawImage(strip, 0, 0);
  const expected = document.createElement('canvas'); expected.width = expected.height = 152;
  const expectedContext = expected.getContext('2d'); expectedContext.fillStyle = '#fff'; expectedContext.fillRect(0, 0, 152, 152); expectedContext.drawImage(qr, 8, 8, 136, 136);
  const expectedPixels = expectedContext.getImageData(0, 0, 152, 152).data;
  return [0, 600].map(offset => {
    const pixels = sheetContext.getImageData(offset + 438, 1645, 152, 152).data;
    let delta = 0;
    for (let i = 0; i < pixels.length; i++) delta += Math.abs(pixels[i] - expectedPixels[i]);
    return delta / pixels.length;
  });
}, { stripDataUrl: uploadParts.strip, qrDataUrl: sessionLink.qrDataUrl });
assert.ok(qrBadgeDifferences.every(difference => difference < 5), 'both strip corners contain the pickup QR');
await page.waitForSelector('#pickup-screen:not([hidden])', { timeout: 20000 });
assert.equal(await page.locator('#qr-image').getAttribute('src'), sessionLink.qrDataUrl);
const pickupUrl = await page.locator('#pickup-link').getAttribute('href');
if (!pickupUrl) failures.push('Published session did not return a pickup URL.');
assert.equal(pickupUrl, sessionLink.url, 'the visible pickup link matches the QR embedded in the strip');
const pickupPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
await pickupPage.goto(pickupUrl);
await pickupPage.waitForSelector('#share-strip[src]');
await pickupPage.waitForFunction(() => Boolean(document.querySelector('#download-strip-left').onclick));
assert.equal(await pickupPage.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'QR downloads fit on mobile');
const individualDownloads = await pickupPage.locator('#share-photos a[download]').count();
if (individualDownloads !== 8) failures.push(`Expected 8 individual downloads, found ${individualDownloads}.`);
const sharePhotoCards = await pickupPage.locator('#share-photos .share-photo').count();
assert.equal(sharePhotoCards, 8, 'shared photos use the styled gallery cards');
const sharePhotoShape = await pickupPage.locator('#share-photos .share-photo img').first().evaluate(image => ({
  aspect: image.getBoundingClientRect().width / image.getBoundingClientRect().height,
  objectFit: getComputedStyle(image).objectFit,
}));
assert.ok(Math.abs(sharePhotoShape.aspect - 4 / 3) < .01, 'shared photos keep their 4:3 shape');
assert.equal(sharePhotoShape.objectFit, 'cover');
assert.equal(await pickupPage.locator('#share-strip').evaluate(image => image.parentElement.classList.contains('share-strip')), true, 'the strip uses its styled frame');
const stripDownload = await pickupPage.locator('#download-strip').getAttribute('href');
if (!stripDownload || (await pickupPage.request.get(new URL(stripDownload, pickupUrl).toString())).status() !== 200) failures.push('Strip download did not return an image.');
assert.equal(await pickupPage.locator('#download-strip').getAttribute('download'), 'fourfold-strips-together.jpg');
const stripResponse = await pickupPage.request.get(new URL(stripDownload, pickupUrl).toString());
assert.equal(stripResponse.headers()['content-type'], 'image/jpeg');
assert.ok((await stripResponse.body()).equals(publishedStrip), 'QR download matches the QR-stamped strip');
const pickupMatchesQR = await page.evaluate(async dataUrl => {
  const image = new Image(); image.src = dataUrl; await image.decode();
  const expected = document.createElement('canvas'); expected.width = image.naturalWidth; expected.height = image.naturalHeight;
  expected.getContext('2d').drawImage(image, 0, 0);
  const actualPixels = document.querySelector('#pickup-strip').getContext('2d').getImageData(0, 0, expected.width, expected.height).data;
  const expectedPixels = expected.getContext('2d').getImageData(0, 0, expected.width, expected.height).data;
  return actualPixels.every((value, index) => value === expectedPixels[index]);
}, uploadParts.strip);
assert.equal(pickupMatchesQR, true, 'pickup preview uses the exact published JPEG pixels');
const pickupDownloadEvent = page.waitForEvent('download');
await page.locator('#pickup-save').click();
const pickupDownload = await pickupDownloadEvent;
assert.equal(pickupDownload.suggestedFilename(), 'fourfold-strips-together.jpg');
assert.ok((await readFile(await pickupDownload.path())).equals(publishedStrip), 'pickup save matches the QR download');
const localHalfDownloads = [];
for (const [side, selector] of [[0, '#pickup-save-left'], [1, '#pickup-save-right']]) {
  const event = page.waitForEvent('download');
  await page.locator(selector).click();
  const download = await event;
  assert.equal(download.suggestedFilename(), `fourfold-strip-${side === 0 ? 'left' : 'right'}.jpg`);
  localHalfDownloads.push(await readFile(await download.path()));
}
assert.ok(localHalfDownloads.every(bytes => bytes.length > 0));
assert.notDeepEqual(localHalfDownloads[0], localHalfDownloads[1], 'the all-eight layout downloads distinct sides');
assert.ok(localHalfDownloads[0].equals(Buffer.from((await canvasHalfJPEG('#pickup-strip', 0)).split(',')[1], 'base64')));
assert.ok(localHalfDownloads[1].equals(Buffer.from((await canvasHalfJPEG('#pickup-strip', 1)).split(',')[1], 'base64')));
const qrHalfDifferences = [];
for (const [side, selector] of [[0, '#download-strip-left'], [1, '#download-strip-right']]) {
  const event = pickupPage.waitForEvent('download');
  await pickupPage.locator(selector).click();
  const download = await event;
  assert.equal(download.suggestedFilename(), `fourfold-strip-${side === 0 ? 'left' : 'right'}.jpg`);
  qrHalfDifferences.push(await decodedImageDifference(localHalfDownloads[side], await readFile(await download.path())));
}
assert.ok(qrHalfDifferences.every(result => result.match && result.size[0] === 600 && result.size[1] === 1800 && result.changedFraction < .01 && result.meanChannelDelta < 5), 'QR strip halves match local downloads by image pixels');
await pickupPage.close();
const adminPage = await browser.newPage();
await adminPage.goto(`${baseUrl}/admin.html`, { waitUntil: 'domcontentloaded' });
await adminPage.locator('#admin-password').waitFor();
await adminPage.locator('#admin-password').fill(process.env.ADMIN_PASSWORD);
await adminPage.locator('#login-form button').click();
await adminPage.waitForSelector('#admin-dashboard:not([hidden])');
const galleryCount = await adminPage.locator('#gallery .admin-photo').count();
const telemetry = await adminPage.locator('#telemetry article strong').allTextContents();
const expectedGalleryCount = baselineGalleryCount + Number(shareToGallery);
const expectedTelemetry = [baselineTelemetry[0] + 1, baselineTelemetry[1] + 1, baselineTelemetry[2] + Number(shareToGallery)];
if (galleryCount !== expectedGalleryCount) failures.push(`Expected ${expectedGalleryCount} opted-in strips in the organizer gallery, found ${galleryCount}.`);
if (telemetry.join(',') !== expectedTelemetry.join(',')) failures.push(`Expected telemetry counts ${expectedTelemetry.join(',')}, found ${telemetry.join(',')}.`);
await adminPage.close();
const legacyImages = await page.evaluate(() => {
  const png = document.createElement('canvas'); png.width = 2; png.height = 3;
  const pngContext = png.getContext('2d'); pngContext.fillStyle = '#ec9bb2'; pngContext.fillRect(0, 0, png.width, png.height);
  const jpg = document.createElement('canvas'); jpg.width = 2; jpg.height = 3;
  const jpgContext = jpg.getContext('2d'); jpgContext.fillStyle = '#7195af'; jpgContext.fillRect(0, 0, jpg.width, jpg.height);
  return { strip: png.toDataURL('image/png'), photo: jpg.toDataURL('image/jpeg') };
});
const legacyCreated = await page.request.post(`${baseUrl}/api/sessions`, {
  data: { strip: legacyImages.strip, photos: Array(8).fill(legacyImages.photo), eventName: 'Legacy PNG check' },
});
assert.equal(legacyCreated.status(), 201, 'the API still accepts old PNG strip uploads');
const legacySession = await legacyCreated.json();
const legacyMetadata = await (await page.request.get(`${baseUrl}/api/sessions/${legacySession.id}`)).json();
assert.ok(legacyMetadata.stripUrl.endsWith('/strip.png'), 'old strip metadata keeps its PNG URL');
const legacyStrip = await page.request.get(new URL(legacyMetadata.stripUrl, baseUrl).toString());
assert.equal(legacyStrip.headers()['content-type'], 'image/png');
assert.ok((await legacyStrip.body()).equals(Buffer.from(legacyImages.strip.split(',')[1], 'base64')));
const legacyShare = await browser.newPage();
await legacyShare.goto(legacySession.url);
await legacyShare.waitForFunction(() => document.querySelector('#download-strip').getAttribute('download') === 'fourfold-strip.png');
assert.equal(await legacyShare.locator('#download-strip').getAttribute('download'), 'fourfold-strip.png');
await legacyShare.locator('#download-strip-left').waitFor({ state: 'visible' });
assert.equal(await legacyShare.locator('#download-strip-right').isVisible(), false, 'legacy single-strip sessions do not show an empty right download');
await legacyShare.close();
await page.setViewportSize({ width: 390, height: 844 });
await page.screenshot({ path: 'artifacts/mobile.png', fullPage: true });
const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
if (overflow) failures.push('Mobile page overflows horizontally.');
const report = { title: await page.title(), advances, countdownFontSize, cameraSourceAspect, capturedPhotoShape, shotCount, frameCount, filterCount, uploadBytes, stripBase64Bytes, photoBase64Bytes, pickupUrl, individualDownloads, galleryCount, baselineGalleryCount, shareToGallery, telemetry, baselineTelemetry, legacyPngSession: true, mobileOverflow: overflow, config, failures };
await writeFile('artifacts/browser-report.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
process.exitCode = failures.length ? 1 : 0;
