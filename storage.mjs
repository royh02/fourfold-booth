import { randomBytes } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { getStore } from '@netlify/blobs';

const SESSION_ID = /^[a-f0-9]{64}$/;
const EVENT_TYPES = new Set(['capture_completed', 'session_saved']);
const TELEMETRY_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const TELEMETRY_TYPES = ['captures', 'sessions', 'shared'];

function filePath(root, key) {
  if (!key || key.startsWith('/') || key.split('/').includes('..')) throw new Error('Invalid storage key.');
  const relative = key.startsWith('sessions/')
    ? key.slice('sessions/'.length)
    : key === 'telemetry/legacy.json' ? 'telemetry.json' : key;
  const path = resolve(root, relative);
  if (!path.startsWith(`${root}${sep}`)) throw new Error('Invalid storage key.');
  return path;
}

export function createFileBackend(dataDir) {
  const root = resolve(dataDir);
  return {
    async initialize() {
      await mkdir(root, { recursive: true, mode: 0o700 });
    },
    async get(key, format = 'text') {
      try { return await readFile(filePath(root, key), format === 'bytes' ? undefined : 'utf8'); }
      catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    },
    async set(key, value) {
      const path = filePath(root, key);
      await mkdir(dirname(path), { recursive: true, mode: 0o700 });
      await writeFile(path, value, { mode: 0o600 });
    },
    async list(prefix = '') {
      const keys = [];
      async function visit(directory, relative = '') {
        let entries;
        try { entries = await readdir(directory, { withFileTypes: true }); }
        catch (error) { if (error.code === 'ENOENT') return; throw error; }
        for (const entry of entries) {
          const child = relative ? `${relative}/${entry.name}` : entry.name;
          if (entry.isDirectory()) {
            await visit(join(directory, entry.name), child);
            continue;
          }
          const first = child.split('/')[0];
          const key = SESSION_ID.test(first)
            ? `sessions/${child}`
            : child === 'telemetry.json' ? 'telemetry/legacy.json'
              : child.startsWith('telemetry/') ? child : null;
          if (key?.startsWith(prefix)) keys.push(key);
        }
      }
      await visit(root);
      return keys;
    },
    async delete(key) {
      await rm(filePath(root, key), { force: true });
    },
    async deletePrefix(prefix) {
      const session = prefix.match(/^sessions\/([a-f0-9]{64})\/$/);
      if (session) {
        await rm(join(root, session[1]), { recursive: true, force: true });
        return;
      }
      await Promise.all((await this.list(prefix)).map(key => this.delete(key)));
    },
  };
}

export function createBlobsBackend(store = getStore({ name: 'fourfold-booth', consistency: 'strong' })) {
  return {
    async get(key, format = 'text') {
      const value = await store.get(key, { type: format === 'bytes' ? 'arrayBuffer' : 'text' });
      return value === null ? null : format === 'bytes' ? Buffer.from(value) : value;
    },
    async set(key, value) {
      await store.set(key, value);
    },
    async list(prefix = '') {
      const { blobs } = await store.list({ prefix });
      return blobs.map(blob => blob.key);
    },
    async delete(key) {
      await store.delete(key);
    },
    async deletePrefix(prefix) {
      await Promise.all((await this.list(prefix)).map(key => this.delete(key)));
    },
  };
}

export function createBoothStorage(backend, { now = Date.now } = {}) {
  async function readJson(key) {
    const value = await backend.get(key);
    return value === null ? null : JSON.parse(value);
  }

  async function deleteSession(id) {
    await backend.deletePrefix(`sessions/${id}/`);
  }

  async function metadataKeys() {
    return (await backend.list('sessions/')).filter(key => /^sessions\/[a-f0-9]{64}\/session\.json$/.test(key));
  }

  return {
    initialize: () => backend.initialize?.(),
    async saveSession(id, session, expiresAt) {
      const prefix = `sessions/${id}/`;
      const stripExtension = session.stripExtension || 'png';
      try {
        const metadata = { id, eventName: session.eventName, expiresAt, shareToGallery: session.shareToGallery, stripExtension, ready: false };
        await backend.set(`${prefix}session.json`, JSON.stringify(metadata));
        const writes = await Promise.allSettled([
          backend.set(`${prefix}strip.${stripExtension}`, session.strip),
          ...session.photos.map((photo, index) => backend.set(`${prefix}photo-${index + 1}.jpg`, photo)),
        ]);
        const failure = writes.find(result => result.status === 'rejected');
        if (failure) throw failure.reason;
        await backend.set(`${prefix}session.json`, JSON.stringify({ ...metadata, ready: true }));
      } catch (error) {
        await deleteSession(id);
        throw error;
      }
    },
    getSession: id => readJson(`sessions/${id}/session.json`),
    getMedia: (id, filename) => backend.get(`sessions/${id}/${filename}`, 'bytes'),
    deleteSession,
    async listSharedSessions() {
      const sessions = [];
      for (const key of await metadataKeys()) {
        const metadata = await readJson(key);
        if (metadata?.ready === false) continue;
        if (!metadata?.shareToGallery) continue;
        if (Date.parse(metadata.expiresAt) <= now()) {
          await deleteSession(metadata.id);
          continue;
        }
        sessions.push(metadata);
      }
      return sessions.sort((a, b) => b.id.localeCompare(a.id));
    },
    async recordEvent(type, details = {}) {
      if (!EVENT_TYPES.has(type)) throw new Error('Unsupported telemetry event.');
      const id = randomBytes(16).toString('hex');
      const event = type === 'capture_completed' ? 'captures' : 'sessions';
      const day = new Date(now()).toISOString().slice(0, 10);
      const writes = [backend.set(`telemetry/${event}/${day}/${id}`, '')];
      if (type === 'session_saved' && details.shared) writes.push(backend.set(`telemetry/shared/${day}/${id}`, ''));
      await Promise.all(writes);
    },
    async getTelemetry() {
      const legacy = await readJson('telemetry/legacy.json').catch(() => null);
      const cutoffDay = new Date(now() - TELEMETRY_RETENTION_MS).toISOString().slice(0, 10);
      const [captures, sessions, shared] = await Promise.all(TELEMETRY_TYPES.map(type => backend.list(`telemetry/${type}/`)));
      const count = keys => keys.filter(key => {
        const date = key.match(/^telemetry\/(?:captures|sessions|shared)\/(\d{4}-\d{2}-\d{2})\//)?.[1];
        return !date || date >= cutoffDay;
      }).length;
      return {
        captures: (legacy?.captures || 0) + count(captures),
        sessions: (legacy?.sessions || 0) + count(sessions),
        shared: (legacy?.shared || 0) + count(shared),
      };
    },
    async cleanupExpired(at = now()) {
      let removed = 0;
      for (const key of await metadataKeys()) {
        const metadata = await readJson(key);
        if (metadata && Date.parse(metadata.expiresAt) <= at) {
          await deleteSession(metadata.id);
          removed++;
        }
      }
      const cutoffDay = new Date(at - TELEMETRY_RETENTION_MS).toISOString().slice(0, 10);
      const telemetryKeys = (await Promise.all(TELEMETRY_TYPES.map(type => backend.list(`telemetry/${type}/`)))).flat();
      await Promise.all(telemetryKeys.filter(key => {
        const date = key.match(/^telemetry\/(?:captures|sessions|shared)\/(\d{4}-\d{2}-\d{2})\//)?.[1];
        return date && date < cutoffDay;
      }).map(key => backend.delete(key)));
      return removed;
    },
  };
}
