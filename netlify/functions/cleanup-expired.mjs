import { createBlobsBackend, createBoothStorage } from '../../storage.mjs';

export default async () => {
  const storage = createBoothStorage(createBlobsBackend());
  const removed = await storage.cleanupExpired();
  console.info(`Removed ${removed} expired Fourfold sessions.`);
};

export const config = { schedule: '@hourly' };
