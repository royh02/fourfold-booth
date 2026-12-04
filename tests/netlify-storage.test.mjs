import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoothServer } from '../server.mjs';
import { createBlobsBackend, createBoothStorage } from '../storage.mjs';

function pngDataUrl() {
  const bytes = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes);
  bytes.write('IHDR', 12, 'ascii'); bytes.writeUInt32BE(1, 16); bytes.writeUInt32BE(1, 20);
  return `data:image/png;base64,${bytes.toString('base64')}`;
}

function jpegDataUrl() {
  return `data:image/jpeg;base64,${Buffer.from([255, 216, 255, 0, 255, 217]).toString('base64')}`;
}

function memoryBlobStore() {
  const objects = new Map();
  const writes = [];
  return {
    writes,
    async get(key, { type = 'text' } = {}) {
      const value = objects.get(key);
      if (value === undefined) return null;
      if (type === 'arrayBuffer') return Uint8Array.from(value).buffer;
      if (type === 'json') return JSON.parse(value.toString());
      return value.toString();
    },
    async set(key, value) { writes.push(key); objects.set(key, Buffer.from(value)); },
    async list({ prefix = '' } = {}) { return { blobs: [...objects.keys()].filter(key => key.startsWith(prefix)).map(key => ({ key })) }; },
    async delete(key) { objects.delete(key); },
  };
}

test('Netlify blob storage keeps an opted-in session across a server restart and expires it', async () => {
  const blobStore = memoryBlobStore();
  let currentTime = Date.parse('2026-11-27T12:00:00Z');
  const storage = createBoothStorage(createBlobsBackend(blobStore), { now: () => currentTime });
  const start = async () => {
    const app = await createBoothServer({ storage, adminPassword: 'test-password', adminSecret: 'test-secret', cleanupIntervalMs: 0, now: () => currentTime });
    await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
    return { ...app, baseUrl: `http://127.0.0.1:${app.server.address().port}` };
  };

  let app = await start();
  const saved = await fetch(`${app.baseUrl}/api/sessions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: app.baseUrl },
    body: JSON.stringify({ strip: pngDataUrl(), photos: Array.from({ length: 8 }, jpegDataUrl), eventName: 'Investor demo', shareToGallery: true }),
  });
  assert.equal(saved.status, 201);
  const session = await saved.json();
  assert.equal(blobStore.writes[0], `sessions/${session.id}/session.json`);
  assert.equal((await blobStore.list({ prefix: 'sessions/' })).blobs.length, 10);
  await new Promise(resolve => app.server.close(resolve));

  app = await start();
  try {
    const pickup = await fetch(`${app.baseUrl}/api/sessions/${session.id}`);
    assert.equal(pickup.status, 200);
    assert.equal((await pickup.json()).photoUrls.length, 8);
    const strip = await fetch(`${app.baseUrl}/media/${session.id}/strip.png`);
    assert.equal(strip.status, 200);
    assert.equal(strip.headers.get('content-type'), 'image/png');

    const login = await fetch(`${app.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'test-password' }),
    });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const gallery = await (await fetch(`${app.baseUrl}/api/admin/gallery`, { headers: { cookie } })).json();
    assert.equal(gallery.length, 1);
    assert.equal(gallery[0].eventName, 'Investor demo');
    const telemetry = await (await fetch(`${app.baseUrl}/api/admin/telemetry`, { headers: { cookie } })).json();
    assert.deepEqual(telemetry, { captures: 0, sessions: 1, shared: 1 });

    currentTime += 7 * 24 * 60 * 60 * 1000 + 1;
    assert.equal(await app.cleanupExpired(), 1);
    assert.equal((await fetch(`${app.baseUrl}/api/sessions/${session.id}`)).status, 404);
    assert.equal((await fetch(`${app.baseUrl}/media/${session.id}/strip.png`)).status, 404);
  } finally {
    await new Promise(resolve => app.server.close(resolve));
  }
});

test('cleanup removes incomplete session uploads and telemetry older than 30 days', async () => {
  const blobStore = memoryBlobStore();
  let currentTime = Date.parse('2026-11-27T12:00:00Z');
  const backend = createBlobsBackend(blobStore);
  const storage = createBoothStorage(backend, { now: () => currentTime });
  const id = 'a'.repeat(64);
  await backend.set(`sessions/${id}/session.json`, JSON.stringify({ id, expiresAt: new Date(currentTime + 7 * 24 * 60 * 60 * 1000).toISOString(), ready: false }));
  await backend.set(`sessions/${id}/strip.png`, Buffer.from('partial upload'));
  await storage.recordEvent('capture_completed');
  assert.deepEqual(await storage.getTelemetry(), { captures: 1, sessions: 0, shared: 0 });

  currentTime += 31 * 24 * 60 * 60 * 1000;
  assert.equal(await storage.cleanupExpired(), 1);
  assert.deepEqual(await storage.getTelemetry(), { captures: 0, sessions: 0, shared: 0 });
  assert.deepEqual((await blobStore.list({ prefix: 'sessions/' })).blobs, []);
  assert.deepEqual((await blobStore.list({ prefix: 'telemetry/' })).blobs, []);
});
