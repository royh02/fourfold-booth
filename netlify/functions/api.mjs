import { createBlobsBackend, createBoothStorage } from '../../storage.mjs';
import { createBoothHandler } from '../../server.mjs';

const handler = await createBoothHandler({
  storage: createBoothStorage(createBlobsBackend()),
  publicUrl: process.env.PUBLIC_URL || process.env.URL || null,
  maxBodyBytes: 5 * 1024 * 1024,
  startupCleanup: false,
});

export default request => handler.handleRequest(request);

export const config = { path: ['/api/*', '/media/*'] };
