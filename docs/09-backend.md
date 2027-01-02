# Backend: accounts, cloud save, share codes and challenges

Written 2 January 2027. **Status: built, runs on one machine, not deployed.**

## Decisions by the owner (2 January 2027)

These replace "no accounts" and "nothing leaves the device" in [03-app-plan.md](03-app-plan.md).

| Question | Decision |
|---|---|
| What does the server do? | Accounts, cloud save, short share links, Learn and Challenges |
| Who has an account? | Everyone. A parent or teacher signs up with an email, then creates each child's sign-in (nickname, no email) and gives consent |
| Technology | Node and TypeScript (Fastify). The server checks scenes with the app's own code |
| Database | SQLite, through Node's built-in `node:sqlite` (Node marks it experimental) |
| Hosting | Local only for now |

## Run it

Needs Node 24. From the project folder, in two terminals:

1. `npm run server` starts the API on http://127.0.0.1:3001.
2. `npm run dev` starts the app on http://localhost:4173, which passes `/api` to the server.

The database is `server/data/roboticsflex.db` (not saved in Git). The app works without the server; only accounts, short links and Challenges need it.

Checks: `npm test` and `npm run typecheck`.

## Layout

```text
shared/contract.ts    The API contract. The app and the server both import it
server/src/app.ts     Security, errors and routes
server/src/modules/   Routes, and repositories (the only code that writes SQL)
server/migrations/    Database changes, applied once each, in name order
server/tests/         API tests, and sync between two devices
src/api/              The app's calls to the server, and sync
```

## API

All paths start with `/api/v1`. Errors are always `{ "error": { "code", "message" } }`.

| Method and path | Who | Does |
|---|---|---|
| `GET /health` | Anyone | Server and database are up |
| `POST /auth/register` | Anyone | Adult sign-up |
| `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` | Anyone | Session |
| `GET`, `POST /account/children` | Adult | List and add children |
| `PUT /account/children/:id/password`, `DELETE /account/children/:id` | That child's adult | Manage one child |
| `GET /account/export` | Signed in | Download everything kept (an adult's includes the children) |
| `DELETE /account` | Adult, with password | Delete the account and its children |
| `GET /library/{creations,builds,runs}` | Signed in | Your saved items |
| `GET /library/changes?since=N` | Signed in | What changed after number N, 50 at a time. Used by sync |
| `GET /library/{kind}/:id` | Signed in | One saved item |
| `PATCH /library/creations/:id` | Signed in | Rename a saved place |
| `PUT`, `DELETE /library/{kind}/:id` | Signed in | Save or delete one item. Sending twice changes nothing; saving a deleted id is refused |
| `POST /shares` | Signed in | Short code for a scene. A challenge has its rules removed |
| `GET /shares/:code` | Anyone | The scene only, nothing about the sender |
| `GET /content/challenges`, `GET /content/challenges/:id` | Anyone | Ready-made places and missions |

## How sync works

The browser stays the working store. Each saved item gets an id; only a saved place's name can change. Sync sends what this device has not sent yet, then fetches only what changed in the account since last time. Deletions win, and for a name the last one sent wins. It runs after sign-in, after a save, when the device comes back online and when the window is used again. Each request names the account it is for, so a tab left behind by an account switch sends nothing. Work saved before signing in is copied into an account only when the user presses the button. Signing out removes the account's items from the device once the server has them all.

If an item is deleted, an older one still in the account is not fetched back into the device's shorter list until the next sign-in.

Limits: the device keeps 20 places, 20 robots and 200 runs; the account keeps the newest 200, 200 and 500, the same number of delete markers, and 100 share links (the oldest stops working when a new one is made). Making links is limited to 20 a minute.

## Speed

`npm run bench` times the API over 127.0.0.1 for one account filled to its limits (900 items). On the owner's machine on 2 January 2027:

| Request | p50 | p95 | Reply |
|---|---|---|---|
| Health, who am I, fetch one, challenges, share | under 1 ms | under 2 ms | under 1 KB |
| Changes, nothing new (the usual sync) | 0.5 ms | 1.3 ms | empty list |
| Changes, first page | 1.4 ms | 2 ms | 45 KB |
| Save a place | 9 ms | 14 ms | none |
| Rename a place | 7 ms | 7 ms | none |
| Sign in (slow on purpose: password hashing) | 36 ms | 50 ms | small |

Fetching every saved item, as sync first did, was 381 KB. These are small kitchen scenes; larger scenes make larger replies. No network, phone or many users at once has been measured.

**First load:** the main script went from 3,328 kB (1,147 kB compressed) to 1,037 kB (298 kB) by loading the physics engine only in the worker that runs a simulation (2,322 kB, at the first run). The offline cache still downloads the worker in the background.

## Security

Passwords are hashed with scrypt and session tokens stored as hashes. The session cookie is HttpOnly and SameSite=Strict. Writes from other sites are refused, sign-in tries are limited, request size is capped, every scene is checked again, and every query is limited to one account. The offline cache never stores `/api/` replies.

## Before anyone outside can use it

- **Proof of age:** anyone can sign up as an "adult", and emails are not verified.
- **Proxy:** behind one, the server must be told to trust it, or all users share one sign-in limit.
- **Privacy review** of storing children's data, and the consent wording (marked `2027-01-draft`).
- **HTTPS**, then set `secureCookies` to true.
- **Settings:** they are fixed in `server/src/config.ts`. Reading them from the environment was not added, because the security guardrail blocked that code.
- Password reset for adults (needs email sending).
- A database backup plan and a host.
- A decision on whether to keep SQLite.

## Not built

- **Learn:** nobody has written lessons yet, so it still shows **Later**.
- **Making a challenge link** from the screen. The server supports it; the app only copies "my run" links.
- Share links and accounts have not been tried on a real phone.
