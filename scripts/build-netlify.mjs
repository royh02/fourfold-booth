import { copyFile, mkdir, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATIC_FILES, STATIC_ASSETS } from '../site-assets.mjs';

const projectDir = dirname(dirname(fileURLToPath(import.meta.url)));
const publishDir = join(projectDir, 'dist');

await mkdir(publishDir, { recursive: true });
const existingFiles = await readdir(publishDir);
const unexpectedFiles = existingFiles.filter(filename => !STATIC_FILES.includes(filename));
if (unexpectedFiles.length) throw new Error(`Remove unexpected files from dist before building: ${unexpectedFiles.join(', ')}`);
await Promise.all(STATIC_FILES.map(filename => copyFile(join(projectDir, STATIC_ASSETS.get("/" + filename)[0]), join(publishDir, filename))));
