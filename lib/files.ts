import type { SupabaseClient } from '@supabase/supabase-js';

/** Private bucket created by supabase/migrations/002_attendance_reports_billing.sql */
export const FILE_BUCKET = 'portal-files';
export const MAX_FILE_MB = 15;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;

export interface UploadedFile { path: string; name: string; type: string | null; size: number }

/** Keeps letters, digits, dots and dashes so storage keys stay valid; the original name is kept separately. */
export function safeFileName(name: string) {
  const cleaned = name.normalize('NFKD').replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').replace(/^[-.]+/, '');
  return cleaned.slice(-120) || 'file';
}

/** Uploads any file type under <employee>/<area>/<uuid>-<name>. Throws a readable Error on failure. */
export async function uploadPortalFile(sb: SupabaseClient, employeeId: string, area: 'weekly' | 'billing', file: File): Promise<UploadedFile> {
  if (file.size > MAX_FILE_BYTES) throw new Error(`That file is larger than ${MAX_FILE_MB} MB.`);
  const path = `${employeeId}/${area}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const { error } = await sb.storage.from(FILE_BUCKET).upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false });
  if (error) throw new Error(error.message.includes('exceeded') ? `That file is larger than ${MAX_FILE_MB} MB.` : 'The file couldn’t be uploaded. Please try again.');
  return { path, name: file.name, type: file.type || null, size: file.size };
}

/** Opens a short-lived signed link that downloads the file under its original name (never renders it in the portal). */
export async function openPortalFile(sb: SupabaseClient, path: string, name: string) {
  const { data, error } = await sb.storage.from(FILE_BUCKET).createSignedUrl(path, 120, { download: name });
  if (error || !data?.signedUrl) throw new Error('Couldn’t open that file.');
  window.open(data.signedUrl, '_blank', 'noopener');
}

/** Removes an uploaded file, ignoring errors (used to clean up after a failed save or a replaced file). */
export async function removePortalFile(sb: SupabaseClient, path?: string | null) {
  if (path) await sb.storage.from(FILE_BUCKET).remove([path]).catch(() => undefined);
}
