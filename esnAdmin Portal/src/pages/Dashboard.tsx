import React, { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { CreditCard, Wallet, Activity, Building2, Car, Radio, Cpu } from 'lucide-react';
import {
  Sidebar,
  DashboardHeader,
  StatsCard,
  TransactionTable
} from '../components/ui';
import QuickActionsGrid from '../components/dashboard/QuickActionsGrid';
import ActivityFeed from '../components/dashboard/ActivityFeed';
import { TopCompaniesChart, SuccessRateChart, FuelTypeDonut } from '../components/dashboard/DashboardCharts';
import { KeyLocations, SystemHealth, ActionableInsights } from '../components/dashboard/MonitoringWidgets';
import { RealTimeMonitoringKPI, RecentAlerts } from '../components/dashboard/RightSidebar';
import CompanyPage from '../components/pages/CompanyPage';
import UsersPage from '../components/pages/UsersPage';
import ReportsPage from '../components/pages/ReportsPage';
import InvoicePage from '../components/pages/InvoicePage';
import CardActivityPage from '../components/pages/CardActivityPage';
import CardManagementPage from '../components/pages/CardManagementPage';
import VehicleManagementPage from '../components/pages/VehicleManagementPage';
import MaintenanceVendorsPage from '../components/pages/MaintenanceVendorsPage';
import RegionalFuelPricesPage from '../components/pages/RegionalFuelPricesPage';
import IntegrationsDirectoryPage from '../components/pages/IntegrationsDirectoryPage';
import ProfilePage from '../components/pages/ProfilePage';
import SettingsPage from '../components/pages/SettingsPage';
import FraudOversightPage from '../components/pages/FraudOversightPage';
import UserAuditTrailPage from '../components/pages/UserAuditTrailPage';
import ClientOnboardingPage from '../components/pages/ClientOnboardingPage';
import AnalyticsPage from '../components/pages/AnalyticsPage';
import ApiMonitorPage from '../components/pages/ApiMonitorPage';
import ResearchEngineeringLabPage from '../components/pages/ResearchEngineeringLabPage';
import AdminDeviceHealthPanel from '../components/dashboard/AdminDeviceHealthPanel';
import InnovationDropInBanner from '../components/dashboard/InnovationDropInBanner';
import { useAdminProduct } from '../context/AdminProductContext';
import {
  apiService,
  type AdminDashboardSummary,
  type AdminDashboardAnalytics,
  type AdminVehicleRecord,
  type AdminCompanyRecord,
} from '../services/api';
import '../components/dashboard/DashboardStyles.css';

const Dashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const { isLiteMode } = useAdminProduct();
  const [activeMenuItem, setActiveMenuItem] = useState('overview');
  const [showDashboard, setShowDashboard] = useState(true);
  const [summary, setSummary] = useState<AdminDashboardSummary | null>(null);
  const [analytics, setAnalytics] = useState<AdminDashboardAnalytics | null>(null);
  const [isLoadingSummary, setIsLoadingSummary] = useState(true);
  const [liteVehicles, setLiteVehicles] = useState<AdminVehicleRecord[]>([]);
  const [liteCompaniesCount, setLiteCompaniesCount] = useState(0);
  const [loadingLite, setLoadingLite] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setIsLoadingSummary(true);
        const [summaryData, analyticsData] = await Promise.all([
          apiService.getDashboardSummary(),
          apiService.getAnalytics()
        ]);
        console.log('[Dashboard] Summary Data:', summaryData);
        console.log('[Dashboard] Analytics Data:', analyticsData);
        setSummary(summaryData);
        setAnalytics(analyticsData);
      } catch (error) {
        console.error('Failed to fetch dashboard data:', error);
      } finally {
        setIsLoadingSummary(false);
      }
    };

    if (showDashboard) {
      fetchData();
    }
  }, [showDashboard]);

  // Load FleetOS Lite telemetry-only overview data whenever Lite mode is active
  useEffect(() => {
    if (!isLiteMode) return;
    let active = true;
    const loadLiteOverview = async () => {
      try {
        setLoadingLite(true);
        const [allCompanies, allVehicles] = await Promise.all([
          apiService.getAdminCompanies(),
          apiService.getAdminVehicles(),
        ]);
        if (!active) return;
        const liteComps = (Array.isArray(allCompanies) ? allCompanies : []).filter(
          (c: AdminCompanyRecord) => (c.preferences as any)?.productTier === 'FLEETOS_LITE'
        );
        const liteCompIds = new Set(liteComps.map((c) => c.id));
        const filteredVehs = (Array.isArray(allVehicles) ? allVehicles : []).filter((v) =>
          liteCompIds.has(v.companyId)
        );
        setLiteCompaniesCount(liteComps.length);
        setLiteVehicles(filteredVehs);
      } catch {
        // non-blocking
      } finally {
        if (active) setLoadingLite(false);
      }
    };
    loadLiteOverview();
    return () => {
      active = false;
    };
  }, [isLiteMode, activeMenuItem]);

  useEffect(() => {
    const handleNavigate = ((e: CustomEvent<string>) => {
      setActiveMenuItem(e.detail);
      setShowDashboard(e.detail === 'overview');
    }) as EventListener;
    
    window.addEventListener('navigate-dashboard', handleNavigate);
    return () => {
      window.removeEventListener('navigate-dashboard', handleNavigate);
    };
  }, []);

  // If switching to FleetOS Lite while on a Full-Suite-only card page, jump back to Overview
  useEffect(() => {
    if (isLiteMode && ['card-management', 'card-activity', 'fuel-prices'].includes(activeMenuItem)) {
      setActiveMenuItem('overview');
      setShowDashboard(true);
    }
  }, [isLiteMode, activeMenuItem]);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const handleMenuItemClick = (item: string) => {
    setActiveMenuItem(item);
    setShowDashboard(item === 'overview');
  };

  return (
    <div className={`dashboard-layout ${showDashboard ? 'layout--premium' : ''}`}>
      <Sidebar
        activeItem={activeMenuItem}
        onItemClick={handleMenuItemClick}
      />

      <div className="main-container">
        <DashboardHeader
          user={user}
          onLogout={handleLogout}
        />

        <div className="dashboard-content">
          <main className="dashboard-main-area">
            {showDashboard ? (
              <div className="dashboard-grid-container">
                {/* Welcome Section */}
                <div className="dashboard-welcome-premium">
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.08em',
                      color: isLiteMode ? '#0f766e' : '#ea580c',
                      marginBottom: 4,
                    }}
                  >
                    {isLiteMode ? 'FleetOS Lite Admin · Telemetry Only' : 'FleetOS Full Suite Admin'}
                  </div>
                  <h1>Welcome back, {user?.firstName || 'admin'}</h1>
                  <p>
                    {isLiteMode
                      ? 'Monitoring FleetOS Lite clients, GPS trackers, hardware fuel probes, and device data quality.'
                      : "Here's what's happening with your fuel card & fleet operations today."}
                  </p>
                </div>

                {isLiteMode ? (
                  <>
                    {/* FleetOS Lite Overview — Telemetry & Sensor KPIs only (zero card logic) */}
                    <div className="dashboard-stats-row">
                      <StatsCard
                        title="Lite Companies"
                        value={loadingLite ? '...' : liteCompaniesCount.toLocaleString()}
                        icon={<Building2 size={20} />}
                        color="green"
                        trend={{ label: 'FleetOS Lite Tier', type: 'neutral' }}
                      />
                      <StatsCard
                        title="Lite Vehicles"
                        value={loadingLite ? '...' : liteVehicles.length.toLocaleString()}
                        icon={<Car size={20} />}
                        color="blue"
                        trend={{ label: 'Telemetry Fleet', type: 'neutral' }}
                      />
                      <StatsCard
                        title="Fresh Trackers (<24h)"
                        value={
                          loadingLite
                            ? '...'
                            : liteVehicles
                                .filter((v) => {
                                  if (!v.imei || !v.lastLocationUpdate) return false;
                                  const t = new Date(v.lastLocationUpdate).getTime();
                                  return !Number.isNaN(t) && Date.now() - t <= 24 * 60 * 60 * 1000;
                                })
                                .length.toLocaleString()
                        }
                        icon={<Radio size={20} />}
                        color="green"
                        trend={{ label: 'Live Heartbeat', type: 'neutral' }}
                      />
                      <StatsCard
                        title="Fuel Sensor Coverage"
                        value={
                          loadingLite
                            ? '...'
                            : liteVehicles.length > 0
                              ? `${Math.round(
                                  (liteVehicles.filter(
                                    (v) =>
                                      v.fuelLevel != null ||
                                      v.remainingFuelPercentage != null ||
                                      v.remainingFuel != null
                                  ).length /
                                    liteVehicles.length) *
                                    100
                                )}%`
                              : '0%'
                        }
                        icon={<Cpu size={20} />}
                        color="purple"
                        trend={{ label: 'Hardware Probes', type: 'neutral' }}
                      />
                    </div>

                    <AdminDeviceHealthPanel vehicles={liteVehicles} />
                  </>
                ) : (
                  <>
                {/* FleetOS Innovation Drop-In Banner */}
                <InnovationDropInBanner
                  adminName={(user as any)?.firstName || (user as any)?.name || 'Uche'}
                  onOpenRadar={() => {
                    try {
                      sessionStorage.setItem('esn_admin_lab_tab', 'innovation');
                    } catch {
                      // ignore storage error
                    }
                    handleMenuItemClick('research-lab');
                  }}
                />

                {/* Stats Row */}
                <div className="dashboard-stats-row">
                  <StatsCard
                    title="Monthly Revenue"
                    value={isLoadingSummary || !summary ? '...' : `₦${(summary.monthlyRevenue ?? 0).toLocaleString()}`}
                    icon={<Wallet size={20} />}
                    color="green"
                    trend={{ label: 'Current Period', type: 'neutral' }}
                    footerMetrics={[
                      { label: 'Running Balance', value: `₦${(summary?.totalRunningBalance ?? 0).toLocaleString()}` }
                    ]}
                  />
                  <StatsCard
                    title="Total Transactions"
                    value={isLoadingSummary || !summary ? '...' : (summary.totalTransactions ?? 0).toLocaleString()}
                    icon={<Activity size={20} />}
                    color="blue"
                    trend={{ label: 'Platform Activity', type: 'neutral' }}
                    footerMetrics={[
                      { label: '', value: '' }
                    ]}
                  />
                  <StatsCard
                    title="Active Cards"
                    value={isLoadingSummary || !summary ? '...' : (summary.activeCards ?? 0).toLocaleString()}
                    icon={<CreditCard size={20} />}
                    color="purple"
                    trend={{ label: 'Usage', type: 'neutral' }}
                    footerMetrics={[
                      { label: 'Total Issued', value: summary?.totalCardsIssued?.toString() || '0' },
                      { label: 'Suspended', value: summary?.suspendedCards?.toString() || '0' }
                    ]}
                  />
                  <StatsCard
                    title="Active Companies"
                    value={isLoadingSummary || !summary ? '...' : (summary.activeCompanies ?? 0).toLocaleString()}
                    icon={<Building2 size={20} />}
                    color="red"
                    trend={{ label: 'Client Base', type: 'neutral' }}
                    footerMetrics={[
                      { label: 'Total Companies', value: summary?.totalCompanies?.toString() || '0' }
                    ]}
                  />
                </div>

                {/* Quick Actions */}
                <QuickActionsGrid onNavigate={handleMenuItemClick} />

                <div className="main-dashboard-grid">
                  <div className="dashboard-left-column">
                    <ActivityFeed data={analytics?.realTimeActivity} />

                    <div className="grid-row-double">
                      <TopCompaniesChart data={analytics?.topCompaniesBySpending} />
                      <FuelTypeDonut data={analytics?.fuelTypeDistribution} />
                    </div>

                    <SuccessRateChart data={analytics?.transactionSuccessRate} />

                    <div className="grid-row-double">
                      <SystemHealth />
                      <ActionableInsights data={analytics?.actionableInsights} />
                    </div>

                    <div className="transaction-logs-container">
                      <div className="transaction-logs-header">
                        <h3 className="section-title-small">Transaction Logs</h3>
                        <div className="utility-buttons">
                          <button className="utility-btn">Export CSV</button>
                          <button className="utility-btn">Print</button>
                        </div>
                      </div>
                      <TransactionTable hideHeader={true} />
                    </div>
                  </div>

                  <aside className="dashboard-right-column">
                    <RealTimeMonitoringKPI data={analytics?.kpis} isLoading={isLoadingSummary} />
                    {analytics?.keyLocations && analytics.keyLocations.length > 0 && (
                      <KeyLocations data={analytics.keyLocations} />
                    )}
                    <RecentAlerts data={analytics?.recentAlerts} />
                  </aside>
                </div>
                  </>
                )}
              </div>
            ) : isLiteMode &&
              liteCompaniesCount === 0 &&
              ['staff', 'users', 'invoices', 'reports', 'analytics', 'fraud-oversight', 'user-audit-trail'].includes(activeMenuItem) ? (
              <div
                style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: 14,
                  padding: '48px 28px',
                  textAlign: 'center',
                  maxWidth: 560,
                  margin: '48px auto',
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    color: '#0f766e',
                    marginBottom: 8,
                  }}
                >
                  FleetOS Lite Admin
                </div>
                <h2 style={{ margin: '0 0 8px', fontSize: 20, fontWeight: 700, color: '#0f172a' }}>
                  No FleetOS Lite clients onboarded yet
                </h2>
                <p style={{ margin: '0 0 20px', fontSize: 13.5, color: '#64748b', lineHeight: 1.6 }}>
                  This section stays empty until you onboard your first FleetOS Lite client. Full Suite
                  client records are strictly separated and will never appear here.
                </p>
                <button
                  type="button"
                  onClick={() => handleMenuItemClick('client-onboarding')}
                  style={{
                    padding: '10px 18px',
                    borderRadius: 9,
                    border: 'none',
                    background: '#0d9488',
                    color: '#ffffff',
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Onboard First FleetOS Lite Client
                </button>
              </div>
            ) : activeMenuItem === 'companies' ? (
              <CompanyPage />
            ) : activeMenuItem === 'client-onboarding' ? (
              <ClientOnboardingPage />
            ) : activeMenuItem === 'staff' || activeMenuItem === 'users' ? (
              <UsersPage />
            ) : activeMenuItem === 'accounts' ? (
              <div className="component-container"><h1>Accounts Page</h1><p>Content coming soon</p></div>
            ) : activeMenuItem === 'card-management' ? (
              <CardManagementPage />
            ) : activeMenuItem === 'vehicles' ? (
              <VehicleManagementPage />
            ) : activeMenuItem === 'maintenance-vendors' ? (
              <MaintenanceVendorsPage />
            ) : activeMenuItem === 'fuel-prices' ? (
              <RegionalFuelPricesPage />
            ) : activeMenuItem === 'integrations' ? (
              <IntegrationsDirectoryPage />
            ) : activeMenuItem === 'card-activity' ? (
              <CardActivityPage />
            ) : activeMenuItem === 'invoices' ? (
              <InvoicePage />
            ) : activeMenuItem === 'reports' ? (
              <ReportsPage />
            ) : activeMenuItem === 'analytics' ? (
              <AnalyticsPage />
            ) : activeMenuItem === 'api-monitor' ? (
              <ApiMonitorPage />
            ) : activeMenuItem === 'research-lab' ? (
              <ResearchEngineeringLabPage />
            ) : activeMenuItem === 'fraud-oversight' ? (
              <FraudOversightPage />
            ) : activeMenuItem === 'user-audit-trail' ? (
              <UserAuditTrailPage />
            ) : activeMenuItem === 'settings' ? (
              <SettingsPage />
            ) : activeMenuItem === 'profile' ? (
              <ProfilePage />
            ) : (
              <div className="component-container">
                <h1>{activeMenuItem} Page</h1>
                <p>Content for {activeMenuItem} goes here.</p>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
