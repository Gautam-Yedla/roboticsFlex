-- Every change to an account's library gets the next number, so a device can ask for what is new to it.
ALTER TABLE accounts ADD COLUMN library_seq INTEGER NOT NULL DEFAULT 0;
ALTER TABLE library_items ADD COLUMN seq INTEGER NOT NULL DEFAULT 0;
UPDATE library_items SET seq = rowid;
UPDATE accounts SET library_seq = COALESCE((SELECT MAX(seq) FROM library_items WHERE account_id = accounts.id), 0);
CREATE INDEX library_items_changes ON library_items(account_id, seq);
