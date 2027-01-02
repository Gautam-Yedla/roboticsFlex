import { transaction, type Database } from '../db';

export interface NewShare { code: string; accountId: string; mode: string; fingerprint: string; scene: string }

export function sharesRepository(db: Database) {
  return {
    codeFor: (accountId: string, mode: string, fingerprint: string) =>
      db.prepare('SELECT code FROM shares WHERE account_id = ? AND mode = ? AND fingerprint = ?')
        .get(accountId, mode, fingerprint)?.code as string | undefined,
    /** Adds a link, then drops the account's oldest beyond `keep`. */
    add(share: NewShare, keep: number): void {
      transaction(db, () => {
        db.prepare('INSERT INTO shares (code, account_id, mode, fingerprint, scene, created_at) VALUES (?, ?, ?, ?, ?, ?)')
          .run(share.code, share.accountId, share.mode, share.fingerprint, share.scene, new Date().toISOString());
        db.prepare(
          `DELETE FROM shares WHERE account_id = ? AND code NOT IN
           (SELECT code FROM shares WHERE account_id = ? ORDER BY rowid DESC LIMIT ?)`,
        ).run(share.accountId, share.accountId, keep);
      });
    },
    sceneByCode: (code: string) => db.prepare('SELECT scene FROM shares WHERE code = ?').get(code)?.scene as string | undefined,
    ownedBy: (accountId: string) =>
      db.prepare('SELECT code, mode, scene, created_at AS createdAt FROM shares WHERE account_id = ? ORDER BY created_at')
        .all(accountId)
        .map((row) => ({ ...row, scene: JSON.parse(row.scene as string) })),
  };
}

export type SharesRepository = ReturnType<typeof sharesRepository>;
