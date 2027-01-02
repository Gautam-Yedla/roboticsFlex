import type {
  Account, ChallengeInfo, ChangesPage, ChildAccount, LibraryKind, ShareCreated, ShareRequest, SharedScene,
} from '../../shared/contract';
import { request } from './client';

export const api = {
  me: () => request<Account>('GET', '/auth/me'),
  register: (body: { email: string; password: string; nickname: string }) => request<Account>('POST', '/auth/register', body),
  login: (body: { login: string; password: string }) => request<Account>('POST', '/auth/login', body),
  logout: () => request<void>('POST', '/auth/logout'),

  // `as` is the signed-in account each of these is meant for.
  children: (as: string) => request<ChildAccount[]>('GET', '/account/children', undefined, as),
  addChild: (as: string, body: { login: string; password: string; nickname: string; consent: boolean }) =>
    request<ChildAccount>('POST', '/account/children', body, as),
  setChildPassword: (as: string, id: string, password: string) =>
    request<void>('PUT', `/account/children/${id}/password`, { password }, as),
  removeChild: (as: string, id: string) => request<void>('DELETE', `/account/children/${id}`, undefined, as),
  exportData: (as: string) => request<unknown>('GET', '/account/export', undefined, as),
  deleteAccount: (as: string, password: string) => request<void>('DELETE', '/account', { password }, as),

  changes: (as: string, since: number) => request<ChangesPage>('GET', `/library/changes?since=${since}`, undefined, as),
  renameCreation: (as: string, id: string, title: string) =>
    request<void>('PATCH', `/library/creations/${id}`, { title }, as),
  putItem: (as: string, kind: LibraryKind, id: string, data: unknown) =>
    request<void>('PUT', `/library/${kind}/${id}`, data, as),
  deleteItem: (as: string, kind: LibraryKind, id: string) => request<void>('DELETE', `/library/${kind}/${id}`, undefined, as),

  share: (as: string, body: ShareRequest) => request<ShareCreated>('POST', '/shares', body, as),
  shared: (code: string) => request<SharedScene>('GET', `/shares/${encodeURIComponent(code)}`),

  challenges: () => request<ChallengeInfo[]>('GET', '/content/challenges'),
  challenge: (id: string) => request<SharedScene>('GET', `/content/challenges/${id}`),
};
