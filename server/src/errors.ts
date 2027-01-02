/** An error whose code and message are safe to send to the caller. */
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

export const unauthorized = () => new ApiError(401, 'NOT_SIGNED_IN', 'Please sign in.');
export const forbidden = (message = 'You are not allowed to do that.') => new ApiError(403, 'FORBIDDEN', message);
export const notFound = () => new ApiError(404, 'NOT_FOUND', 'Not found.');
