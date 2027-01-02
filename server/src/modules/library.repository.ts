// Saved places, robots and run history. Every query is limited to one account.

import type { LibraryChange, LibraryItem, LibraryKind } from '../../../shared/contract';
import { transaction, type Database } from '../db';

type Row = Record<string, unknown>;

const item = (row: Row): LibraryItem => ({
  id: row.id as string,
  deleted: row.data === null,
  data: row.data === null ? null : JSON.parse(row.data as string),
});

export function libraryRepository(db: Database) {
  /** The account's next change number. It only ever goes up, even when items are removed. */
  const nextSeq = (accountId: string) =>
    db.prepare('UPDATE accounts SET library_seq = library_seq + 1 WHERE id = ? RETURNING library_seq AS seq')
      .get(accountId)!.seq as number;

  const find = (accountId: string, kind: LibraryKind, id: string): LibraryItem | undefined => {
    const row = db.prepare('SELECT id, data FROM library_items WHERE account_id = ? AND kind = ? AND id = ?').get(accountId, kind, id);
    return row && item(row);
  };

  return {
    find,
    /** Newest first, deleted markers included. */
    list: (accountId: string, kind: LibraryKind): LibraryItem[] =>
      db.prepare('SELECT id, data FROM library_items WHERE account_id = ? AND kind = ? ORDER BY id DESC')
        .all(accountId, kind)
        .map(item),
    /** Up to `limit` changes after `since`, oldest first, with the number of the last one. */
    changes(accountId: string, since: number, limit: number) {
      const rows = db.prepare('SELECT kind, id, data, seq FROM library_items WHERE account_id = ? AND seq > ? ORDER BY seq LIMIT ?')
        .all(accountId, since, limit + 1);
      const page = rows.slice(0, limit);
      return {
        items: page.map((row): LibraryChange => ({ kind: row.kind as LibraryKind, ...item(row) })),
        cursor: (page.at(-1)?.seq as number | undefined) ?? since,
        more: rows.length > limit,
      };
    },
    /** Adds an item, then drops the oldest beyond `keep`. Deleted markers stay, so a deletion is never undone. */
    add(accountId: string, kind: LibraryKind, id: string, data: unknown, keep: number): void {
      transaction(db, () => {
        db.prepare('INSERT INTO library_items (account_id, kind, id, data, seq) VALUES (?, ?, ?, ?, ?)')
          .run(accountId, kind, id, JSON.stringify(data), nextSeq(accountId));
        db.prepare(
          `DELETE FROM library_items WHERE account_id = ? AND kind = ? AND data IS NOT NULL AND id NOT IN
           (SELECT id FROM library_items WHERE account_id = ? AND kind = ? AND data IS NOT NULL ORDER BY id DESC LIMIT ?)`,
        ).run(accountId, kind, accountId, kind, keep);
      });
    },
    replace(accountId: string, kind: LibraryKind, id: string, data: unknown): void {
      transaction(db, () => {
        db.prepare('UPDATE library_items SET data = ?, seq = ? WHERE account_id = ? AND kind = ? AND id = ?')
          .run(JSON.stringify(data), nextSeq(accountId), accountId, kind, id);
      });
    },
    /**
     * Leaves a marker in place of an item the account holds; anything else is ignored, so made-up ids
     * take no space. Only the `keep` most recent markers stay.
     */
    markDeleted(accountId: string, kind: LibraryKind, id: string, keep: number): void {
      const found = find(accountId, kind, id);
      if (!found || found.deleted) return;
      transaction(db, () => {
        db.prepare('UPDATE library_items SET data = NULL, seq = ? WHERE account_id = ? AND kind = ? AND id = ?')
          .run(nextSeq(accountId), accountId, kind, id);
        db.prepare(
          `DELETE FROM library_items WHERE account_id = ? AND kind = ? AND data IS NULL AND id NOT IN
           (SELECT id FROM library_items WHERE account_id = ? AND kind = ? AND data IS NULL ORDER BY seq DESC LIMIT ?)`,
        ).run(accountId, kind, accountId, kind, keep);
      });
    },
  };
}

export type LibraryRepository = ReturnType<typeof libraryRepository>;
