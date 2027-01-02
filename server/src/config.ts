// All server settings in one place. These defaults are for running on one machine.

import { fileURLToPath } from 'node:url';

export interface Config {
  host: string;
  port: number;
  databasePath: string;
  /** Set to true behind HTTPS, so the session cookie is never sent in the clear. */
  secureCookies: boolean;
  sessionDays: number;
  /** Requests allowed per minute from one address: overall, and on sign-in, sign-up and making links. */
  rateLimit: { general: number; sensitive: number };
  log: boolean;
}

export const defaultConfig: Config = {
  host: '127.0.0.1',
  port: 3001,
  databasePath: fileURLToPath(new URL('../data/roboticsflex.db', import.meta.url)),
  secureCookies: false,
  sessionDays: 30,
  rateLimit: { general: 600, sensitive: 20 },
  log: true,
};
