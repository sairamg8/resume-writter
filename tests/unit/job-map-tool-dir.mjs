// The Job Map's scripts run as they do in production, in a throwaway copy of the tool: shared by job-map-scripts.unit.mjs
// (build-db.mjs) and job-map-upload.unit.mjs (upload.mjs).
import { after } from 'node:test';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';

const TOOLS = fileURLToPath(new URL('../../tools/job-map/', import.meta.url));
const dirs = [];
after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

/** A throwaway copy of the tool (every .mjs, none of the big json). */
export function mkTool() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'jobmap-'));
  dirs.push(dir);
  for (const f of readdirSync(TOOLS)) if (f.endsWith('.mjs')) copyFileSync(path.join(TOOLS, f), path.join(dir, f));
  return dir;
}
export const put = (dir, f, v) => { mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); writeFileSync(path.join(dir, f), typeof v === 'string' ? v : JSON.stringify(v)); };
export function run(dir, script, args = [], env = {}) {
  return spawnSync(process.execPath, [path.join(dir, script), ...args], { cwd: dir, env: { PATH: process.env.PATH, ...env }, encoding: 'utf8', timeout: 30000, maxBuffer: 1 << 26 });
}
