import type { WorkspacePayload } from '../types/rihla';
import { localEngine } from './localEngine';

let currentUserId = 'usr-owner-01';
let currentAgencyId = 'ag-albaraka-001';
let backendMode: 'auto' | 'express' | 'local' = 'auto';

export function setActiveSession(userId: string, agencyId = 'ag-albaraka-001') {
  currentUserId = userId;
  currentAgencyId = agencyId;
}

export function getActiveSession() {
  return { userId: currentUserId, agencyId: currentAgencyId };
}

async function requestExpress<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('x-user-id', currentUserId);
  headers.set('x-agency-id', currentAgencyId);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('BACKEND_UNAVAILABLE');
  }
  backendMode = 'express';
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error || 'Une erreur est survenue.');
  }
  return res.json() as Promise<T>;
}

async function withFallback<T>(expressCall: () => Promise<T>, localCall: () => T): Promise<T> {
  if (backendMode === 'local') {
    return localCall();
  }
  try {
    const result = await expressCall();
    backendMode = 'express';
    return result;
  } catch (err) {
    if (backendMode === 'express' && err instanceof Error && err.message !== 'BACKEND_UNAVAILABLE') {
      throw err;
    }
    // Sur Netlify / hébergement statique sans serveur Node, basculer automatiquement sur le moteur local persisté
    backendMode = 'local';
    return localCall();
  }
}

export const api = {
  getWorkspace: () =>
    withFallback(
      () => requestExpress<WorkspacePayload>('/api/workspace'),
      () => localEngine.getWorkspace(currentUserId, currentAgencyId),
    ),

  checkIsolation: () =>
    withFallback(
      () =>
        requestExpress<{
          agencyId: string;
          ownPilgrimsCount: number;
          otherAgenciesRecordsBlocked: number;
          crossTenantLeakDetected: boolean;
        }>('/api/security/isolation-check'),
      () => localEngine.checkIsolation(currentUserId, currentAgencyId),
    ),

  createTrip: (data: Record<string, unknown>) =>
    withFallback(
      () => requestExpress('/api/trips', { method: 'POST', body: JSON.stringify(data) }),
      () => localEngine.createTrip(currentUserId, currentAgencyId, data),
    ),
  updateTrip: (id: string, data: Record<string, unknown>) =>
    withFallback(
      () => requestExpress(`/api/trips/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
      () => localEngine.updateTrip(currentUserId, currentAgencyId, id, data),
    ),

  createPilgrim: (data: Record<string, unknown>) =>
    withFallback(
      () => requestExpress('/api/pilgrims', { method: 'POST', body: JSON.stringify(data) }),
      () => localEngine.createPilgrim(currentUserId, currentAgencyId, data),
    ),
  bulkImportPilgrims: (trip_id: string, rows: Record<string, unknown>[]) =>
    withFallback(
      () =>
        requestExpress<{ count: number }>('/api/pilgrims/bulk', {
          method: 'POST',
          body: JSON.stringify({ trip_id, rows }),
        }),
      () => localEngine.bulkImportPilgrims(currentUserId, currentAgencyId, trip_id, rows),
    ),
  updatePilgrim: (id: string, data: Record<string, unknown>) =>
    withFallback(
      () => requestExpress(`/api/pilgrims/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
      () => localEngine.updatePilgrim(currentUserId, currentAgencyId, id, data),
    ),

  addDocumentType: (data: Record<string, unknown>) =>
    withFallback(
      () => requestExpress('/api/document-types', { method: 'POST', body: JSON.stringify(data) }),
      () => localEngine.addDocumentType(currentUserId, currentAgencyId, data),
    ),
  uploadDocument: (id: string, file_name: string, data_url: string) =>
    withFallback(
      () =>
        requestExpress(`/api/documents/${id}/upload`, {
          method: 'POST',
          body: JSON.stringify({ file_name, data_url }),
        }),
      () => localEngine.uploadDocument(currentUserId, currentAgencyId, id, file_name, data_url),
    ),
  reviewDocument: (id: string, status: 'validé' | 'refusé', rejection_reason?: string) =>
    withFallback(
      () =>
        requestExpress(`/api/documents/${id}/review`, {
          method: 'PATCH',
          body: JSON.stringify({ status, rejection_reason }),
        }),
      () => localEngine.reviewDocument(currentUserId, currentAgencyId, id, status, rejection_reason),
    ),
  getSignedDocumentUrl: (id: string) =>
    withFallback(
      () =>
        requestExpress<{ signedUrl: string; expiresInSeconds: number }>(
          `/api/documents/${id}/signed-url`,
        ),
      () => localEngine.getSignedDocumentUrl(currentUserId, currentAgencyId, id),
    ),

  recordPayment: (data: Record<string, unknown>) =>
    withFallback(
      () => requestExpress('/api/payments', { method: 'POST', body: JSON.stringify(data) }),
      () => localEngine.recordPayment(currentUserId, currentAgencyId, data),
    ),
  addPaymentPlan: (data: Record<string, unknown>) =>
    withFallback(
      () => requestExpress('/api/payment-plans', { method: 'POST', body: JSON.stringify(data) }),
      () => localEngine.addPaymentPlan(currentUserId, currentAgencyId, data),
    ),

  createRoom: (data: Record<string, unknown>) =>
    withFallback(
      () => requestExpress('/api/rooms', { method: 'POST', body: JSON.stringify(data) }),
      () => localEngine.createRoom(currentUserId, currentAgencyId, data),
    ),
  assignRoom: (room_id: string, pilgrim_id: string) =>
    withFallback(
      () =>
        requestExpress('/api/room-assignments', {
          method: 'POST',
          body: JSON.stringify({ room_id, pilgrim_id }),
        }),
      () => localEngine.assignRoom(currentUserId, currentAgencyId, room_id, pilgrim_id),
    ),

  createGroup: (data: Record<string, unknown>) =>
    withFallback(
      () => requestExpress('/api/groups', { method: 'POST', body: JSON.stringify(data) }),
      () => localEngine.createGroup(currentUserId, currentAgencyId, data),
    ),
  assignGroup: (group_id: string, pilgrim_id: string) =>
    withFallback(
      () =>
        requestExpress('/api/group-assignments', {
          method: 'POST',
          body: JSON.stringify({ group_id, pilgrim_id }),
        }),
      () => localEngine.assignGroup(currentUserId, currentAgencyId, group_id, pilgrim_id),
    ),

  updateAgency: (data: Record<string, unknown>) =>
    withFallback(
      () => requestExpress('/api/agency', { method: 'PATCH', body: JSON.stringify(data) }),
      () => localEngine.updateAgency(currentUserId, currentAgencyId, data),
    ),
  addUser: (data: Record<string, unknown>) =>
    withFallback(
      () => requestExpress('/api/users', { method: 'POST', body: JSON.stringify(data) }),
      () => localEngine.addUser(currentUserId, currentAgencyId, data),
    ),
  toggle2FA: (id: string, enabled: boolean) =>
    withFallback(
      () =>
        requestExpress(`/api/users/${id}/2fa`, {
          method: 'PATCH',
          body: JSON.stringify({ enabled }),
        }),
      () => localEngine.toggle2FA(currentUserId, currentAgencyId, id, enabled),
    ),
  createTemplate: (data: Record<string, unknown>) =>
    withFallback(
      () => requestExpress('/api/templates', { method: 'POST', body: JSON.stringify(data) }),
      () => localEngine.createTemplate(currentUserId, currentAgencyId, data),
    ),

  softDelete: (entityType: string, id: string) =>
    withFallback(
      () => requestExpress(`/api/entities/${entityType}/${id}`, { method: 'DELETE' }),
      () => localEngine.softDelete(currentUserId, currentAgencyId, entityType, id),
    ),
  restoreEntity: (entityType: string, id: string) =>
    withFallback(
      () =>
        requestExpress('/api/restore', {
          method: 'POST',
          body: JSON.stringify({ entityType, id }),
        }),
      () => localEngine.restoreEntity(currentUserId, currentAgencyId, entityType, id),
    ),
  resetDemo: () =>
    withFallback(
      () => requestExpress('/api/demo/reset', { method: 'POST' }),
      () => localEngine.resetDemo(currentUserId, currentAgencyId),
    ),
  exportAgencyBackup: () =>
    withFallback(
      () => requestExpress<WorkspacePayload>('/api/export/agency-backup'),
      () => localEngine.getWorkspace(currentUserId, currentAgencyId),
    ),
};
