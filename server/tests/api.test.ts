// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CONSENT_VERSION, LIBRARY_QUOTA, SHARE_QUOTA } from '../../shared/contract';
import { starters } from '../../src/parts/places';
import { buildApp } from '../src/app';
import { defaultConfig } from '../src/config';

type App = Awaited<ReturnType<typeof buildApp>>;
let app: App;

const testConfig = (auth = 1000) => ({ ...defaultConfig, databasePath: ':memory:', log: false, rateLimit: { general: 5000, sensitive: auth } });

beforeEach(async () => {
  app = await buildApp(testConfig());
});
afterEach(() => app.close());

const call = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown, cookie = '', headers = {}) =>
  app.inject({ method, url: `/api/v1${url}`, payload: payload as object, headers: { cookie, ...headers } });

const cookieOf = (response: Awaited<ReturnType<typeof call>>) => {
  const session = response.cookies.find((c) => c.name === 'rf_session')!;
  return `${session.name}=${session.value}`;
};

async function adult(email = 'parent@example.com') {
  const response = await call('POST', '/auth/register', { email, password: 'long-password', nickname: 'Parent' });
  expect(response.statusCode).toBe(201);
  return cookieOf(response);
}

const childBody = { login: 'little.robot', password: 'secret1', nickname: 'Sam', consent: true };

async function child(parent: string) {
  expect((await call('POST', '/account/children', childBody, parent)).statusCode).toBe(201);
  return cookieOf(await call('POST', '/auth/login', { login: childBody.login, password: childBody.password }));
}

const creation = { title: 'Kitchen', savedAt: '2027-01-02T10:00:00.000Z', scene: starters.kitchen };

describe('accounts', () => {
  it('signs up, signs in and signs out', async () => {
    const response = await call('POST', '/auth/register', { email: 'A@Example.com', password: 'long-password', nickname: 'A' });
    expect(response.json()).toMatchObject({ role: 'adult', login: 'a@example.com' });
    expect(response.body).not.toContain('password');
    expect(response.cookies[0]).toMatchObject({ httpOnly: true, sameSite: 'Strict' });
    const cookie = cookieOf(response);
    expect((await call('GET', '/auth/me', undefined, cookie)).statusCode).toBe(200);
    await call('POST', '/auth/logout', undefined, cookie);
    expect((await call('GET', '/auth/me', undefined, cookie)).statusCode).toBe(401);
  });

  it('refuses a used email, a short password and a wrong password', async () => {
    await adult();
    const again = await call('POST', '/auth/register', { email: 'parent@example.com', password: 'long-password', nickname: 'B' });
    expect(again.json().error.code).toBe('LOGIN_TAKEN');
    expect((await call('POST', '/auth/register', { email: 'c@example.com', password: 'short', nickname: 'C' })).statusCode).toBe(400);
    const wrong = await call('POST', '/auth/login', { login: 'parent@example.com', password: 'wrong-password' });
    expect(wrong.statusCode).toBe(401);
    const unknown = await call('POST', '/auth/login', { login: 'nobody@example.com', password: 'wrong-password' });
    expect(unknown.json()).toEqual(wrong.json());
  });

  it('lets an adult, and only an adult, manage children, with consent', async () => {
    const parent = await adult();
    const refused = await call('POST', '/account/children', { ...childBody, consent: false }, parent);
    expect(refused.json().error.code).toBe('CONSENT_REQUIRED');
    const kid = await child(parent);
    expect((await call('GET', '/auth/me', undefined, kid)).json().role).toBe('child');
    expect((await call('GET', '/account/children', undefined, kid)).statusCode).toBe(403);
    expect((await call('POST', '/account/children', { ...childBody, login: 'other' }, kid)).statusCode).toBe(403);
    expect((await call('DELETE', '/account', { password: childBody.password }, kid)).statusCode).toBe(403);

    const other = await adult('other@example.com');
    const [{ id }] = (await call('GET', '/account/children', undefined, parent)).json();
    expect((await call('DELETE', `/account/children/${id}`, undefined, other)).statusCode).toBe(404);
    expect((await call('PUT', `/account/children/${id}/password`, { password: 'taken-over' }, other)).statusCode).toBe(404);
  });

  it('signs a child out when the adult changes the password', async () => {
    const parent = await adult();
    const kid = await child(parent);
    const [{ id }] = (await call('GET', '/account/children', undefined, parent)).json();
    expect((await call('PUT', `/account/children/${id}/password`, { password: 'new-secret' }, parent)).statusCode).toBe(204);
    expect((await call('GET', '/auth/me', undefined, kid)).statusCode).toBe(401);
  });

  it('exports everything, and deleting the adult removes the children too', async () => {
    const parent = await adult();
    const kid = await child(parent);
    await call('PUT', '/library/creations/1-a', creation, kid);
    const exported = (await call('GET', '/account/export', undefined, parent)).json();
    expect(exported.children[0].library.creations).toHaveLength(1);
    expect(exported.children[0].consent).toMatchObject({ version: CONSENT_VERSION });
    expect((await call('DELETE', '/account', { password: 'nope' }, parent)).statusCode).toBe(403);
    expect((await call('DELETE', '/account', { password: 'long-password' }, parent)).statusCode).toBe(204);
    expect((await call('GET', '/auth/me', undefined, kid)).statusCode).toBe(401);
  });

  it('limits repeated sign-in tries', async () => {
    await app.close();
    app = await buildApp(testConfig(3));
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await call('POST', '/auth/login', { login: 'x', password: 'y' })).statusCode);
    expect(codes).toEqual([401, 401, 401, 429, 429]);
  });

  it('refuses writes from another site', async () => {
    const response = await call('POST', '/auth/login', { login: 'x', password: 'y' }, '', {
      origin: 'https://elsewhere.example', host: 'localhost:4173',
    });
    expect(response.statusCode).toBe(403);
  });
});

describe('cloud save', () => {
  it('needs an account', async () => {
    expect((await call('GET', '/library/creations')).statusCode).toBe(401);
  });

  it('keeps one copy when an item is sent twice, and remembers deletions', async () => {
    const me = await adult();
    await call('PUT', '/library/creations/1-a', creation, me);
    await call('PUT', '/library/creations/1-a', creation, me);
    expect((await call('GET', '/library/creations', undefined, me)).json()).toHaveLength(1);
    await call('DELETE', '/library/creations/1-a', undefined, me);
    await call('PUT', '/library/creations/1-a', creation, me);
    expect((await call('GET', '/library/creations', undefined, me)).json()).toEqual([{ id: '1-a', deleted: true, data: null }]);
  });

  it('keeps each account to its own items', async () => {
    const first = await adult();
    const second = await adult('second@example.com');
    await call('PUT', '/library/creations/1-a', creation, first);
    expect((await call('GET', '/library/creations', undefined, second)).json()).toEqual([]);
    await call('DELETE', '/library/creations/1-a', undefined, second);
    expect((await call('GET', '/library/creations', undefined, first)).json()[0].deleted).toBe(false);
  });

  it('refuses broken, hostile and oversized data', async () => {
    const me = await adult();
    const broken = await call('PUT', '/library/creations/1-a', { ...creation, scene: { format: 'rf-scene' } }, me);
    expect(broken.json().error.code).toBe('INVALID_SCENE');
    expect((await call('PUT', '/library/builds/1-b', { title: 'x', robot: { body: 'rocket' } }, me)).statusCode).toBe(422);
    expect((await call('PUT', '/library/creations/1-c', { ...creation, extra: 1 }, me)).statusCode).toBe(400);
    const huge = await call('PUT', '/library/creations/1-d', { ...creation, title: 'x'.repeat(70_000) }, me);
    expect(huge.statusCode).toBe(413);
  });

  it('drops the oldest item when the space is full', async () => {
    const me = await adult();
    const build = { title: 'Robot', robot: starters.kitchen.robot };
    for (let i = 0; i <= LIBRARY_QUOTA.builds; i++) {
      expect((await call('PUT', `/library/builds/${1000 + i}`, build, me)).statusCode).toBe(204);
    }
    const items = (await call('GET', '/library/builds', undefined, me)).json();
    expect(items).toHaveLength(LIBRARY_QUOTA.builds);
    expect(items.at(-1).id).toBe('1001');
  });
});

describe('changes, one item and renaming', () => {
  const changes = async (me: string, since = 0) => (await call('GET', `/library/changes?since=${since}`, undefined, me)).json();

  it('returns only what is new, a page at a time', async () => {
    const me = await adult();
    for (let i = 0; i < 60; i++) await call('PUT', `/library/runs/${100 + i}`, { place: 'k', rules: '[]', passed: true }, me);
    const first = await changes(me);
    expect(first.items).toHaveLength(50);
    expect(first.more).toBe(true);
    const rest = await changes(me, first.cursor);
    expect(rest.items).toHaveLength(10);
    expect(rest.more).toBe(false);
    expect((await changes(me, rest.cursor)).items).toEqual([]);
    await call('DELETE', '/library/runs/100', undefined, me);
    expect((await changes(me, rest.cursor)).items).toEqual([{ kind: 'runs', id: '100', deleted: true, data: null }]);
  });

  it('fetches and renames one saved place, only for its owner', async () => {
    const me = await adult();
    const other = await adult('other@example.com');
    await call('PUT', '/library/creations/1-a', creation, me);
    const { cursor } = await changes(me);
    expect((await call('PATCH', '/library/creations/1-a', { title: 'Mine' }, other)).statusCode).toBe(404);
    expect((await call('GET', '/library/creations/1-a', undefined, other)).statusCode).toBe(404);
    expect((await call('PATCH', '/library/creations/1-a', { title: '' }, me)).statusCode).toBe(400);
    expect((await call('PATCH', '/library/creations/1-a', { title: 'Big kitchen' }, me)).statusCode).toBe(204);
    expect((await call('GET', '/library/creations/1-a', undefined, me)).json().data.title).toBe('Big kitchen');
    expect((await changes(me, cursor)).items).toHaveLength(1);
    await call('DELETE', '/library/creations/1-a', undefined, me);
    expect((await call('PUT', '/library/creations/1-a', creation, me)).json().error.code).toBe('DELETED');
    expect((await call('GET', '/library/creations/1-a', undefined, me)).statusCode).toBe(404);
  });
});

describe('limits on what an account can store', () => {
  it('keeps no marker for an id it never had, and only the newest markers', async () => {
    const me = await adult();
    await call('DELETE', '/library/builds/made-up', undefined, me);
    expect((await call('GET', '/library/builds', undefined, me)).json()).toEqual([]);
    const build = { title: 'Robot', robot: starters.kitchen.robot };
    for (let i = 0; i <= LIBRARY_QUOTA.builds; i++) {
      await call('PUT', `/library/builds/${1000 + i}`, build, me);
      await call('DELETE', `/library/builds/${1000 + i}`, undefined, me);
    }
    expect((await call('GET', '/library/builds', undefined, me)).json()).toHaveLength(LIBRARY_QUOTA.builds);
  });

  it('drops the oldest share link when an account has too many', async () => {
    const me = await adult();
    const codes: string[] = [];
    for (let seed = 1; seed <= SHARE_QUOTA + 1; seed++) {
      codes.push((await call('POST', '/shares', { scene: { ...starters.kitchen, seed }, mode: 'run' }, me)).json().code);
    }
    expect((await call('GET', `/shares/${codes[0]}`)).statusCode).toBe(404);
    expect((await call('GET', `/shares/${codes[1]}`)).statusCode).toBe(200);
  });
});

describe('share codes', () => {
  it('opens without an account, reuses a code and hides the answer to a challenge', async () => {
    const me = await adult();
    const first = (await call('POST', '/shares', { scene: starters.kitchen, mode: 'challenge' }, me)).json();
    const second = (await call('POST', '/shares', { scene: starters.kitchen, mode: 'challenge' }, me)).json();
    expect(second.code).toBe(first.code);
    const opened = (await call('GET', `/shares/${first.code}`)).json();
    expect(opened.scene.rules).toEqual([]);
    expect(Object.keys(opened)).toEqual(['scene']);
    expect((await call('POST', '/shares', { scene: starters.kitchen, mode: 'run' })).statusCode).toBe(401);
    expect((await call('GET', '/shares/AAAAAAAA')).statusCode).toBe(404);
  });
});

describe('challenges and health', () => {
  it('lists the ready-made scenes and serves each one', async () => {
    const list = (await call('GET', '/content/challenges')).json();
    expect(list.map((c: { id: string }) => c.id)).toContain('starter-kitchen');
    for (const { id } of list) expect((await call('GET', `/content/challenges/${id}`)).statusCode).toBe(200);
    expect((await call('GET', '/content/challenges/nothing')).statusCode).toBe(404);
  });

  it('reports health', async () => {
    expect((await call('GET', '/health')).json()).toEqual({ status: 'ok' });
  });
});
