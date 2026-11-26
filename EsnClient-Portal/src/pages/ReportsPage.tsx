import React, { useState, useEffect } from 'react';
import { useAppSelector } from '@/store';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import ReportPreviewModal from '@/components/modals/ReportPreviewModal';
import { 
  getReports, 
  getReportsDashboard, 
  getScheduledReports, 
  getReportTemplates,
  generateReport,
  createScheduledReport,
  toggleScheduledReportStatus,
  downloadReport,
  shareReport,
  deleteReport
} from '@/services/reportService';
import type { 
  Report, 
  DashboardMetrics, 
  ScheduledReport,
  ReportTemplate,
  GenerateReportDto,
  CreateReportScheduleDto
} from '@/services/reportService';
import { exportTransactionReportCsv } from '@/utils/transactionReportExport';

const ReportsPage: React.FC = () => {
  const authUser = useAppSelector((state) => state.auth.user) as any;
  const lockedUserRegion: string | null = authUser?.region || null;
  const regionOptions: string[] = Array.isArray(authUser?.companyRegions) && authUser.companyRegions.length > 0
    ? authUser.companyRegions
    : ['Lagos', 'South-West', 'Abuja / FCT', 'Port Harcourt / South-South', 'North-West (Kano/Kaduna)', 'South-East (Enugu/Onitsha)', 'North-Central', 'North-East'];

  const [activeTab, setActiveTab] = useState('generate-reports');
  const [reportHistory, setReportHistory] = useState<Report[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [scheduledReportsList, setScheduledReportsList] = useState<ScheduledReport[]>([]);
  const [scheduledLoading, setScheduledLoading] = useState(false);
  const [scheduledError, setScheduledError] = useState<string | null>(null);
  const [templates, setTemplates] = useState<ReportTemplate[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);

  // Modal states for Viewing Report
  const [isViewing, setIsViewing] = useState(false);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [selectedReportData, setSelectedReportData] = useState<any>(null);
  const [viewLoading, setViewLoading] = useState(false);

  // Form states
  const [isGenerating, setIsGenerating] = useState(false);
  const [isScheduling, setIsScheduling] = useState(false);
  const [generateForm, setGenerateForm] = useState<GenerateReportDto>({
    templateId: '',
    format: 'PDF',
    ...(lockedUserRegion ? { region: lockedUserRegion } : {}),
  });
  const [scheduleForm, setScheduleForm] = useState<CreateReportScheduleDto>({
    templateId: '',
    format: 'PDF',
    frequency: 'weekly',
    recipients: [],
    isActive: true,
  });
  const [recipientInput, setRecipientInput] = useState('');
  const [historyFilters, setHistoryFilters] = useState({
    dateFrom: '',
    dateTo: '',
    templateId: '',
  });

  // Modal states for Sharing Report
  const [isSharing, setIsSharing] = useState(false);
  const [reportToShare, setReportToShare] = useState<Report | null>(null);
  const [shareRecipients, setShareRecipients] = useState<string[]>([]);
  const [shareEmailInput, setShareEmailInput] = useState('');
  const [isSendingShare, setIsSendingShare] = useState(false);

  useEffect(() => {
    getReportsDashboard()
      .then(setMetrics)
      .catch((err) => console.error('Failed to load dashboard metrics:', err));
    
    setTemplatesLoading(true);
    getReportTemplates()
      .then(setTemplates)
      .catch((err) => console.error('Failed to load templates:', err))
      .finally(() => setTemplatesLoading(false));
  }, []);

  useEffect(() => {
    if (activeTab === 'report-history') {
      setHistoryLoading(true);
      setHistoryError(null);
      getReports()
        .then(setReportHistory)
        .catch(() => setHistoryError('Failed to load reports.'))
        .finally(() => setHistoryLoading(false));
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'scheduled-reports') {
      fetchScheduledReports();
    }
  }, [activeTab]);

  const fetchHistory = () => {
    setHistoryLoading(true);
    setHistoryError(null);
    getReports()
      .then(setReportHistory)
      .catch(() => setHistoryError('Failed to load reports.'))
      .finally(() => setHistoryLoading(false));
  };

  const fetchScheduledReports = () => {
    setScheduledLoading(true);
    setScheduledError(null);
    getScheduledReports()
      .then(setScheduledReportsList)
      .catch(() => setScheduledError('Failed to load scheduled reports.'))
      .finally(() => setScheduledLoading(false));
  };

  const handleGenerateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!generateForm.templateId) return alert('Please select a report type');
    
    setIsGenerating(true);
    try {
      // Sanitize payload: remove empty strings for dates so backend gets undefined/optional
      const payload = { ...generateForm };
      if (!payload.dateFrom) delete payload.dateFrom;
      if (!payload.dateTo) delete payload.dateTo;
      
      await generateReport(payload);
      alert('Report generation started!');
      fetchHistory();
      setActiveTab('report-history');
    } catch (err) {
      alert('Failed to generate report');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleForm.templateId) return alert('Please select a report type');
    if (scheduleForm.recipients.length === 0) return alert('Please add at least one recipient');
    
    setIsScheduling(true);
    try {
      const payload = { ...scheduleForm };
      // Consistency Check: ensure values match backend enum expectations
      await createScheduledReport(payload);
      alert('Report scheduled successfully!');
      fetchHistory(); // Refresh metrics
      fetchScheduledReports();
      setActiveTab('scheduled-reports');
    } catch (err) {
      alert('Failed to schedule report');
    } finally {
      setIsScheduling(false);
    }
  };

  const handleToggleSchedule = async (id: string) => {
    try {
      await toggleScheduledReportStatus(id);
      fetchScheduledReports();
    } catch (err) {
      alert('Failed to update schedule status');
    }
  };

  const handleDownload = async (reportId: string) => {
    try {
      let result;
      try {
        result = await downloadReport(reportId);
      } catch (apiErr) {
        // If the backend API fails (e.g., 404 or not implemented),
        // fallback to using the data we already loaded for preview if it matches!
        if (selectedReport?.id === reportId && selectedReportData) {
          result = { data: selectedReportData };
        } else {
          throw apiErr;
        }
      }

      // If the backend returns an absolute file URL
      if (result?.report?.url && result.report.url.startsWith('http')) {
        window.open(result.report.url, '_blank');
      } else if (result?.data?.rows) {
        const reportObj = result.report || reportHistory.find(r => r.id === reportId) || selectedReport || { id: reportId, title: 'Transaction History', type: 'transaction-history' };
        if (reportObj.type === 'transaction-history' || reportObj.title?.toLowerCase().includes('transaction')) {
          exportTransactionReportCsv(reportObj, result.data);
          fetchHistory();
          return;
        }

        // Fallback to client-side CSV generation
        const rows = result.data.rows;
        if (rows.length === 0) {
          alert('No data available to download.');
          return;
        }
        const headers = Object.keys(rows[0]);
        const csvContent = [
          headers.join(','),
          ...rows.map((row: any) => headers.map(h => `"${row[h] || ''}"`).join(','))
        ].join('\n');
        
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', `report_${reportId}_${new Date().toISOString().split('T')[0]}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        alert('Download URL not available. Preview the report to see data.');
      }
      fetchHistory(); // Refresh to update download count
    } catch (err) {
      alert('Failed to download report. Please try again.');
      console.error(err);
    }
  };

  const handleViewReport = async (report: Report) => {
    setSelectedReport(report);
    setViewLoading(true);
    setIsViewing(true);
    try {
      const result = await downloadReport(report.id);
      setSelectedReportData(result.data);
    } catch (err) {
      alert('Failed to load report data');
      setIsViewing(false);
    } finally {
      setViewLoading(false);
    }
  };

  const handlePreview = async () => {
    if (!generateForm.templateId) return alert('Please select a report type');
    
    setIsGenerating(true);
    try {
      const payload = { ...generateForm };
      if (!payload.dateFrom) delete payload.dateFrom;
      if (!payload.dateTo) delete payload.dateTo;
      
      const report = await generateReport(payload);
      
      // If it's a new report, it might be processing. 
      // But for preview, we expect data or we'll show the state in modal.
      handleViewReport(report);
    } catch (err) {
      alert('Failed to generate preview');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDelete = async (reportId: string) => {
    if (!confirm('Are you sure you want to delete this report?')) return;
    try {
      await deleteReport(reportId);
      fetchHistory();
    } catch (err) {
      alert('Failed to delete report');
    }
  };

  const handleShareReport = (report: Report) => {
    setReportToShare(report);
    setShareRecipients([]);
    setIsSharing(true);
  };

  const addShareRecipient = () => {
    if (!shareEmailInput || !shareEmailInput.includes('@')) return;
    if (shareRecipients.includes(shareEmailInput)) return;
    setShareRecipients([...shareRecipients, shareEmailInput]);
    setShareEmailInput('');
  };

  const removeShareRecipient = (email: string) => {
    setShareRecipients(shareRecipients.filter(r => r !== email));
  };

  const handleShareSubmit = async () => {
    if (!reportToShare) return;
    if (shareRecipients.length === 0) return alert('Please add at least one recipient');

    setIsSendingShare(true);
    try {
      await shareReport(reportToShare.id, shareRecipients);
      alert('Report shared successfully!');
      setIsSharing(false);
    } catch (err) {
      alert('Failed to share report');
    } finally {
      setIsSendingShare(false);
    }
  };

  const handleScheduleAction = () => {
    if (!generateForm.templateId) return alert('Please select a report type first');
    setScheduleForm({
      ...scheduleForm,
      templateId: generateForm.templateId,
      format: generateForm.format || 'PDF'
    });
    setActiveTab('scheduled-reports');
    // Scroll to the schedule form
    setTimeout(() => {
      const element = document.getElementById('schedule-form-section');
      if (element) element.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const addRecipient = () => {
    if (!recipientInput || !recipientInput.includes('@')) return;
    if (scheduleForm.recipients.includes(recipientInput)) return;
    setScheduleForm({
      ...scheduleForm,
      recipients: [...scheduleForm.recipients, recipientInput]
    });
    setRecipientInput('');
  };

  const removeRecipient = (email: string) => {
    setScheduleForm({
      ...scheduleForm,
      recipients: scheduleForm.recipients.filter(r => r !== email)
    });
  };

  const tabs = [
    { id: 'generate-reports', label: 'Generate Reports' },
    { id: 'report-history', label: 'Report History' },
    { id: 'scheduled-reports', label: 'Scheduled Reports' },
    { id: 'templates', label: 'Templates' }
  ];

  return (
    <DashboardLayout>
      <PageHeader />
      <main className="flex-1 overflow-y-auto bg-gray-50">
        <div className="px-4 sm:px-6 lg:px-8 py-8">
          {/* Page Title */}
          <div className="mb-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Reports & Analytics</h2>
                <p className="text-sm text-gray-600 mt-1">Generate, schedule, and download comprehensive reports for all your fleet operations</p>
              </div>
              <div className="flex items-center gap-3">
                <button className="px-4 py-2 bg-white border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 flex items-center gap-2">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  Report Settings
                </button>
                {/* <button 
                  onClick={() => {
                    const firstCompleted = reportHistory.find(r => r.status === 'Completed');
                    if (firstCompleted) handleShareReport(firstCompleted);
                    else alert('No completed reports found to share');
                  }}
                  className="px-4 py-2 bg-white border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                  </svg>
                  Share Reports
                </button>
                <button className="px-4 py-2 bg-orange-500 text-white text-sm font-medium rounded-lg hover:bg-orange-600 flex items-center gap-2">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Custom Report
                </button> */}
              </div>
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
            {/* Reports Generated */}
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-600">Reports Generated</span>
                <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                  <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
              </div>
              <p className="text-3xl font-bold text-gray-900 mb-2">{metrics?.reportsGenerated ?? 0}</p>
              <div className="flex items-center gap-1 text-xs text-green-600">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                </svg>
                <span>{metrics?.reportsThisMonth !== undefined ? `+${metrics.reportsThisMonth} this month` : 'Updated recently'}</span>
              </div>
            </div>

            {/* Total Downloads */}
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-600">Total Downloads</span>
                <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                  <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                </div>
              </div>
              <p className="text-3xl font-bold text-gray-900 mb-2">{(metrics?.totalDownloads ?? 0).toLocaleString()}</p>
              <div className="flex items-center gap-1 text-xs text-green-600">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                </svg>
                <span>Lifetime downloads</span>
              </div>
            </div>

            {/* Scheduled Reports */}
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-600">Scheduled Reports</span>
                <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
                  <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
              </div>
              <p className="text-3xl font-bold text-gray-900 mb-2">{metrics?.scheduledReports ?? 0}</p>
              <div className="flex items-center gap-1 text-xs text-green-600">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{metrics?.scheduledActive !== undefined ? `${metrics.scheduledActive} active` : 'Active schedules'}</span>
              </div>
            </div>

            {/* Storage Used */}
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-600">Storage Used</span>
                <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center">
                  <svg className="w-5 h-5 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </div>
              </div>
              <p className="text-3xl font-bold text-gray-900 mb-2">{metrics?.storageUsedGb !== undefined ? `${metrics.storageUsedGb.toFixed(4)} GB` : '0 GB'}</p>
              <p className="text-xs text-gray-500">Cloud storage usage</p>
            </div>
          </div>

          {/* Tabs */}
          <div className="bg-white border border-gray-200 rounded-lg mb-6">
            <div className="border-b border-gray-200">
              <nav className="flex -mb-px">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === tab.id
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-gray-600 hover:text-gray-900 hover:border-gray-300'
                      }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </nav>
            </div>

            {/* Tab Content */}
            <div className="p-6">
              {activeTab === 'generate-reports' && (
                <div className="space-y-6">
                  {/* Generate New Report Form */}
                  <div>
                    <h3 className="text-base font-semibold text-gray-900 mb-4">Generate New Report</h3>
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-6">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                        {/* Report Type */}
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-2">Report Type</label>
                          <select 
                            value={generateForm.templateId}
                            onChange={(e) => setGenerateForm({ ...generateForm, templateId: e.target.value })}
                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-500 focus:outline-none focus:ring-2 focus:ring-orange-500"
                          >
                            <option value="">Select report type</option>
                            {templates.map(t => (
                              <option key={t.id} value={t.id}>{t.name}</option>
                            ))}
                          </select>
                        </div>

                        {/* Format */}
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-2">Format</label>
                          <select 
                            value={generateForm.format}
                            onChange={(e) => setGenerateForm({ ...generateForm, format: e.target.value })}
                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                          >
                            <option value="PDF">PDF Document</option>
                            <option value="EXCEL">Excel Spreadsheet</option>
                            <option value="CSV">CSV File</option>
                          </select>
                        </div>

                        {/* Region Scope */}
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-2">
                            Operating Region {lockedUserRegion && <span className="text-orange-600">(Locked)</span>}
                          </label>
                          <select
                            disabled={Boolean(lockedUserRegion)}
                            value={lockedUserRegion || generateForm.region || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setGenerateForm((prev) => {
                                const next = { ...prev };
                                if (val) next.region = val;
                                else delete next.region;
                                return next;
                              });
                            }}
                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:bg-gray-100"
                          >
                            {!lockedUserRegion && <option value="">All Regions (National)</option>}
                            {regionOptions.map((r) => (
                              <option key={r} value={r}>{r}</option>
                            ))}
                          </select>
                        </div>

                        {/* Date Range */}
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-2">Date Range</label>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="date"
                              value={generateForm.dateFrom}
                              onChange={(e) => setGenerateForm({ ...generateForm, dateFrom: e.target.value })}
                              className="px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-500 focus:outline-none focus:ring-2 focus:ring-orange-500"
                              placeholder="mm/dd/yyyy"
                            />
                            <input
                              type="date"
                              value={generateForm.dateTo}
                              onChange={(e) => setGenerateForm({ ...generateForm, dateTo: e.target.value })}
                              className="px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-500 focus:outline-none focus:ring-2 focus:ring-orange-500"
                              placeholder="mm/dd/yyyy"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex items-center gap-3">
                        <button 
                          onClick={handleGenerateSubmit}
                          disabled={isGenerating}
                          className="px-6 py-2 bg-orange-500 text-white text-sm font-medium rounded-lg hover:bg-orange-600 flex items-center gap-2 disabled:opacity-50"
                        >
                          {isGenerating ? (
                            <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                            </svg>
                          )}
                          Generate & Download
                        </button>
                        <button 
                          onClick={handlePreview}
                          disabled={isGenerating}
                          className="px-6 py-2 bg-white border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 flex items-center gap-2 disabled:opacity-50"
                        >
                          {isGenerating ? (
                            <span className="w-4 h-4 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                            </svg>
                          )}
                          Preview
                        </button>
                        <button 
                          onClick={handleScheduleAction}
                          className="px-6 py-2 bg-white border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 flex items-center gap-2"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                          Schedule
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Available Report Types */}
                  <div>
                    <h3 className="text-base font-semibold text-gray-900 mb-4">Available Report Types</h3>
                    {templatesLoading && <div className="py-8 text-center text-sm text-gray-500">Loading templates...</div>}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {templates.map((template) => (
                        <div 
                          key={template.id} 
                          onClick={() => {
                            setGenerateForm({ ...generateForm, templateId: template.id });
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className={`bg-white border rounded-lg p-4 hover:shadow-md transition-shadow cursor-pointer ${generateForm.templateId === template.id ? 'border-orange-500 ring-1 ring-orange-500' : 'border-gray-200'}`}
                        >
                          <div className="flex items-start gap-3 mb-3">
                            <div className="text-2xl">
                              {template.id === 'fleet-overview' ? '📊' : 
                               template.id === 'fuel-consumption' ? '⛽' :
                               template.id === 'vehicle-performance' ? '🚗' :
                               template.id === 'transaction-history' ? '📝' :
                               template.id === 'driver-behaviour' ? '🛡️' : '📄'}
                            </div>
                            <div className="flex-1">
                              <h4 className="text-sm font-semibold text-gray-900 mb-1">{template.name}</h4>
                              <p className="text-xs text-gray-600 mb-2 line-clamp-2">{template.description}</p>
                              <div className="flex items-center justify-between">
                                <span className="px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded">
                                  {template.category}
                                </span>
                                <span className="text-xs text-gray-500">
                                  {template.lastGenerated ? `Last: ${new Date(template.lastGenerated).toLocaleDateString()}` : 'Never'}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Report History Tab */}
              {activeTab === 'report-history' && (
                <div>
                  {/* Filters Bar */}
                  <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mb-6">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1.5">Report Type</label>
                        <select 
                          value={historyFilters.templateId}
                          onChange={(e) => setHistoryFilters({ ...historyFilters, templateId: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
                        >
                          <option value="">All Types</option>
                          {templates.map(t => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1.5">Date From</label>
                        <input
                          type="date"
                          value={historyFilters.dateFrom}
                          onChange={(e) => setHistoryFilters({ ...historyFilters, dateFrom: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1.5">Date To</label>
                        <input
                          type="date"
                          value={historyFilters.dateTo}
                          onChange={(e) => setHistoryFilters({ ...historyFilters, dateTo: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
                        />
                      </div>
                      <div>
                        <button 
                          onClick={() => setHistoryFilters({ dateFrom: '', dateTo: '', templateId: '' })}
                          className="w-full px-4 py-2 bg-white border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50"
                        >
                          Clear Filters
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Select All Checkbox */}
                  <div className="flex items-center gap-2 mb-4 pb-4 border-b border-gray-200">
                    <input
                      type="checkbox"
                      id="select-all"
                      className="w-4 h-4 rounded border-gray-300 text-orange-500 focus:ring-orange-500"
                    />
                    <label htmlFor="select-all" className="text-sm text-gray-600">Select all</label>
                  </div>

                  {/* Loading / Error / Empty states */}
                  {historyLoading && (
                    <div className="py-12 text-center text-sm text-gray-500">Loading reports...</div>
                  )}
                  {historyError && (
                    <div className="py-12 text-center text-sm text-red-500">{historyError}</div>
                  )}
                  {!historyLoading && !historyError && reportHistory.length === 0 && (
                    <div className="py-12 text-center text-sm text-gray-500">No reports found.</div>
                  )}

                  {/* Report History List */}
                  {!historyLoading && !historyError && (
                    <div className="space-y-4">
                      {reportHistory.filter(report => {
                        const matchesTemplate = !historyFilters.templateId || report.type === historyFilters.templateId || report.title.toLowerCase().includes(historyFilters.templateId.toLowerCase());
                        const reportDate = new Date(report.createdAt);
                        const matchesDateFrom = !historyFilters.dateFrom || reportDate >= new Date(historyFilters.dateFrom);
                        const matchesDateTo = !historyFilters.dateTo || reportDate <= new Date(historyFilters.dateTo + 'T23:59:59');
                        return matchesTemplate && matchesDateFrom && matchesDateTo;
                      }).map((report) => {
                        const isPdf = report.format?.toLowerCase() === 'pdf';
                        const isCompleted = report.status?.toLowerCase() === 'completed';
                        const fileSizeLabel = report.fileSizeBytes ? `${(report.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB` : '—';
                        const dateLabel = report.createdAt ? new Date(report.createdAt).toLocaleString() : '—';

                        return (
                          <div key={report.id} className="flex items-center justify-between p-4 bg-white border border-gray-200 rounded-lg hover:shadow-md transition-shadow">
                            <div className="flex items-center gap-4 flex-1">
                              {/* Checkbox */}
                              <input
                                type="checkbox"
                                className="w-4 h-4 rounded border-gray-300 text-orange-500 focus:ring-orange-500"
                              />

                              {/* File Icon */}
                              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${isPdf ? 'bg-red-100' : 'bg-green-100'}`}>
                                <svg className={`w-5 h-5 ${isPdf ? 'text-red-600' : 'text-green-600'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                </svg>
                              </div>

                              {/* Report Info */}
                              <div className="flex-1">
                                <h4 className="text-sm font-semibold text-gray-900 mb-1">{report.title}</h4>
                                <p className="text-xs text-gray-600">
                                  {report.category} • {dateLabel}
                                </p>
                              </div>
                            </div>

                            {/* Right Side */}
                            <div className="flex items-center gap-4">
                              <div className="text-right">
                                <p className="text-sm font-semibold text-gray-900">{fileSizeLabel}</p>
                                <p className="text-xs text-gray-500">{report.downloadCount} download{report.downloadCount !== 1 ? 's' : ''}</p>
                              </div>

                              <span className={`px-3 py-1 text-xs font-medium rounded-full ${
                                isCompleted ? 'bg-green-100 text-green-700' :
                                report.status?.toLowerCase() === 'processing' ? 'bg-blue-100 text-blue-700' :
                                'bg-gray-100 text-gray-700'
                              }`}>
                                {report.status}
                              </span>

                              <div className="flex items-center gap-2">
                                {isCompleted ? (
                                  <>
                                    <button
                                      onClick={() => handleDownload(report.id)}
                                      className="px-3 py-1.5 bg-white border border-gray-300 text-gray-700 text-xs font-medium rounded-lg hover:bg-gray-50 flex items-center gap-1"
                                    >
                                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                      </svg>
                                      Download
                                    </button>
                                    <button
                                      onClick={() => handleViewReport(report)}
                                      className="px-3 py-1.5 bg-white border border-gray-300 text-gray-700 text-xs font-medium rounded-lg hover:bg-gray-50 flex items-center gap-1"
                                    >
                                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                      </svg>
                                      View
                                    </button>
                                    <button
                                      onClick={() => handleShareReport(report)}
                                      className="px-3 py-1.5 bg-white border border-gray-300 text-gray-700 text-xs font-medium rounded-lg hover:bg-gray-50 flex items-center gap-1"
                                    >
                                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                                      </svg>
                                      Share
                                    </button>
                                  </>
                                ) : (
                                  <span className="px-3 py-1.5 text-xs text-gray-400">Pending</span>
                                )}
                                <button 
                                  onClick={() => handleDelete(report.id)}
                                  className="p-1.5 text-gray-400 hover:text-red-500 transition-colors"
                                >
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                  </svg>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Scheduled Reports Tab */}
              {activeTab === 'scheduled-reports' && (
                <div className="space-y-6">
                  {/* Scheduled Reports List */}
                  <div className="space-y-4">
                    {scheduledLoading && (
                      <div className="py-12 text-center text-sm text-gray-500">Loading scheduled reports...</div>
                    )}
                    {scheduledError && (
                      <div className="py-12 text-center text-sm text-red-500">{scheduledError}</div>
                    )}
                    {!scheduledLoading && !scheduledError && scheduledReportsList.length === 0 && (
                      <div className="py-12 text-center text-sm text-gray-500">No scheduled reports found.</div>
                    )}

                    {!scheduledLoading && !scheduledError && scheduledReportsList.map((report) => {
                      // Format templateId to title
                      const title = templates.find(t => t.id === report.templateId)?.name || 
                                   (report.templateId.charAt(0).toUpperCase() + report.templateId.slice(1).replace(/-/g, ' '));
                      const recipientsCount = report.recipients?.length || 0;
                      
                      return (
                        <div key={report.id} className="bg-white border border-gray-200 rounded-lg p-6 hover:shadow-md transition-shadow">
                          <div className="flex items-start justify-between mb-4">
                            <div className="flex-1">
                              <div className="flex items-center gap-3 mb-2">
                                <h3 className="text-base font-semibold text-gray-900">{title}</h3>
                                <span className={`px-3 py-1 text-xs font-medium rounded-full ${report.isActive ? 'bg-green-100 text-green-700' :
                                  'bg-gray-100 text-gray-700'
                                  }`}>
                                  {report.isActive ? 'Active' : 'Paused'}
                                </span>
                              </div>
                              <p className="text-sm text-gray-600">
                                {report.frequency.charAt(0).toUpperCase() + report.frequency.slice(1)} • {report.format}
                              </p>
                            </div>
                          </div>

                          {/* Details Grid */}
                          <div className="grid grid-cols-3 gap-6 mb-4">
                            <div>
                              <p className="text-xs text-gray-600 mb-1">Next Run</p>
                              <p className="text-sm font-medium text-gray-900">
                                {report.nextRunAt ? new Date(report.nextRunAt).toLocaleString() : 'Not scheduled'}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs text-gray-600 mb-1">Recipients</p>
                              <p className="text-sm font-medium text-gray-900">{recipientsCount} email(s)</p>
                            </div>
                            <div>
                              <p className="text-xs text-gray-600 mb-1">Last Run</p>
                              <p className="text-sm font-medium text-gray-900">
                                {report.lastRunAt ? new Date(report.lastRunAt).toLocaleString() : 'Never'}
                              </p>
                            </div>
                          </div>

                          {/* Action Buttons */}
                          <div className="flex items-center gap-2 pt-4 border-t border-gray-200">
                            <button className="px-4 py-2 bg-white border border-gray-300 text-gray-700 text-xs font-medium rounded-lg hover:bg-gray-50 flex items-center gap-1">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                              </svg>
                              Edit Schedule
                            </button>
                            <button className="px-4 py-2 bg-white border border-gray-300 text-gray-700 text-xs font-medium rounded-lg hover:bg-gray-50 flex items-center gap-1">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                              </svg>
                              Test Send
                            </button>
                            <button 
                              onClick={() => handleToggleSchedule(report.id)}
                              className={`px-4 py-2 text-xs font-medium rounded-lg flex items-center gap-1 ${report.isActive
                              ? 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200'
                              : 'bg-green-100 text-green-700 hover:bg-green-200'
                              }`}>
                              {report.isActive ? 'Pause' : 'Activate'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Schedule New Report Form */}
                  <div id="schedule-form-section" className="bg-white border border-gray-200 rounded-lg p-6">
                    <h3 className="text-base font-semibold text-gray-900 mb-4">Schedule New Report</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                      {/* Report Type */}
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-2">Report Type</label>
                        <select 
                          value={scheduleForm.templateId}
                          onChange={(e) => setScheduleForm({ ...scheduleForm, templateId: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-500 focus:outline-none focus:ring-2 focus:ring-orange-500"
                        >
                          <option value="">Select report</option>
                          {templates.map(t => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                          ))}
                        </select>
                      </div>

                      {/* Frequency */}
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-2">Frequency</label>
                        <select 
                          value={scheduleForm.frequency}
                          onChange={(e) => setScheduleForm({ ...scheduleForm, frequency: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-500 focus:outline-none focus:ring-2 focus:ring-orange-500"
                        >
                          <option value="daily">Daily</option>
                          <option value="weekly">Weekly</option>
                          <option value="monthly">Monthly</option>
                          <option value="quarterly">Quarterly</option>
                        </select>
                      </div>

                      {/* Email Recipients */}
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-2">Email Recipients</label>
                        <div className="flex gap-2">
                          <input
                            type="email"
                            value={recipientInput}
                            onChange={(e) => setRecipientInput(e.target.value)}
                            onKeyPress={(e) => e.key === 'Enter' && addRecipient()}
                            placeholder="Add email address"
                            className="flex-1 px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-500 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
                          />
                          <button 
                            onClick={addRecipient}
                            className="px-3 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
                          >
                            Add
                          </button>
                        </div>
                        {scheduleForm.recipients.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {scheduleForm.recipients.map(email => (
                              <span key={email} className="inline-flex items-center px-2 py-1 rounded bg-orange-100 text-orange-700 text-xs">
                                {email}
                                <button 
                                  onClick={() => removeRecipient(email)}
                                  className="ml-1 text-orange-400 hover:text-orange-600"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Schedule Button */}
                    <button 
                      onClick={handleScheduleSubmit}
                      disabled={isScheduling}
                      className="w-full px-4 py-3 bg-orange-500 text-white text-sm font-medium rounded-lg hover:bg-orange-600 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {isScheduling ? (
                        <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                          Schedule Report
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}


              {/* Templates Tab */}
              {activeTab === 'templates' && (
                <div className="space-y-6">
                  {/* Info Banner */}
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                        <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                      </div>
                      <div className="flex-1">
                        <h4 className="text-sm font-semibold text-blue-900 mb-1">Create custom report templates</h4>
                        <p className="text-sm text-blue-700">
                          Combine multiple data sources and create personalized analytics reports.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Available Templates Section */}
                  <div>
                    <h3 className="text-base font-semibold text-gray-900 mb-4">Available Templates</h3>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {/* Create New Template Card */}
                      <div className="bg-white border border-gray-200 rounded-lg p-6 hover:shadow-md transition-shadow">
                        <div className="flex flex-col items-center text-center">
                          <div className="w-16 h-16 bg-gray-100 rounded-lg flex items-center justify-center mb-4">
                            <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                          </div>
                          <h4 className="text-sm font-semibold text-gray-900 mb-2">Create New Template</h4>
                          <p className="text-xs text-gray-600 mb-4">Build a custom report template</p>
                          <button className="px-4 py-2 bg-white border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 w-full">
                            Start Building
                          </button>
                        </div>
                      </div>

                      {/* Template Cards */}
                      {templates.map((template) => (
                        <div key={template.id} className="bg-white border border-gray-200 rounded-lg p-6 hover:shadow-md transition-shadow">
                          <div className="flex flex-col h-full">
                            <div className="flex items-start justify-between mb-3">
                              <div className={`w-12 h-12 rounded-lg flex items-center justify-center text-2xl ${
                                template.category === 'Dashboard' ? 'bg-orange-100' : 
                                template.category === 'Analytics' ? 'bg-blue-100' : 'bg-green-100'
                                }`}>
                                {template.id === 'fleet-overview' ? '📊' : 
                                 template.id === 'fuel-consumption' ? '⛽' :
                                 template.id === 'vehicle-performance' ? '🚗' :
                                 template.id === 'driver-behaviour' ? '🛡️' : '📄'}
                              </div>
                            </div>
                            <h4 className="text-sm font-semibold text-gray-900 mb-2">{template.name}</h4>
                            <p className="text-xs text-gray-600 mb-4 flex-1">{template.description}</p>
                            <div className="flex items-center gap-2">
                              <button 
                                onClick={() => {
                                  setGenerateForm({ ...generateForm, templateId: template.id });
                                  setActiveTab('generate-reports');
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                className="flex-1 px-4 py-2 bg-white border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50"
                              >
                                Use Template
                              </button>
                              <button 
                                onClick={() => {
                                  setScheduleForm({ ...scheduleForm, templateId: template.id });
                                  setActiveTab('scheduled-reports');
                                }}
                                className="px-3 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Other Tabs - Placeholder */}
              {activeTab !== 'generate-reports' && activeTab !== 'report-history' && activeTab !== 'scheduled-reports' && activeTab !== 'templates' && (
                <div className="p-12 text-center">
                  <div className="text-gray-400 mb-4">
                    <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  </div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">
                    {tabs.find(t => t.id === activeTab)?.label}
                  </h3>
                  <p className="text-gray-600">This section is under development</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Report Viewer Modal */}
      {isViewing && selectedReport && (
        <ReportPreviewModal 
          report={selectedReport} 
          reportData={selectedReportData} 
          isLoading={viewLoading}
          onClose={() => { setIsViewing(false); setSelectedReport(null); setSelectedReportData(null); }}
        />
      )}

      {/* Share Report Modal */}
      {isSharing && reportToShare && (
        <div className="fixed inset-0 z-[60] overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen px-4 pt-4 pb-20 text-center sm:block sm:p-0">
            <div className="fixed inset-0 transition-opacity" aria-hidden="true" onClick={() => setIsSharing(false)}>
              <div className="absolute inset-0 bg-gray-500 opacity-75"></div>
            </div>

            <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>

            <div className="inline-block align-bottom bg-white rounded-2xl text-left overflow-hidden shadow-2xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full border border-gray-100">
              <div className="bg-white px-6 py-5 border-b border-gray-100">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-gray-900">Share Report</h3>
                  <button onClick={() => setIsSharing(false)} className="text-gray-400 hover:text-gray-600">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>

              <div className="p-6">
                <div className="mb-4">
                  <p className="text-sm font-medium text-gray-700 mb-1">Report to share</p>
                  <p className="text-sm text-gray-500 bg-gray-50 p-2 rounded-lg border border-gray-200">{reportToShare.title}</p>
                </div>

                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Recipient Emails</label>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="email"
                      value={shareEmailInput}
                      onChange={(e) => setShareEmailInput(e.target.value)}
                      onKeyPress={(e) => e.key === 'Enter' && addShareRecipient()}
                      placeholder="Enter email address"
                      className="flex-1 px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500"
                    />
                    <button 
                      onClick={addShareRecipient}
                      className="px-4 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-200"
                    >
                      Add
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-1">
                    {shareRecipients.map(email => (
                      <span key={email} className="inline-flex items-center px-2.5 py-1 rounded-full bg-orange-50 text-orange-700 text-xs font-medium border border-orange-100">
                        {email}
                        <button onClick={() => removeShareRecipient(email)} className="ml-1.5 text-orange-400 hover:text-orange-600">
                          <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                          </svg>
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bg-gray-50 px-6 py-4 flex justify-end gap-3">
                <button
                  onClick={() => setIsSharing(false)}
                  className="px-4 py-2 bg-white border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleShareSubmit}
                  disabled={isSendingShare || shareRecipients.length === 0}
                  className="px-6 py-2 bg-orange-600 text-white text-sm font-bold rounded-lg hover:bg-orange-700 disabled:opacity-50 flex items-center gap-2 shadow-md shadow-orange-100"
                >
                  {isSendingShare ? (
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                    </svg>
                  )}
                  Share Report
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default ReportsPage;
