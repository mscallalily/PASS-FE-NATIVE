import type { PickedFile } from '../components/ui';
import { api } from '../api/client';
import { toUploadFile } from '../api/upload';

export const WORKFLOW = 'school-directory-v1';
export const REGISTRATION_DRAFT_KEY = 'pass-registration-school-v1';
export type Session = { id: string; key: string };
export type DocumentKind = 'license' | 'or' | 'cr';
export type Check = { result: string; detail?: string; label?: string };
export type RegistrationStatus = {
  workflow_version?: string; email: string; email_verified: boolean; completed: boolean; expires_at: string;
  identity: { status: string; message: string; record: Record<string, string | number | null> | null } | null;
  license_processing: boolean;
  license: { status: string; message: string; fields: Record<string, string | null>; reasons: string[]; checks?: Record<string, Check> } | null;
  vehicle: { ready: boolean; documents: Partial<Record<'or' | 'cr', { status: string; message: string | null }>>;
    summary: Record<string, string | number | null>; problems: string[]; checks?: Record<string, Check> } | null;
};
export type Completion = { message: string; registration?: { rfid_message?: string }; user: { accountStatus: string } };
export function documentsReady(status: RegistrationStatus | null): boolean {
  return !!status?.email_verified && status.identity?.status === 'ready' && !status.license_processing
    && status.license?.status === 'passed' && status.vehicle?.ready === true;
}
export function sessionRequest<T>(session: Session, suffix = '', options: Parameters<typeof api>[1] = {}): Promise<T> {
  return api<T>(`/registration/sessions/${session.id}${suffix}`, {
    ...options, headers: { ...options.headers, 'X-Registration-Key': session.key },
  });
}
export function startRegistration(email: string) {
  return api<{ session_id: string; owner_key: string; data: RegistrationStatus; message: string }>('/registration/sessions', {
    json: { email: email.trim().toLowerCase() },
  });
}
export function uploadRegistrationDocument(session: Session, kind: DocumentKind, file: PickedFile) {
  if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 5 * 1024 * 1024)
    throw new Error('Choose a JPG or PNG photo of 5 MB or smaller.');
  const form = new FormData();
  if (kind !== 'license') form.append('document_type', kind);
  form.append(kind === 'license' ? 'license_file' : 'document', toUploadFile(file) as unknown as Blob, file.name);
  return sessionRequest<{ data: RegistrationStatus }>(session, kind === 'license' ? '/license' : '/vehicle-documents', { form, timeoutMs: 120000 });
}
export function completeRegistration(session: Session, password: string, confirmation: string, agree: boolean, confirmDocuments: boolean) {
  return api<Completion>('/register', { headers: { 'X-Registration-Key': session.key }, json: {
    session_id: session.id, workflow_version: WORKFLOW, password, password_confirmation: confirmation,
    agree, confirm_documents: confirmDocuments,
  } });
}
