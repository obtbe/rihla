import type { WorkspacePayload } from '../types/rihla';

let currentUserId = 'usr-owner-01';
let currentAgencyId = 'ag-albaraka-001';

export function setActiveSession(userId: string, agencyId = 'ag-albaraka-001') {
  currentUserId = userId;
  currentAgencyId = agencyId;
}

export function getActiveSession() {
  return { userId: currentUserId, agencyId: currentAgencyId };
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('x-user-id', currentUserId);
  headers.set('x-agency-id', currentAgencyId);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    let message = 'Une erreur est survenue.';
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore json parse
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getWorkspace: () => request<WorkspacePayload>('/api/workspace'),
  checkIsolation: () =>
    request<{
      agencyId: string;
      ownPilgrimsCount: number;
      otherAgenciesRecordsBlocked: number;
      crossTenantLeakDetected: boolean;
    }>('/api/security/isolation-check'),

  createTrip: (data: Record<string, unknown>) =>
    request('/api/trips', { method: 'POST', body: JSON.stringify(data) }),
  updateTrip: (id: string, data: Record<string, unknown>) =>
    request(`/api/trips/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  createPilgrim: (data: Record<string, unknown>) =>
    request('/api/pilgrims', { method: 'POST', body: JSON.stringify(data) }),
  bulkImportPilgrims: (trip_id: string, rows: Record<string, unknown>[]) =>
    request<{ count: number }>('/api/pilgrims/bulk', {
      method: 'POST',
      body: JSON.stringify({ trip_id, rows }),
    }),
  updatePilgrim: (id: string, data: Record<string, unknown>) =>
    request(`/api/pilgrims/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  addDocumentType: (data: Record<string, unknown>) =>
    request('/api/document-types', { method: 'POST', body: JSON.stringify(data) }),
  uploadDocument: (id: string, file_name: string, data_url: string) =>
    request(`/api/documents/${id}/upload`, {
      method: 'POST',
      body: JSON.stringify({ file_name, data_url }),
    }),
  reviewDocument: (id: string, status: 'validé' | 'refusé', rejection_reason?: string) =>
    request(`/api/documents/${id}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ status, rejection_reason }),
    }),
  getSignedDocumentUrl: (id: string) =>
    request<{ signedUrl: string; expiresInSeconds: number }>(`/api/documents/${id}/signed-url`),

  recordPayment: (data: Record<string, unknown>) =>
    request('/api/payments', { method: 'POST', body: JSON.stringify(data) }),
  addPaymentPlan: (data: Record<string, unknown>) =>
    request('/api/payment-plans', { method: 'POST', body: JSON.stringify(data) }),

  createRoom: (data: Record<string, unknown>) =>
    request('/api/rooms', { method: 'POST', body: JSON.stringify(data) }),
  assignRoom: (room_id: string, pilgrim_id: string) =>
    request('/api/room-assignments', {
      method: 'POST',
      body: JSON.stringify({ room_id, pilgrim_id }),
    }),

  createGroup: (data: Record<string, unknown>) =>
    request('/api/groups', { method: 'POST', body: JSON.stringify(data) }),
  assignGroup: (group_id: string, pilgrim_id: string) =>
    request('/api/group-assignments', {
      method: 'POST',
      body: JSON.stringify({ group_id, pilgrim_id }),
    }),

  updateAgency: (data: Record<string, unknown>) =>
    request('/api/agency', { method: 'PATCH', body: JSON.stringify(data) }),
  addUser: (data: Record<string, unknown>) =>
    request('/api/users', { method: 'POST', body: JSON.stringify(data) }),
  toggle2FA: (id: string, enabled: boolean) =>
    request(`/api/users/${id}/2fa`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }),
  createTemplate: (data: Record<string, unknown>) =>
    request('/api/templates', { method: 'POST', body: JSON.stringify(data) }),

  softDelete: (entityType: string, id: string) =>
    request(`/api/entities/${entityType}/${id}`, { method: 'DELETE' }),
  restoreEntity: (entityType: string, id: string) =>
    request('/api/restore', {
      method: 'POST',
      body: JSON.stringify({ entityType, id }),
    }),
  resetDemo: () => request('/api/demo/reset', { method: 'POST' }),
};
