import type { Advertisement, AdvertisementAnalytics } from '../../../types/advertisement';
import { apiFetch } from '../../../utils/api';

// Helper to construct query string from params object
function getQueryString(params: Record<string, any> = {}): string {
  const cleanParams: Record<string, string> = {};
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      cleanParams[key] = String(value);
    }
  });
  const query = new URLSearchParams(cleanParams).toString();
  return query ? `?${query}` : '';
}

export type BroadcastChannel = 'IN_APP' | 'EMAIL' | 'PUSH';

export interface BroadcastChannelResult {
  total: number;
  sent: number;
  failed: number;
  /** Nothing to send to, such as no phone. */
  skipped: number;
  waiting: number;
  via: Record<string, number>;
  reasons: { status: string; reason: string; count: number }[];
}

export interface Broadcast {
  id: string;
  subject: string;
  message: string;
  targetAudience: string;
  channels: BroadcastChannel[];
  /** null when an old broadcast did not record it. */
  totalRecipients: number | null;
  created_at: string;
  /** null for broadcasts from before results were recorded. */
  results: Partial<Record<BroadcastChannel, BroadcastChannelResult>> | null;
  finished: boolean;
  lastProgressAt: string | null;
}

export type CompanyView = 'waiting' | 'changes' | 'verified' | 'rejected' | 'all';

/** An employer's company with everything they gave us. */
export interface CompanyCheck {
  employer_id: string;
  name: string;
  gst_number: string | null;
  contact_person: string;
  account_email: string;
  account_phone: string | null;
  account_status: string;
  registered_at: string;
  logo: string | null;
  website: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  midc_zone: string | null;
  industry: string | null;
  company_type: string | null;
  description: string | null;
  verified: boolean;
  verified_at: string | null;
  verified_by_name: string | null;
  rejected_at: string | null;
  reject_reason: string | null;
  job_count: number;
  /** Other companies and accounts with this name, or with the new name that waits. */
  same_name_count: number;
  change: {
    id: string;
    oldName: string | null;
    newName: string | null;
    oldGstNumber: string | null;
    newGstNumber: string | null;
    requestedAt: string;
  } | null;
}

export interface CompanyList {
  data: CompanyCheck[];
  total: number;
  counts: Record<CompanyView, number>;
}

export class AdminApiService {
  // Stats
  static async getDashboard() {
    const res = await apiFetch('/api/v1/admin/dashboard');
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch dashboard data');
    return json.data;
  }

  static async getJobStats(): Promise<{ total: number; pending: number; approved: number; rejected: number; today: number }> {
    const res = await apiFetch('/api/v1/admin/jobs/stats');
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch the job counts');
    return json.data;
  }

  /** What jobs really use, for the filter lists. */
  static async getJobFilters(): Promise<{ industries: string[]; jobTypes: string[]; employers: string[] }> {
    const res = await apiFetch('/api/v1/admin/jobs/filters');
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch the job filters');
    return json.data;
  }

  /** How many jobs, advertisements, reports and companies wait for an admin. */
  static async getPendingCounts(): Promise<{ jobs: number; advertisements: number; reports: number; companies: number }> {
    const res = await apiFetch('/api/v1/admin/pending-counts');
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch the waiting counts');
    return json.data;
  }

  // Company checks
  static async getCompanies(params: { view: CompanyView; search?: string; page?: number; limit?: number }): Promise<CompanyList> {
    const res = await apiFetch(`/api/v1/admin/companies${getQueryString(params)}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch the companies');
    return json.data;
  }

  private static async decideCompany(path: string, body: Record<string, unknown>): Promise<void> {
    const res = await apiFetch(`/api/v1/admin/companies/${path}`, { method: 'PATCH', body: JSON.stringify(body) });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'The company could not be changed');
  }

  /** Sends what is on the screen, so the server refuses when the employer has changed it since. */
  static verifyCompany(company: CompanyCheck) {
    return this.decideCompany(`${company.employer_id}/verify`, { name: company.name, gstNumber: company.gst_number });
  }

  /** Turns a company down, or takes the badge off a verified one. */
  static rejectCompany(employerId: string, reason: string) {
    return this.decideCompany(`${employerId}/reject`, { reason });
  }

  static approveCompanyChange(changeId: string) {
    return this.decideCompany(`changes/${changeId}/approve`, {});
  }

  static rejectCompanyChange(changeId: string, reason: string) {
    return this.decideCompany(`changes/${changeId}/reject`, { reason });
  }

  // Users CRUD
  static async getUsers(params: any = {}) {
    const res = await apiFetch(`/api/v1/admin/users${getQueryString(params)}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch users');
    return json.data; // { data: User[], total, page, limit }
  }

  static async getUser(id: string) {
    const res = await apiFetch(`/api/v1/admin/users/${id}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch user details');
    return json.data;
  }

  static async updateUserStatus(id: string, status: 'ACTIVE' | 'INACTIVE' | 'BLOCKED') {
    const res = await apiFetch(`/api/v1/admin/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to update user status');
    return json;
  }

  static async deleteUser(id: string) {
    const res = await apiFetch(`/api/v1/admin/users/${id}`, {
      method: 'DELETE'
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to delete user');
    return json;
  }

  // Specialized User management
  static async getEmployers(params: any = {}) {
    const res = await apiFetch(`/api/v1/admin/employers${getQueryString(params)}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch employers');
    return json.data;
  }

  static async getWorkers(params: any = {}) {
    const res = await apiFetch(`/api/v1/admin/workers${getQueryString(params)}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch workers');
    return json.data;
  }

  // Job Listing & Approvals
  static async getJobs(params: any = {}) {
    const res = await apiFetch(`/api/v1/admin/jobs${getQueryString(params)}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch jobs');
    return json.data;
  }

  static async getJob(id: string) {
    const res = await apiFetch(`/api/v1/admin/jobs/${id}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch job details');
    return json.data;
  }

  static async approveJob(id: string) {
    const res = await apiFetch(`/api/v1/admin/jobs/${id}/approve`, {
      method: 'PATCH'
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to approve job');
    return json.data;
  }

  static async rejectJob(id: string, reason: string) {
    const res = await apiFetch(`/api/v1/admin/jobs/${id}/reject`, {
      method: 'PATCH',
      body: JSON.stringify({ reason })
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to reject job');
    return json.data;
  }

  static async unpublishJob(id: string, reason?: string) {
    const res = await apiFetch(`/api/v1/admin/jobs/${id}/unpublish`, {
      method: 'PATCH',
      body: JSON.stringify({ reason })
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to unpublish job');
    return json.data;
  }

  static async deleteJob(id: string, reason?: string) {
    const res = await apiFetch(`/api/v1/admin/jobs/${id}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason })
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to delete job');
    return json;
  }

  // Categories CRUD
  static async getCategories() {
    const res = await apiFetch('/api/v1/admin/categories');
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch categories');
    return json.data;
  }

  static async createCategory(data: { name: string; icon: string }) {
    const res = await apiFetch('/api/v1/admin/categories', {
      method: 'POST',
      body: JSON.stringify(data)
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to create category');
    return json.data;
  }

  static async updateCategory(id: string, data: { name: string; icon: string; status: 'ACTIVE' | 'INACTIVE' }) {
    const res = await apiFetch(`/api/v1/admin/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to update category');
    return json.data;
  }

  static async deleteCategory(id: string) {
    const res = await apiFetch(`/api/v1/admin/categories/${id}`, {
      method: 'DELETE'
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to delete category');
    return json;
  }

  // Skills CRUD
  static async getSkills() {
    const res = await apiFetch('/api/v1/admin/skills');
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch skills');
    return json.data;
  }

  static async createSkill(data: { name: string }) {
    const res = await apiFetch('/api/v1/admin/skills', {
      method: 'POST',
      body: JSON.stringify(data)
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to create skill');
    return json.data;
  }

  static async updateSkill(id: string, data: { name: string; status: 'ACTIVE' | 'INACTIVE' }) {
    const res = await apiFetch(`/api/v1/admin/skills/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to update skill');
    return json.data;
  }

  static async deleteSkill(id: string) {
    const res = await apiFetch(`/api/v1/admin/skills/${id}`, {
      method: 'DELETE'
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to delete skill');
    return json;
  }

  // Reports
  static async getReports(params: any = {}) {
    const res = await apiFetch(`/api/v1/admin/reports${getQueryString(params)}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch reports');
    const reportsList = Array.isArray(json.data) ? json.data : (Array.isArray(json.data?.data) ? json.data.data : []);
    const totalCount = typeof json.total === 'number' ? json.total : (typeof json.data?.total === 'number' ? json.data.total : reportsList.length);
    return {
      data: reportsList,
      total: totalCount,
      page: json.page || json.data?.page || 1,
      limit: json.limit || json.data?.limit || 10,
    };
  }

  static async listReports(params: any = {}) {
    return this.getReports(params);
  }

  static async resolveReport(id: string, action: 'resolve' | 'ignore' | 'delete_content' | 'suspend_user' | 'unpublish_content') {
    const res = await apiFetch(`/api/v1/admin/reports/${id}/resolve`, {
      method: 'PATCH',
      body: JSON.stringify({ action })
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to resolve report');
    return json;
  }

  // Settings
  static async getSettings() {
    const res = await apiFetch('/api/v1/admin/settings');
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch system settings');
    return json.data;
  }

  static async updateSettings(settings: Record<string, string>) {
    const res = await apiFetch('/api/v1/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(settings)
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to update system settings');
    return json;
  }

  // Audit Logs
  static async getAuditLogs(params: any = {}) {
    const res = await apiFetch(`/api/v1/admin/audit${getQueryString(params)}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch audit logs');
    return json.data;
  }

  // Broadcast System
  static async getBroadcastHistory(params: any = {}): Promise<{ data: Broadcast[]; total: number }> {
    const res = await apiFetch(`/api/v1/admin/broadcast/history${getQueryString(params)}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch broadcast history');
    return json.data;
  }

  /** The categories and trades that a broadcast to one group of workers can go to. */
  static async getWorkerCategories(): Promise<string[]> {
    const res = await apiFetch('/api/v1/admin/broadcast/worker-categories');
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch the worker categories');
    return json.data;
  }

  static async broadcastNotifications(data: {
    targetAudience: 'ALL' | 'WORKERS' | 'EMPLOYERS' | 'CATEGORY_WORKERS' | 'ME';
    category?: string;
    channels: ('IN_APP' | 'EMAIL' | 'PUSH')[];
    subject: string;
    message: string;
    actionLink?: string;
  }) {
    const res = await apiFetch('/api/v1/admin/broadcast', {
      method: 'POST',
      body: JSON.stringify(data)
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to dispatch broadcast');
    return json.data as Broadcast;
  }

  static async getBroadcast(id: string): Promise<Broadcast> {
    const res = await apiFetch(`/api/v1/admin/broadcast/${id}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch the broadcast');
    return json.data;
  }

  // Support tickets
  private static async support<T>(url: string, failure: string, options: RequestInit = {}): Promise<T> {
    const res = await apiFetch(url, options);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || failure);
    return json.data;
  }

  /** The newest `count` tickets that match, asked for in parts because the server sends at most 200 at once. */
  static async getTickets(filters: Record<string, string>, count: number): Promise<{ tickets: any[]; total: number }> {
    const tickets: any[] = [];
    let total = 0;
    do {
      const params = getQueryString({ ...filters, limit: Math.min(200, count - tickets.length), offset: tickets.length });
      const res = await apiFetch(`/api/admin/support${params}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Failed to load the support tickets');
      tickets.push(...json.data);
      total = json.total;
      if (!json.data.length) break;
    } while (tickets.length < Math.min(count, total));
    return { tickets, total };
  }

  static getSupportAnalytics() {
    return this.support<any>('/api/admin/support/analytics', 'Failed to load the ticket counts');
  }

  static getTicket(id: string) {
    return this.support<{ ticket: any; messages: any[] }>(`/api/support/tickets/${id}`, 'Failed to load the conversation');
  }

  static replyToTicket(reply: { ticketId: string; message: string; attachmentBase64?: string; attachmentName?: string }) {
    return this.support('/api/admin/support/reply', 'Failed to send the reply', { method: 'POST', body: JSON.stringify(reply) });
  }

  /** An empty adminId takes the ticket away from whoever has it. */
  static assignTicket(ticketId: string, adminId: string) {
    return this.support('/api/admin/support/assign', 'Failed to assign the ticket', { method: 'POST', body: JSON.stringify({ ticketId, adminId }) });
  }

  static updateTicket(id: string, change: { status?: string; priority?: string }) {
    return this.support(`/api/admin/support/${id}`, 'Failed to update the ticket', { method: 'PATCH', body: JSON.stringify(change) });
  }

  static deleteTicket(id: string) {
    return this.support(`/api/admin/support/${id}`, 'Failed to delete the ticket', { method: 'DELETE' });
  }

  // Advertisement banners
  private static async ads<T>(path: string, failure: string, options: RequestInit = {}): Promise<T> {
    const res = await apiFetch(`/api/v1/admin/advertisements${path}`, options);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || failure);
    return json.data;
  }

  static getAdvertisements() {
    return this.ads<Advertisement[]>('', 'Failed to load the advertisements');
  }

  static getAdvertisementAnalytics() {
    return this.ads<AdvertisementAnalytics>('/analytics', 'Failed to load the advertisement counts');
  }

  static createAdvertisement(banner: Record<string, unknown>) {
    return this.ads<Advertisement>('', 'Failed to create the banner', { method: 'POST', body: JSON.stringify(banner) });
  }

  static changeAdvertisement(id: string, action: 'approve' | 'reject' | 'unpublish', body: Record<string, unknown>) {
    return this.ads<Advertisement>(`/${id}/${action}`, `Failed to ${action} the advertisement`, { method: 'PATCH', body: JSON.stringify(body) });
  }

  static deleteAdvertisement(id: string) {
    return this.ads<unknown>(`/${id}`, 'Failed to delete the advertisement', { method: 'DELETE' });
  }
}
