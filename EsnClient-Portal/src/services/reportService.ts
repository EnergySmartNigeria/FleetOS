import api from './api';

export interface Report {
    id: string;
    title: string;
    type: string;
    category: string;
    format: string;
    status: string;
    url: string;
    downloadCount: number;
    fileSizeBytes: number;
    dateFrom: string;
    dateTo: string;
    region?: string | null;
    scheduledAt: string;
    userId: string;
    createdAt: string;
}

/**
 * Get all reports for the current authenticated user.
 * GET /client/reports
 */
export const getReports = async (): Promise<Report[]> => {
    const response = await api.get<Report[]>('/client/reports');
    return response.data;
};

export interface DashboardMetrics {
    reportsGenerated: number;
    reportsThisMonth: number;
    totalDownloads: number;
    scheduledReports: number;
    scheduledActive: number;
    storageUsedGb: number;
}

/**
 * Get dashboard KPIs.
 * GET /client/reports/dashboard
 */
export const getReportsDashboard = async (): Promise<DashboardMetrics> => {
    const response = await api.get<DashboardMetrics>('/client/reports/dashboard');
    return response.data;
};

/**
 * Get all scheduled reports.
 * GET /client/reports/scheduled
 */
export const getScheduledReports = async (): Promise<ScheduledReport[]> => {
    const response = await api.get<ScheduledReport[]>('/client/reports/scheduled');
    return response.data;
};

export interface ScheduledReport {
    id: string;
    templateId: string;
    format: string;
    frequency: string;
    recipients: string[];
    isActive: boolean;
    lastRunAt: string | null;
    nextRunAt: string | null;
    userId: string;
    createdAt: string;
    updatedAt: string;
}

export interface ReportTemplate {
    id: string;
    name: string;
    description: string;
    category: string;
    lastGenerated: string | null;
}

export interface GenerateReportDto {
    templateId: string;
    format?: string;
    dateFrom?: string;
    dateTo?: string;
    region?: string;
    scheduledAt?: string;
}

export interface CreateReportScheduleDto {
    templateId: string;
    format?: string;
    frequency: string;
    recipients: string[];
    isActive?: boolean;
}

/**
 * Get all available report templates.
 * GET /client/reports/templates
 */
export const getReportTemplates = async (): Promise<ReportTemplate[]> => {
    const response = await api.get<ReportTemplate[]>('/client/reports/templates');
    return response.data;
};

/**
 * Generate or schedule a report.
 * POST /client/reports/generate
 */
export const generateReport = async (data: GenerateReportDto): Promise<Report> => {
    const response = await api.post<Report>('/client/reports/generate', data);
    return response.data;
};

/**
 * Create a new scheduled report.
 * POST /client/reports/schedule
 */
export const createScheduledReport = async (data: CreateReportScheduleDto): Promise<ScheduledReport> => {
    const response = await api.post<ScheduledReport>('/client/reports/schedule', data);
    return response.data;
};

/**
 * Toggle active status of a scheduled report.
 * PATCH /client/reports/schedule/:id/toggle
 */
export const toggleScheduledReportStatus = async (id: string): Promise<ScheduledReport> => {
    const response = await api.patch<ScheduledReport>(`/client/reports/schedule/${id}/toggle`);
    return response.data;
};

/**
 * Download a report (increments counter).
 * POST /client/reports/:id/download
 */
export const downloadReport = async (id: string): Promise<any> => {
    const response = await api.post(`/client/reports/${id}/download`);
    return response.data;
};

/**
 * Share a report via email.
 * POST /client/reports/:id/share
 */
export const shareReport = async (id: string, recipients: string[]): Promise<{ success: boolean }> => {
    const response = await api.post<{ success: boolean }>(`/client/reports/${id}/share`, { recipients });
    return response.data;
};

/**
 * Delete a report from history.
 * DELETE /client/reports/:id
 */
export const deleteReport = async (id: string): Promise<{ success: boolean }> => {
    const response = await api.delete<{ success: boolean }>(`/client/reports/${id}`);
    return response.data;
};
