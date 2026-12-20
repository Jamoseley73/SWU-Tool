// Where things live on disk, so every file agrees.
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync } from 'node:fs';

export const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DATA_DIR = join(REPO_ROOT, 'data');
// Raw API responses. Not committed to git (see .gitignore).
export const RAW_DIR = join(REPO_ROOT, 'pipeline', 'raw');

export const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
