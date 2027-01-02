// Times the API over a real connection, for one account filled to its limits. Run with `npm run bench`.

import { rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LIBRARY_KINDS, LIBRARY_QUOTA } from '../../shared/contract';
import { starters } from '../../src/parts/places';
import { buildApp } from '../src/app';
import { defaultConfig } from '../src/config';

const ROUNDS = 100;

const folder = mkdtempSync(join(tmpdir(), 'rf-bench-'));
const app = await buildApp({
  ...defaultConfig, databasePath: join(folder, 'bench.db'), log: false, rateLimit: { general: 1e9, sensitive: 1e9 },
});
const base = `${await app.listen({ host: '127.0.0.1', port: 0 })}/api/v1`;
let cookie = '';

async function call(method: string, path: string, body?: unknown) {
  const response = await fetch(base + path, {
    method,
    headers: { cookie, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text}`);
  const session = response.headers.get('set-cookie');
  if (session) cookie = session.split(';')[0]!;
  return text;
}

const account = { email: 'bench@example.com', password: 'long-password', nickname: 'Bench' };
await call('POST', '/auth/register', account);

const scene = starters.kitchen;
const data = {
  creations: { title: 'Kitchen', savedAt: new Date().toISOString(), scene },
  builds: { title: 'Robot', robot: scene.robot },
  runs: { place: 'kitchen', rules: JSON.stringify(scene.rules), passed: true },
};
for (const kind of LIBRARY_KINDS) {
  for (let i = 0; i < LIBRARY_QUOTA[kind]; i++) await call('PUT', `/library/${kind}/${10_000 + i}`, data[kind]);
}
const total = LIBRARY_QUOTA.creations + LIBRARY_QUOTA.builds + LIBRARY_QUOTA.runs;

const results: Record<string, string | number>[] = [];
async function time(name: string, work: (round: number) => Promise<string>, rounds = ROUNDS) {
  const times: number[] = [];
  let bytes = 0;
  for (let i = 0; i < rounds; i++) {
    const start = performance.now();
    bytes = Buffer.byteLength(await work(i));
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  const at = (part: number) => Number(times[Math.min(times.length - 1, Math.floor(times.length * part))]!.toFixed(1));
  results.push({ request: name, 'p50 ms': at(0.5), 'p95 ms': at(0.95), 'reply KB': Number((bytes / 1024).toFixed(1)) });
}

await time('health', () => call('GET', '/health'));
await time('who am I', () => call('GET', '/auth/me'));
await time('sign in', () => call('POST', '/auth/login', { login: account.email, password: account.password }), 20);
await time('changes: nothing new', () => call('GET', `/library/changes?since=${total}`));
await time('changes: first page', () => call('GET', '/library/changes?since=0'));
await time('one saved place', () => call('GET', '/library/creations/10100'));
await time('save a place', (i) => call('PUT', `/library/creations/${20_000 + i}`, data.creations));
await time('rename a place', (i) => call('PATCH', '/library/creations/10150', { title: `Name ${i}` }));
await time('share', () => call('POST', '/shares', { scene, mode: 'run' }));
await time('challenge list', () => call('GET', '/content/challenges'));
await time('every saved item (old sync)', async () => (
  await Promise.all(LIBRARY_KINDS.map((kind) => call('GET', `/library/${kind}`)))
).join(''), 20);

console.log(`Account holding ${total} items. Times include the trip over 127.0.0.1.`);
console.table(results);

await app.close();
rmSync(folder, { recursive: true, force: true });
