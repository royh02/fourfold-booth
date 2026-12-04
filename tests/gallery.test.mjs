import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBoothServer } from '../server.mjs';

function pngDataUrl() {
  const bytes = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes);
  bytes.write('IHDR', 12, 'ascii'); bytes.writeUInt32BE(1, 16); bytes.writeUInt32BE(1, 20);
  return `data:image/png;base64,${bytes.toString('base64')}`;
}

function jpegDataUrl() {
  return `data:image/jpeg;base64,${Buffer.from([255, 216, 255, 0, 255, 217]).toString('base64')}`;
}

test('organizer login only lists opted-in strips and returns aggregate telemetry', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'fourfold-gallery-'));
  const { server } = await createBoothServer({ dataDir, adminPassword: 'test-password', adminSecret: 'test-secret', cleanupIntervalMs: 0 });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const postSession = async shareToGallery => fetch(`${baseUrl}/api/sessions`, {
    method: 'POST', headers: { 'content-type': 'application/json', origin: baseUrl },
    body: JSON.stringify({ strip: pngDataUrl(), photos: Array.from({ length: 8 }, jpegDataUrl), eventName: 'Launch night', shareToGallery }),
  });

  try {
    assert.equal((await fetch(`${baseUrl}/api/admin/gallery`)).status, 401);
    assert.equal((await postSession(false)).status, 201);
    const saved = await postSession(true);
    assert.equal(saved.status, 201);
    assert.equal((await fetch(`${baseUrl}/api/admin/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: 'wrong' }) })).status, 401);
    const login = await fetch(`${baseUrl}/api/admin/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: 'test-password' }) });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const galleryResponse = await fetch(`${baseUrl}/api/admin/gallery`, { headers: { cookie } });
    const gallery = await galleryResponse.json();
    assert.equal(gallery.length, 1);
    assert.equal(gallery[0].eventName, 'Launch night');
    const telemetryResponse = await fetch(`${baseUrl}/api/admin/telemetry`, { headers: { cookie } });
    assert.deepEqual(await telemetryResponse.json(), { sessions: 2, shared: 1, captures: 0 });
    assert.equal((await fetch(`${baseUrl}/api/telemetry/capture`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event: 'completed' }) })).status, 204);
    assert.equal((await (await fetch(`${baseUrl}/api/admin/telemetry`, { headers: { cookie } })).json()).captures, 1);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await rm(dataDir, { recursive: true, force: true });
  }
});
