import { TEXT } from '../../i18n/en';
import { ApiError, isOffline } from '../../api/client';

export const errorText = (error: unknown) =>
  isOffline(error) ? TEXT.account.offline : error instanceof ApiError ? error.message : TEXT.account.failed;

/** The values of a form's named fields. */
export const fields = (form: HTMLFormElement) =>
  Object.fromEntries([...new FormData(form)].map(([name, value]) => [name, String(value)]));

export function downloadJson(name: string, data: unknown): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}
