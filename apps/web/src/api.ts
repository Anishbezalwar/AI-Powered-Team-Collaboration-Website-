const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export class ApiError extends Error {
  status: number;
  code?: string;
  waitSeconds?: number;
  requestId?: string;
  details?: unknown;

  constructor(
    message: string,
    status: number,
    extra: { code?: string; waitSeconds?: number; requestId?: string; details?: unknown } = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = extra.code;
    this.waitSeconds = extra.waitSeconds;
    this.requestId = extra.requestId;
    this.details = extra.details;
  }
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('auth_token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Anix-Csrf': '1',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (response.status === 204) {
    return {} as T;
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const detailText = Array.isArray(data.details) ? data.details.join(' ') : undefined;
    const message = detailText
      ? `${data.error || 'Error'}: ${detailText}`
      : data.message || data.error || `Request failed with status ${response.status}`;

    if (response.status === 401 && endpoint !== '/auth/login' && endpoint !== '/auth/me') {
      window.dispatchEvent(new CustomEvent('anix:session-expired'));
    }

    throw new ApiError(message, response.status, {
      code: data.code,
      waitSeconds: data.waitSeconds,
      requestId: data.requestId,
      details: data.details,
    });
  }

  return data as T;
}

export const api = {
  auth: {
    config: () => request<{ demoMode: boolean; registrationEnabled: boolean; mfaSupported: boolean }>('/auth/config'),
    login: (body: any) => request<any>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
    signup: (body: any) => request<any>('/auth/signup', { method: 'POST', body: JSON.stringify(body) }),
    logout: () => request<any>('/auth/logout', { method: 'POST' }),
    me: () => request<any>('/auth/me'),
    forgotPassword: (email: string) => request<any>('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
    resetPassword: (token: string, newPassword: string) =>
      request<any>('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, newPassword }) }),
    changePassword: (body: { currentPassword: string; newPassword: string; revokeOtherSessions?: boolean }) =>
      request<any>('/auth/change-password', { method: 'POST', body: JSON.stringify(body) }),
    updatePreferences: (theme: 'dark' | 'light') =>
      request<{ theme: 'dark' | 'light' }>('/auth/preferences', { method: 'PATCH', body: JSON.stringify({ theme }) }),
    getSessions: () => request<any[]>('/auth/sessions'),
    revokeSession: (id: string) => request<any>(`/auth/sessions/${id}/revoke`, { method: 'POST' }),
    revokeAllSessions: (includeCurrent = false) =>
      request<any>('/auth/sessions/revoke-all', { method: 'POST', body: JSON.stringify({ includeCurrent }) }),
    securityActivity: () => request<any[]>('/auth/security-activity'),
    setupMfa: () => request<any>('/auth/mfa/setup', { method: 'POST' }),
    enableMfa: (totpCode: string) => request<any>('/auth/mfa/enable', { method: 'POST', body: JSON.stringify({ totpCode }) }),
    disableMfa: (body: { password?: string; totpCode?: string }) =>
      request<any>('/auth/mfa/disable', { method: 'POST', body: JSON.stringify(body) }),
    recoveryCodeStatus: () => request<{ total: number; remaining: number }>('/auth/mfa/recovery-codes/status'),
    regenerateRecoveryCodes: (totpCode: string) =>
      request<{ recoveryCodes: string[] }>('/auth/mfa/recovery-codes/regenerate', {
        method: 'POST',
        body: JSON.stringify({ totpCode }),
      }),
    switchTenant: (tenantId: string) => request<any>('/auth/tenants/switch', { method: 'POST', body: JSON.stringify({ tenantId }) }),
  },
  projects: {
    list: () => request<any[]>('/projects'),
    get: (id: string) => request<any>(`/projects/${id}`),
    create: (body: any) => request<any>('/projects', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: any) => request<any>(`/projects/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    addMember: (projectId: string, userId: string) =>
      request<any>(`/projects/${projectId}/members`, { method: 'POST', body: JSON.stringify({ userId }) }),
    removeMember: (projectId: string, userId: string) =>
      request<any>(`/projects/${projectId}/members/${userId}`, { method: 'DELETE' }),
    listSprints: (projectId: string) => request<any[]>(`/projects/${projectId}/sprints`),
    createSprint: (projectId: string, body: any) =>
      request<any>(`/projects/${projectId}/sprints`, { method: 'POST', body: JSON.stringify(body) }),
    updateSprint: (sprintId: string, body: any) =>
      request<any>(`/projects/sprints/${sprintId}`, { method: 'PATCH', body: JSON.stringify(body) }),
    startSprint: (sprintId: string) => request<any>(`/projects/sprints/${sprintId}/start`, { method: 'POST' }),
    completeSprint: (sprintId: string, targetSprintId?: string) =>
      request<any>(`/projects/sprints/${sprintId}/complete`, { method: 'POST', body: JSON.stringify({ targetSprintId }) }),
  },
  issues: {
    list: (params?: Record<string, string>) => {
      const search = params ? '?' + new URLSearchParams(params).toString() : '';
      return request<any[]>(`/issues${search}`);
    },
    get: (id: string) => request<any>(`/issues/${encodeURIComponent(id)}`),
    create: (body: any) => request<any>('/issues', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: any) => request<any>(`/issues/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    bulkUpdate: (body: any) => request<any>('/issues/bulk', { method: 'POST', body: JSON.stringify(body) }),
    delete: (id: string) => request<any>(`/issues/${id}`, { method: 'DELETE' }),
    link: (id: string, body: any) => request<any>(`/issues/${id}/links`, { method: 'POST', body: JSON.stringify(body) }),
    addComment: (id: string, content: string) =>
      request<any>(`/issues/${id}/comments`, { method: 'POST', body: JSON.stringify({ content }) }),
    listAssignableMembers: (projectId: string) => request<any[]>(`/issues/assignable-members/${projectId}`),
    assignTask: (body: any) => request<any>('/issues/assign', { method: 'POST', body: JSON.stringify(body) }),
    listDrafts: () => request<any[]>('/issues/drafts'),
    saveDraft: (body: any) => request<any>('/issues/drafts', { method: 'POST', body: JSON.stringify(body) }),
    deleteDraft: (draftId: string) => request<any>(`/issues/drafts/${draftId}`, { method: 'DELETE' }),
    listMine: () => request<any[]>('/issues/mine/tasks'),
    listAssignedByMe: () => request<any[]>('/issues/assigned-by-me'),
  },
  notifications: {
    list: (category = 'all') => request<{ items: any[]; unreadCount: number }>(`/notifications?category=${encodeURIComponent(category)}`),
    markRead: (id: string) => request<any>(`/notifications/${id}/read`, { method: 'POST' }),
    markAllRead: () => request<any>('/notifications/read-all', { method: 'POST' }),
    clearRead: () => request<any>('/notifications/clear', { method: 'DELETE' }),
    getPreferences: () => request<any>('/notifications/preferences'),
    updatePreferences: (body: any) => request<any>('/notifications/preferences', { method: 'PATCH', body: JSON.stringify(body) }),
  },
  analytics: {
    get: (params?: Record<string, string>) => {
      const search = params ? '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => Boolean(v))).toString() : '';
      return request<any>(`/analytics${search}`);
    },
  },
  channels: {
    list: () => request<any[]>('/channels'),
    colleagues: () => request<any[]>('/channels/colleagues'),
    create: (body: any) => request<any>('/channels', { method: 'POST', body: JSON.stringify(body) }),
    markRead: (channelId: string) => request<any>(`/channels/${channelId}/read`, { method: 'POST' }),
    getMessages: (channelId: string, q?: string) =>
      request<any[]>(`/channels/${channelId}/messages${q ? `?q=${encodeURIComponent(q)}` : ''}`),
    sendMessage: (channelId: string, body: any) =>
      request<any>(`/channels/${channelId}/messages`, { method: 'POST', body: JSON.stringify(body) }),
    editMessage: (messageId: string, content: string) =>
      request<any>(`/channels/messages/${messageId}`, { method: 'PATCH', body: JSON.stringify({ content }) }),
    deleteMessage: (messageId: string) =>
      request<any>(`/channels/messages/${messageId}`, { method: 'DELETE' }),
    getReplies: (channelId: string, messageId: string) =>
      request<any[]>(`/channels/${channelId}/messages/${messageId}/replies`),
    togglePin: (messageId: string) => request<any>(`/channels/messages/${messageId}/pin`, { method: 'POST' }),
    createDm: (targetUserId: string) => request<any>('/channels/dm', { method: 'POST', body: JSON.stringify({ targetUserId }) }),
    getMembers: (channelId: string) => request<any[]>(`/channels/${channelId}/members`),
    toggleReaction: (messageId: string, emoji: string) =>
      request<any>(`/channels/messages/${messageId}/reactions`, { method: 'POST', body: JSON.stringify({ emoji }) }),
    convertToIssue: (messageId: string, body: any) =>
      request<any>(`/channels/messages/${messageId}/convert-to-issue`, { method: 'POST', body: JSON.stringify(body) }),
  },
  meetings: {
    list: () => request<any[]>('/meetings'),
    create: (body: any) => request<any>('/meetings', { method: 'POST', body: JSON.stringify(body) }),
    get: (id: string) => request<any>(`/meetings/${id}`),
    iceConfig: (id: string) => request<{ iceServers: RTCIceServer[]; turnConfigured: boolean }>(`/meetings/${id}/ice-config`),
    join: (id: string) => request<any>(`/meetings/${id}/join`, { method: 'POST' }),
    leave: (id: string) => request<any>(`/meetings/${id}/leave`, { method: 'POST' }),
    updateState: (id: string, body: any) => request<any>(`/meetings/${id}/state`, { method: 'PATCH', body: JSON.stringify(body) }),
    updateTranscriptionConsent: (id: string, consented: boolean) =>
      request<any>(`/meetings/${id}/transcription-consent`, { method: 'PATCH', body: JSON.stringify({ consented }) }),
    end: (id: string) => request<any>(`/meetings/${id}/end`, { method: 'POST' }),
    saveNotes: (id: string, body: any) => request<any>(`/meetings/${id}/save-notes`, { method: 'POST', body: JSON.stringify(body) }),
    updateNotes: (id: string, body: any) => request<any>(`/meetings/${id}/notes`, { method: 'PATCH', body: JSON.stringify(body) }),
  },
  documents: {
    listSpaces: () => request<any[]>('/documents/spaces'),
    createSpace: (body: any) => request<any>('/documents/spaces', { method: 'POST', body: JSON.stringify(body) }),
    list: (spaceId?: string) => request<any[]>(`/documents${spaceId ? `?spaceId=${spaceId}` : ''}`),
    get: (id: string) => request<any>(`/documents/${id}`),
    create: (body: any) => request<any>('/documents', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: any) => request<any>(`/documents/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    toggleFavorite: (id: string) => request<{ isFavorite: boolean }>(`/documents/${id}/favorite`, { method: 'PATCH' }),
    delete: (id: string) => request<any>(`/documents/${id}`, { method: 'DELETE' }),
    listVersions: (id: string) => request<any[]>(`/documents/${id}/versions`),
    restoreVersion: (id: string, versionNumber: number) =>
      request<any>(`/documents/${id}/versions/${versionNumber}/restore`, { method: 'POST' }),
  },
  admin: {
    listUsers: () => request<any[]>('/admin/users'),
    listInvitations: () => request<any[]>('/admin/invitations'),
    inviteUser: (body: any) => request<any>('/admin/users/invite', { method: 'POST', body: JSON.stringify(body) }),
    updateRole: (userId: string, role: string) =>
      request<any>(`/admin/users/${userId}/role`, { method: 'PATCH', body: JSON.stringify({ role }) }),
    updateUserStatus: (userId: string, isActive: boolean) =>
      request<any>(`/admin/users/${userId}/status`, { method: 'PATCH', body: JSON.stringify({ isActive }) }),
    removeUser: (userId: string) => request<any>(`/admin/users/${userId}`, { method: 'DELETE' }),
    getTenant: () => request<any>('/admin/tenant'),
    updateTenant: (body: { name: string; slug?: string }) =>
      request<any>('/admin/tenant', { method: 'PATCH', body: JSON.stringify(body) }),
    getAuditEvents: (params?: Record<string, string>) => {
      const search = params ? '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => Boolean(v))).toString() : '';
      return request<any[]>(`/admin/audit-events${search}`);
    },
    exportAuditCsvUrl: (params?: Record<string, string>) => {
      const search = params ? '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => Boolean(v))).toString() : '';
      return `${API_BASE}/admin/audit-events/export${search}`;
    },
    verifyAudit: () => request<any>('/admin/audit-verify'),
    runPenetrationTest: () => request<any>('/admin/penetration-test', { method: 'POST' }),
  },
  search: {
    query: (q: string) =>
      request<{
        projects: any[];
        issues: any[];
        channels: any[];
        messages: any[];
        documents: any[];
        people: any[];
      }>(`/search?q=${encodeURIComponent(q)}`),
  },
};
