import http from 'node:http';
import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve, join, dirname } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { createFileBackend, createBoothStorage } from './storage.mjs';
import { STATIC_ASSETS } from './site-assets.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_BODY = 24 * 1024 * 1024;
const TOKEN = /^[a-f0-9]{64}$/;
const PORTFOLIO_ORIGIN = 'https://royh02.github.io';
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function publicOrigin(value) {
  if (!value) return null;
  let url;
  try { url = new URL(value); } catch { throw new Error('PUBLIC_URL must be an http(s) origin.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('PUBLIC_URL must be an http(s) origin without a path, credentials, query, or fragment.');
  }
  return url.origin;
}

function json(status, value, headers) {
  return new Response(JSON.stringify(value), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });
}

async function readJson(request, maxBodyBytes) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new HttpError(415, 'Send this session as application/json.');
  }
  if (Number(request.headers.get('content-length')) > maxBodyBytes) {
    throw new HttpError(413, 'This session is too large. Please use smaller photos and try again.');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, 'The session data is not valid JSON.');
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBodyBytes) {
      await reader.cancel();
      throw new HttpError(413, 'This session is too large. Please use smaller photos and try again.');
    }
    chunks.push(Buffer.from(value));
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new HttpError(400, 'The session data is not valid JSON.'); }
}

function imageBytes(value, format) {
  const prefix = `data:image/${format};base64,`;
  if (typeof value !== 'string' || !value.startsWith(prefix)) {
    throw new HttpError(400, `Expected a ${format.toUpperCase()} image.`);
  }
  const encoded = value.slice(prefix.length);
  if (!encoded || encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    throw new HttpError(400, 'An image has invalid base64 data.');
  }
  const bytes = Buffer.from(encoded, 'base64');
  const png = format === 'png';
  const valid = png
    ? bytes.length >= 33 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      && bytes.subarray(12, 16).toString('ascii') === 'IHDR' && bytes.readUInt32BE(16) > 0 && bytes.readUInt32BE(20) > 0
    : bytes.length >= 4 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
      && bytes.at(-2) === 255 && bytes.at(-1) === 217;
  if (!valid) throw new HttpError(400, `An image is not a valid ${format.toUpperCase()} file.`);
  return bytes;
}

function parseSession(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'A session object is required.');
  if (body.id !== undefined && (typeof body.id !== 'string' || !TOKEN.test(body.id))) throw new HttpError(400, 'The session ID is not valid.');
  if (!Array.isArray(body.photos) || body.photos.length !== 8) throw new HttpError(400, 'A session must contain exactly eight photos.');
  if (typeof body.eventName !== 'string' || body.eventName.length > 80) throw new HttpError(400, 'The event name must be at most 80 characters.');
  const stripFormat = typeof body.strip === 'string' && body.strip.startsWith('data:image/jpeg;base64,') ? 'jpeg' : 'png';
  return {
    id: body.id || null,
    strip: imageBytes(body.strip, stripFormat),
    stripExtension: stripFormat === 'jpeg' ? 'jpg' : 'png',
    photos: body.photos.map(photo => imageBytes(photo, 'jpeg')),
    eventName: body.eventName.trim(),
    shareToGallery: body.shareToGallery === true,
  };
}

export async function createBoothHandler({ dataDir = resolve(ROOT, '.data'), assetDir = ROOT, storage = null, publicUrl = null, adminPassword = process.env.ADMIN_PASSWORD, adminSecret = process.env.ADMIN_SECRET, now = Date.now, maxBodyBytes = MAX_BODY, startupCleanup = true, getPort = () => 4173 } = {}) {
  const origin = publicOrigin(publicUrl);
  const boothStorage = storage || createBoothStorage(createFileBackend(dataDir), { now });
  if (!storage) await mkdir(dataDir, { recursive: true, mode: 0o700 });
  await boothStorage.initialize?.();

  const cleanupExpired = () => boothStorage.cleanupExpired();
  if (startupCleanup) await cleanupExpired();

  async function getSession(id) {
    if (!TOKEN.test(id)) throw new HttpError(404, 'This photo link was not found.');
    const metadata = await boothStorage.getSession(id);
    if (!metadata) throw new HttpError(404, 'This photo link was not found or has expired.');
    if (metadata.ready === false) throw new HttpError(404, 'This photo link was not found or has expired.');
    if (!Number.isFinite(Date.parse(metadata.expiresAt))) throw new HttpError(500, 'This session could not be read.');
    if (Date.parse(metadata.expiresAt) <= now()) {
      await boothStorage.deleteSession(id);
      throw new HttpError(410, 'This photo link has expired. Photos are available for seven days.');
    }
    return metadata;
  }

  function adminCookie(value) {
    return createHmac('sha256', adminSecret).update(value).digest('hex');
  }

  function isAdmin(request) {
    if (!adminPassword || !adminSecret) return false;
    const cookie = request.headers.get('cookie')?.split(';').map(value => value.trim()).find(value => value.startsWith('fourfold_admin='))?.slice('fourfold_admin='.length);
    if (!cookie) return false;
    const [expires, signature] = cookie.split('.');
    if (!/^\d+$/.test(expires || '') || Number(expires) < now() || !/^[a-f0-9]{64}$/.test(signature || '')) return false;
    const expected = Buffer.from(adminCookie(expires));
    const received = Buffer.from(signature);
    return expected.length === received.length && timingSafeEqual(expected, received);
  }

  async function handleRequest(request) {
    const headers = {
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
    };
    const requestOrigin = request.headers.get('origin');
    const corsOrigins = [origin, PORTFOLIO_ORIGIN].filter(Boolean);
    const checkBoothOrigin = () => {
      const port = getPort();
      const allowedOrigins = [...corsOrigins, `http://localhost:${port}`, `http://127.0.0.1:${port}`, `http://[::1]:${port}`];
      if ((requestOrigin && !allowedOrigins.includes(requestOrigin)) || (!requestOrigin && request.headers.get('sec-fetch-site') === 'cross-site')) {
        throw new HttpError(403, 'Open the booth on its own website to save photos.');
      }
      return port;
    };
    if (requestOrigin && corsOrigins.includes(requestOrigin)) {
      headers['Access-Control-Allow-Origin'] = requestOrigin;
      headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
      headers['Access-Control-Allow-Headers'] = 'Content-Type';
      headers.Vary = 'Origin';
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: corsOrigins.includes(requestOrigin) ? 204 : 403, headers });
    try {
      const url = new URL(request.url);
      if (request.method === 'POST' && url.pathname === '/api/admin/login') {
        if (!adminPassword || !adminSecret) throw new HttpError(503, 'Organizer gallery is not configured. Set ADMIN_PASSWORD and ADMIN_SECRET.');
        const body = await readJson(request, maxBodyBytes);
        if (typeof body.password !== 'string' || Buffer.byteLength(body.password) > 256) throw new HttpError(400, 'Enter the organizer password.');
        const expected = Buffer.from(adminPassword);
        const received = Buffer.from(body.password);
        if (expected.length !== received.length || !timingSafeEqual(expected, received)) throw new HttpError(401, 'That password did not match.');
        const expires = String(now() + 7 * 24 * 60 * 60 * 1000);
        return json(200, { ok: true }, { ...headers, 'Set-Cookie': `fourfold_admin=${expires}.${adminCookie(expires)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${origin?.startsWith('https:') ? '; Secure' : ''}` });
      }
      if (url.pathname.startsWith('/api/admin/')) {
        if (!isAdmin(request)) throw new HttpError(401, 'Organizer sign-in required.');
        if (request.method !== 'GET') throw new HttpError(405, 'This method is not supported.');
        if (url.pathname === '/api/admin/telemetry') {
          return json(200, await boothStorage.getTelemetry(), headers);
        }
        if (url.pathname === '/api/admin/gallery') {
          const entries = await boothStorage.listSharedSessions();
          const gallery = entries.map(metadata => ({ id: metadata.id, eventName: metadata.eventName, expiresAt: metadata.expiresAt, stripUrl: `/media/${metadata.id}/strip.${metadata.stripExtension || 'png'}` }));
          return json(200, gallery, headers);
        }
      }
      if (request.method === 'POST' && url.pathname === '/api/session-link') {
        const port = checkBoothOrigin();
        await readJson(request, 1024);
        const id = randomBytes(32).toString('hex');
        const shareUrl = `${origin || `http://localhost:${port}`}/s/${id}`;
        const qrDataUrl = await QRCode.toDataURL(shareUrl, { width: 384, margin: 3, errorCorrectionLevel: 'M' });
        return json(201, { id, url: shareUrl, qrDataUrl }, headers);
      }
      if (request.method === 'POST' && url.pathname === '/api/sessions') {
        const port = checkBoothOrigin();
        const session = parseSession(await readJson(request, maxBodyBytes));
        const id = session.id || randomBytes(32).toString('hex');
        delete session.id;
        if (await boothStorage.getSession(id)) throw new HttpError(409, 'This photo session already exists. Start again to create a new link.');
        const expiresAt = new Date(now() + RETENTION_MS).toISOString();
        const shareUrl = `${origin || `http://localhost:${port}`}/s/${id}`;
        const qrDataUrl = await QRCode.toDataURL(shareUrl, { width: 384, margin: 3, errorCorrectionLevel: 'M' });
        await boothStorage.saveSession(id, session, expiresAt);
        await boothStorage.recordEvent('session_saved', { shared: session.shareToGallery });
        return json(201, { id, url: shareUrl, expiresAt, qrDataUrl }, headers);
      }
      if (request.method === 'POST' && url.pathname === '/api/telemetry/capture') {
        const body = await readJson(request, maxBodyBytes);
        if (body.event !== 'completed') throw new HttpError(400, 'Unsupported telemetry event.');
        await boothStorage.recordEvent('capture_completed');
        return new Response(null, { status: 204, headers });
      }
      if (!['GET', 'HEAD'].includes(request.method)) throw new HttpError(405, 'This method is not supported.');
      if (url.pathname === '/api/config') {
        return json(200, { publicUrl: origin, retentionDays: 7, galleryEnabled: Boolean(adminPassword && adminSecret) }, headers);
      }
      const metadataMatch = url.pathname.match(/^\/api\/sessions\/([a-f0-9]{64})$/);
      if (metadataMatch) {
        const metadata = await getSession(metadataMatch[1]);
        return json(200, {
          ...metadata,
          stripUrl: `/media/${metadata.id}/strip.${metadata.stripExtension || 'png'}`,
          photoUrls: Array.from({ length: 8 }, (_, index) => `/media/${metadata.id}/photo-${index + 1}.jpg`),
        }, headers);
      }
      const mediaMatch = url.pathname.match(/^\/media\/([a-f0-9]{64})\/(strip\.(?:png|jpg)|photo-[1-8]\.jpg)$/);
      if (mediaMatch) {
        const [, id, filename] = mediaMatch;
        await getSession(id);
        const body = await boothStorage.getMedia(id, filename);
        if (!body) throw new HttpError(404, 'This photo was not found or has expired.');
        if (url.searchParams.get('download') === '1') headers['Content-Disposition'] = `attachment; filename="fourfold-${filename}"`;
        headers['Content-Type'] = filename.endsWith('.png') ? 'image/png' : 'image/jpeg';
        return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers });
      }
      const asset = /^\/s\/[a-f0-9]{64}$/.test(url.pathname) ? ['share.html', 'text/html; charset=utf-8'] : STATIC_ASSETS.get(url.pathname);
      if (!asset) throw new HttpError(404, 'This page was not found.');
      const [filename, contentType] = asset;
      const body = await readFile(join(assetDir, filename));
      headers['Content-Type'] = contentType;
      return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers });
    } catch (error) {
      if (!(error instanceof HttpError)) console.error('Fourfold request failed:', error.code || error.name);
      return json(error.status || 500, { error: error instanceof HttpError ? error.message : 'The booth could not save or load these photos. Please try again.' }, headers);
    }
  }
  return { handleRequest, cleanupExpired };
}

export async function createBoothServer(options = {}) {
  let server;
  const { handleRequest, cleanupExpired } = await createBoothHandler({ ...options, getPort: () => server?.address()?.port || 4173 });
  server = http.createServer(async (incoming, outgoing) => {
    try {
      const method = incoming.method || 'GET';
      const init = { method, headers: incoming.headers };
      if (!['GET', 'HEAD'].includes(method)) {
        init.body = Readable.toWeb(incoming);
        init.duplex = 'half';
      }
      const request = new Request(new URL(incoming.url, `http://${incoming.headers.host || 'localhost'}`), init);
      const result = await handleRequest(request);
      outgoing.writeHead(result.status, Object.fromEntries(result.headers));
      outgoing.end(method === 'HEAD' ? undefined : Buffer.from(await result.arrayBuffer()));
    } catch (error) {
      console.error('Fourfold request failed:', error.code || error.name);
      outgoing.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store' });
      outgoing.end(JSON.stringify({ error: 'The booth could not save or load these photos. Please try again.' }));
    }
  });
  server.requestTimeout = 60_000;
  const cleanupIntervalMs = options.cleanupIntervalMs ?? 60_000;
  const cleanupTimer = cleanupIntervalMs > 0 ? setInterval(() => cleanupExpired().catch(() => console.error('Photo expiry cleanup failed.')), cleanupIntervalMs) : null;
  cleanupTimer?.unref();
  if (cleanupTimer) server.on('close', () => clearInterval(cleanupTimer));
  return { server, cleanupExpired };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer between 1 and 65535.');
  const host = process.env.HOST || '127.0.0.1';
  const { server } = await createBoothServer({ dataDir: resolve(process.env.DATA_DIR || join(ROOT, '.data')), publicUrl: process.env.PUBLIC_URL });
  server.listen(port, host, () => {
    console.log(`Fourfold is running at http://${host}:${port}`);
    console.log(process.env.PUBLIC_URL ? `Phone pickup uses ${publicOrigin(process.env.PUBLIC_URL)}.` : 'Phone pickup is local-only until PUBLIC_URL is configured on a reachable host.');
  });
}
