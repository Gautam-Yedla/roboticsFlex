// The only place that calls the server.

import { ACCOUNT_HEADER, API_PREFIX } from '../../shared/contract';
import type { ApiErrorBody } from '../../shared/contract';

const TIMEOUT_MS = 10_000;

/** `status` 0 means the server could not be reached. */
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

export const isOffline = (error: unknown) => error instanceof ApiError && error.status === 0;

const offline = () => new ApiError(0, 'OFFLINE', 'The server cannot be reached.');

/** `as` is the account the request is meant for. */
export async function request<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown, as?: string): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (as) headers[ACCOUNT_HEADER] = as;
  let response: Response;
  try {
    response = await fetch(API_PREFIX + path, {
      method,
      credentials: 'same-origin',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw offline();
  }
  if (response.status === 204) return undefined as T;
  // A reply that is not from the API, such as a proxy error, counts as unreachable.
  const data = await response.json().catch(() => null);
  if (data === null) throw offline();
  if (!response.ok) {
    const { error } = data as ApiErrorBody;
    throw new ApiError(response.status, error.code, error.message);
  }
  return data as T;
}
