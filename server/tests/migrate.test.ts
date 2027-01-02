// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { openDatabase } from '../src/db';
import { libraryRepository } from '../src/modules/library.repository';

const sqlite = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');

it('upgrades a database made by the first version and keeps its items', () => {
  const folder = mkdtempSync(join(tmpdir(), 'rf-migrate-'));
  const path = join(folder, 'old.db');
  const old = new sqlite.DatabaseSync(path);
  old.exec(readFileSync(fileURLToPath(new URL('../migrations/001_init.sql', import.meta.url)), 'utf8'));
  old.exec(`CREATE TABLE schema_migrations (name TEXT PRIMARY KEY);
    INSERT INTO schema_migrations VALUES ('001_init.sql');
    INSERT INTO accounts (id, role, login, nickname, password_hash, created_at) VALUES ('a', 'adult', 'a@x.com', 'A', 'h', 'now');
    INSERT INTO library_items VALUES ('a', 'runs', '1', '{}'), ('a', 'runs', '2', NULL);`);
  old.close();

  const db = openDatabase(path);
  const library = libraryRepository(db);
  const first = library.changes('a', 0, 50);
  expect(first.items.map((item) => [item.id, item.deleted])).toEqual([['1', false], ['2', true]]);
  library.add('a', 'runs', '3', {}, 500);
  expect(library.changes('a', first.cursor, 50).items.map((item) => item.id)).toEqual(['3']);
  db.close();
  rmSync(folder, { recursive: true, force: true });
});
