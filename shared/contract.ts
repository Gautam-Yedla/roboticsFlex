// The HTTP contract between the app and the server. Both sides import this file, so they cannot drift.

export const API_PREFIX = '/api/v1';

/**
 * The account the caller believes it is using. The session cookie is shared by every tab, so the
 * server refuses the request if another tab has since signed in as someone else.
 */
export const ACCOUNT_HEADER = 'x-rf-account';

export type Role = 'adult' | 'child';

export interface Account {
  id: string;
  role: Role;
  /** An adult's email, or a child's user name. */
  login: string;
  nickname: string;
}

export interface ChildAccount {
  id: string;
  login: string;
  nickname: string;
  createdAt: string;
}

export const ACCOUNT_RULES = {
  adultPasswordMin: 8,
  childPasswordMin: 6,
  passwordMax: 128,
  nicknameMax: 30,
  emailMax: 254,
  /** Letters, digits, dot, dash and underscore. */
  childLoginPattern: '^[a-z0-9._-]{3,30}$',
  maxChildren: 40,
} as const;

/** Recorded with every child account. Change it when the consent wording changes. */
export const CONSENT_VERSION = '2027-01-draft';

export const LIBRARY_KINDS = ['creations', 'builds', 'runs'] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];

/** The most items of each kind that one account may keep on the server. */
export const LIBRARY_QUOTA: Record<LibraryKind, number> = { creations: 200, builds: 200, runs: 500 };

/** Item ids start with the time they were made, so sorting by id sorts by age. */
/** The most short links one account keeps. A newer link replaces the oldest. */
export const SHARE_QUOTA = 100;

export const ITEM_ID_PATTERN = '^[A-Za-z0-9-]{1,64}$';

export interface CreationData { title: string; savedAt: string; scene: unknown }
export interface BuildData { title: string; robot: unknown }
export interface RunData { place: string; rules: string; passed: boolean }

/** Items never change once made. They can only be deleted, which leaves a marker for other devices. */
export interface LibraryItem {
  id: string;
  deleted: boolean;
  data: unknown;
}

/** Changes are sent a page at a time, so no reply is ever large. */
export const SYNC_PAGE = 50;
export const TITLE_MAX = 80;

export interface LibraryChange extends LibraryItem { kind: LibraryKind }
export interface ChangesPage {
  items: LibraryChange[];
  /** Ask for changes after this number next time. */
  cursor: number;
  more: boolean;
}

export interface ShareRequest { scene: unknown; mode: 'run' | 'challenge' }
export interface ShareCreated { code: string }
export interface SharedScene { scene: unknown }
export const SHARE_CODE_PATTERN = '^[A-HJ-NP-Z2-9]{8}$';

export type ChallengeGroup = 'starter' | 'workshop' | 'mission';
export interface ChallengeInfo { id: string; group: ChallengeGroup; key: string }

export interface ApiErrorBody {
  error: { code: string; message: string };
}
