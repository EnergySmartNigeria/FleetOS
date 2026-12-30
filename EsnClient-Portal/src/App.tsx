import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useAppSelector, useAppDispatch } from '@/store';
import { getCurrentUser } from '@/store/slices/authSlice';
import { fetchWalletBalance } from '@/store/slices/walletSlice';
import AuthLayout from '@/layouts/AuthLayout';
import MainLayout from '@/layouts/MainLayout';
import HomePage from '@/pages/HomePage';
import DashboardPage from '@/pages/DashboardPage';
import VehiclesPage from '@/pages/VehiclesPage';
import VehicleDetailsPage from '@/pages/VehicleDetailsPage';
import OdometerPage from '@/pages/OdometerPage';
import CardsPage from '@/pages/CardsPage';
import LowBalanceCardsPage from '@/pages/LowBalanceCardsPage';
import TransactionsPage from '@/pages/TransactionsPage';
import FuelActivityPage from '@/pages/FuelActivityPage';
import FuelForecastPage from '@/pages/FuelForecastPage';
import FuelSensorMonitorPage from '@/pages/FuelSensorMonitorPage';
import UtilizationIdlingPage from '@/pages/UtilizationIdlingPage';
import LiveAlertsFeedPage from '@/pages/LiveAlertsFeedPage';
import FuelStationsPage from '@/pages/FuelStationsPage';
import EvChargingStationsPage from '@/pages/EvChargingStationsPage';
import ResearchLabPage from '@/pages/ResearchLabPage';
import TripManagementPage from '@/pages/TripManagementPage';
import VehicleMaintenancePage from '@/pages/VehicleMaintenancePage';
import ReportsPage from '@/pages/ReportsPage';
import ProfilePage from '@/pages/ProfilePage';
import IntegrationsPage from '@/pages/IntegrationsPage';
import SettingsPage from '@/pages/SettingsPage';
import CommandCenterPage from '@/pages/CommandCenterPage';
import DriverIntelligencePage from '@/pages/DriverIntelligencePage';
import DriverProfilesPage from '@/pages/DriverProfilesPage';
import ComplianceDocumentsPage from '@/pages/ComplianceDocumentsPage';
import GeofencesSecurityPage from '@/pages/GeofencesSecurityPage';
import FraudCenterPage from '@/pages/FraudCenterPage';
import DriverCameraPage from '@/pages/DriverCameraPage';
import AiAgentsPage from '@/pages/AiAgentsPage';
import VisionPipelinePage from '@/pages/VisionPipelinePage';
import CorridorFatigueMapPage from '@/pages/CorridorFatigueMapPage';
import VendorJobCardPage from '@/pages/VendorJobCardPage';
import VendorPortalPage from '@/pages/VendorPortalPage';
import SubscriptionPlanPage from '@/pages/SubscriptionPlanPage';

// Protected Route Component
const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAppSelector((state) => state.auth);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-500 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  return isAuthenticated ? <>{children}</> : <Navigate to="/auth" replace />;
};

// Auth Guard Component
const AuthGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAppSelector((state) => state.auth);

  return isAuthenticated ? <Navigate to="/dashboard" replace /> : <>{children}</>;
};

// App Routes Component
const isVendorHost = typeof window !== 'undefined' && /^(staging-)?vendor\./i.test(window.location.hostname);

const AppRoutes: React.FC = () => {
  const dispatch = useAppDispatch();
  const { token } = useAppSelector((state) => state.auth);

  useEffect(() => {
    // Check if user is already logged in on app start (skip on Vendor Portal host)
    if (token && !isVendorHost) {
      dispatch(getCurrentUser());
      dispatch(fetchWalletBalance());
    }
  }, [dispatch, token]);

  if (isVendorHost) {
    return (
      <Routes>
        <Route path="*" element={<VendorPortalPage />} />
      </Routes>
    );
  }

  return (
    <Routes>
      {/* Auth Routes */}
      <Route
        path="/auth"
        element={
          <AuthGuard>
            <AuthLayout />
          </AuthGuard>
        }
      />

      {/* Protected Dashboard Routes */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />

      {/* Wallet Route — redirects inline to Vehicle Maintenance where Maintenance Wallet Top-Up lives */}
      <Route
        path="/wallet"
        element={<Navigate to="/vehicle-maintenance" replace />}
      />

      {/* Vehicles Route */}
      <Route
        path="/vehicles"
        element={
          <ProtectedRoute>
            <VehiclesPage />
          </ProtectedRoute>
        }
      />

      {/* Vehicle Details Route */}
      <Route
        path="/vehicles/:id"
        element={
          <ProtectedRoute>
            <VehicleDetailsPage />
          </ProtectedRoute>
        }
      />

      {/* Odometer Route */}
      <Route
        path="/fuel-forecast"
        element={
          <ProtectedRoute>
            <OdometerPage />
          </ProtectedRoute>
        }
      />

      {/* Cards Route */}
      <Route
        path="/cards"
        element={
          <ProtectedRoute>
            <CardsPage />
          </ProtectedRoute>
        }
      />

      {/* Low Balance Cards Route */}
      <Route
        path="/low-balance-cards"
        element={
          <ProtectedRoute>
            <LowBalanceCardsPage />
          </ProtectedRoute>
        }
      />

      {/* Transactions Route */}

      <Route
        path="/transactions"
        element={
          <ProtectedRoute>
            <TransactionsPage />
          </ProtectedRoute>
        }
      />

      {/* Fuel Activity Route (unified Fuel Status + Fuel Logs + Fraud) */}
      <Route
        path="/fuel-activity"
        element={
          <ProtectedRoute>
            <FuelActivityPage />
          </ProtectedRoute>
        }
      />
      <Route path="/fuel-status" element={<Navigate to="/fuel-activity?tab=live" replace />} />

      {/* Command Center Route */}
      <Route
        path="/command-center"
        element={
          <ProtectedRoute>
            <CommandCenterPage />
          </ProtectedRoute>
        }
      />

      {/* Fuel Forecast Route */}
      <Route
        path="/fuel-forecast-ml"
        element={
          <ProtectedRoute>
            <FuelForecastPage />
          </ProtectedRoute>
        }
      />

      {/* FleetOS Lite Telemetry Routes */}
      <Route
        path="/fuel-sensor-monitor"
        element={
          <ProtectedRoute>
            <FuelSensorMonitorPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/utilization-idling"
        element={
          <ProtectedRoute>
            <UtilizationIdlingPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/live-alerts"
        element={
          <ProtectedRoute>
            <LiveAlertsFeedPage />
          </ProtectedRoute>
        }
      />

      {/* Driver Intelligence Route */}
      <Route
        path="/driver-intelligence"
        element={
          <ProtectedRoute>
            <DriverIntelligencePage />
          </ProtectedRoute>
        }
      />

      {/* Driver Camera Route */}
      <Route
        path="/driver-camera"
        element={
          <ProtectedRoute>
            <DriverCameraPage />
          </ProtectedRoute>
        }
      />

      {/* AI Agents Route */}
      <Route
        path="/ai-agents"
        element={
          <ProtectedRoute>
            <AiAgentsPage />
          </ProtectedRoute>
        }
      />

      {/* Vision & Multimodal Pipeline Route */}
      <Route
        path="/vision-pipeline"
        element={
          <ProtectedRoute>
            <VisionPipelinePage />
          </ProtectedRoute>
        }
      />

      {/* Fuel Logs Redirect -> Fuel Activity */}
      <Route path="/fuel-logs" element={<Navigate to="/fuel-activity?tab=logs" replace />} />

      {/* Filling Stations Route */}
      <Route
        path="/fuel-stations"
        element={
          <ProtectedRoute>
            <FuelStationsPage />
          </ProtectedRoute>
        }
      />

      {/* EV Charging Stations Route (FleetOS + FleetOS Lite) */}
      <Route
        path="/ev-charging-stations"
        element={
          <ProtectedRoute>
            <EvChargingStationsPage />
          </ProtectedRoute>
        }
      />

      {/* R&E Intelligence Lab Route (FleetOS + FleetOS Lite) */}
      <Route
        path="/research-lab"
        element={
          <ProtectedRoute>
            <ResearchLabPage />
          </ProtectedRoute>
        }
      />

      {/* Trip Management Route */}
      <Route
        path="/trip-mgt"
        element={
          <ProtectedRoute>
            <TripManagementPage />
          </ProtectedRoute>
        }
      />

      {/* Vehicle Maintenance Route */}
      <Route
        path="/vehicle-maintenance"
        element={
          <ProtectedRoute>
            <VehicleMaintenancePage />
          </ProtectedRoute>
        }
      />

      {/* Reports Route */}
      <Route
        path="/reports"
        element={
          <ProtectedRoute>
            <ReportsPage />
          </ProtectedRoute>
        }
      />


      {/* Profile Page */}
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <ProfilePage />
          </ProtectedRoute>
        }
      />

      {/* Integrations Page */}
      <Route
        path="/geofences-security"
        element={
          <ProtectedRoute>
            <GeofencesSecurityPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/fraud-center"
        element={
          <ProtectedRoute>
            <FraudCenterPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/drivers"
        element={
          <ProtectedRoute>
            <DriverProfilesPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/compliance"
        element={
          <ProtectedRoute>
            <ComplianceDocumentsPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/corridor-fatigue-map"
        element={
          <ProtectedRoute>
            <CorridorFatigueMapPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/integrations"
        element={
          <ProtectedRoute>
            <IntegrationsPage />
          </ProtectedRoute>
        }
      />

      {/* Subscription Plan Page */}
      <Route
        path="/subscription"
        element={
          <ProtectedRoute>
            <SubscriptionPlanPage />
          </ProtectedRoute>
        }
      />

      {/* Settings Page */}
      <Route
        path="/settings"
        element={
          <ProtectedRoute>
            <SettingsPage />
          </ProtectedRoute>
        }
      />

      {/* Other protected routes with MainLayout */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute>
            <MainLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<HomePage />} />
        {/* Add more protected routes here */}
      </Route>

      {/* Public Magic-Link Vendor Job Card */}
      <Route path="/vendor-job/:token" element={<VendorJobCardPage />} />
      <Route path="/vendor/login" element={<VendorPortalPage />} />
      <Route path="/vendor" element={<VendorPortalPage />} />

      {/* Root route — render the unified Fleet Intelligence OS login screen (redirects to /dashboard if authenticated) */}
      <Route
        path="/"
        element={
          <AuthGuard>
            <AuthLayout />
          </AuthGuard>
        }
      />

      {/* Catch all route */}
      <Route path="*" element={<Navigate to="/auth" replace />} />
    </Routes>
  );
};
import NotificationContainer from '@/components/ui/NotificationContainer';
import AppUpdateBanner from '@/components/AppUpdateBanner';

const App: React.FC = () => {
  return (
    <Router>
      <AppUpdateBanner />
      <AppRoutes />
      <NotificationContainer />
    </Router>
  );
};

export default App;
