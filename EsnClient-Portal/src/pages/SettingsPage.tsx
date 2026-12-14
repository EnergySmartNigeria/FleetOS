import React, { useState, useEffect } from 'react';
import DashboardLayout from '@/layouts/DashboardLayout';
import { uploadCompanyLogo, updateCompanyInfo, updatePreferences } from '@/services/settingsApi';
import { getAiBillingStatus, updateByokSettings } from '@/services/aiAgentsService';
import api from '@/services/api';
import { useAppSelector, useAppDispatch } from '@/store';
import { getCurrentUser } from '@/store/slices/authSlice';

const SettingsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState('Company');
  const dispatch = useAppDispatch();
  useAppSelector((state) => state.auth.user);

  useEffect(() => {
    // Refresh user data to get latest settings when page loads
    dispatch(getCurrentUser());
  }, [dispatch]);

  const tabs = [
    { id: 'Company', label: 'Company', icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' },
    { id: 'Notifications', label: 'Notifications', icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9' },
    { id: 'AI Agents', label: 'AI Agents', icon: 'M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z' },
    { id: 'Security', label: 'Security', icon: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z' },
  ];

  return (
    <DashboardLayout>
      <main className="flex-1 overflow-auto p-8 bg-gray-50 pb-32">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold text-gray-900">Settings</h1>
          <p className="text-gray-500 text-sm mt-1">Manage your platform preferences and configurations</p>
        </div>

        {/* Tabs */}
        <div className="flex bg-gray-200 rounded-full p-1 mb-8">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 flex items-center justify-center py-2 px-4 rounded-full text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'bg-white text-gray-900 shadow'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={tab.icon} />
              </svg>
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="space-y-6">
          {activeTab === 'Company' && <CompanyTab />}
          {activeTab === 'Notifications' && <NotificationsTab />}
          {activeTab === 'AI Agents' && <AiAgentsByokTab />}
          {activeTab === 'Security' && <SecurityTab />}
        </div>
      </main>
    </DashboardLayout>
  );
};

// --- Sub-components for each tab ---

const CompanyTab = () => {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  
  const [formData, setFormData] = useState({
    legalName: '',
    taxId: '',
    contactEmail: '',
    contactPhone: '',
    address: '',
    baseSpeedLimit: '100',
    speedLimitMode: 'UNIFORM' as 'UNIFORM' | 'PER_VEHICLE',
  });

  useEffect(() => {
    if (user) {
      const prefs = (user as any).companyPreferences || {};
      setFormData({
        legalName: user.companyName || '',
        taxId: user.companyTaxId || '',
        contactEmail: user.companyContactEmail || '',
        contactPhone: user.companyContactPhone || '',
        address: user.companyAddress || '',
        baseSpeedLimit: String(prefs.baseSpeedLimit || prefs.onboarding?.baseSpeedLimit || 100),
        speedLimitMode: prefs.speedLimitMode === 'PER_VEHICLE' ? 'PER_VEHICLE' : 'UNIFORM',
      });
    }
  }, [user]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({
      ...prev,
      [e.target.name]: e.target.value
    }));
  };

  const handleSaveInfo = async () => {
    setIsSaving(true);
    try {
      await updateCompanyInfo({
        legalName: formData.legalName,
        taxId: formData.taxId,
        contactEmail: formData.contactEmail,
        contactPhone: formData.contactPhone,
        address: formData.address,
      });
      const parsedSpeed = Number(formData.baseSpeedLimit);
      await updatePreferences({
        baseSpeedLimit: Number.isFinite(parsedSpeed) && parsedSpeed >= 20 ? parsedSpeed : 100,
        speedLimitMode: formData.speedLimitMode,
      });
      await dispatch(getCurrentUser());
      alert('Company information and speed limit policy updated successfully');
    } catch (error) {
      console.error(error);
      alert('Failed to update company information');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpload = async () => {
    if (!logoFile) return;
    setIsUploading(true);
    try {
      await uploadCompanyLogo(logoFile);
      await dispatch(getCurrentUser());
      alert('Logo uploaded successfully');
      setLogoFile(null);
    } catch (error: any) {
      alert(error?.response?.data?.message || 'Failed to upload logo');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-gray-900">Company Information</h2>
        <p className="text-gray-500 text-sm mt-1">Update your company details and contact information</p>
      </div>
      
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">Company Logo</label>
        {user?.companyLogoUrl && (
            <div className="mb-4">
                <img src={user.companyLogoUrl.startsWith('http') ? user.companyLogoUrl : `https://api.energysmartng.com${user.companyLogoUrl}`} alt="Company Logo" className="h-16 w-auto object-contain rounded" />
            </div>
        )}
        <div className="flex items-center gap-4">
          <input 
            type="file" 
            accept="image/png,image/jpeg,image/jpg"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                setLogoFile(e.target.files[0]);
              }
            }}
          />
          <button 
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
            disabled={!logoFile || isUploading}
            onClick={handleUpload}
          >
            {isUploading ? 'Uploading...' : 'Upload Logo'}
          </button>
        </div>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Company Name</label>
        <input 
          type="text" 
          name="legalName"
          value={formData.legalName}
          onChange={handleChange}
          className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Tax ID / RC Number</label>
        <input 
          type="text" 
          name="taxId"
          value={formData.taxId}
          onChange={handleChange}
          className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Company Email</label>
        <input 
          type="email" 
          name="contactEmail"
          value={formData.contactEmail}
          onChange={handleChange}
          className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Company Phone</label>
        <input 
          type="tel" 
          name="contactPhone"
          value={formData.contactPhone}
          onChange={handleChange}
          className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors"
        />
      </div>
      <div className="md:col-span-2">
        <label className="block text-sm font-medium text-gray-700 mb-2">Company Address</label>
        <input 
          type="text" 
          name="address"
          value={formData.address}
          onChange={handleChange}
          className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors"
        />
      </div>

      {/* Fleet Base Speed Limit Policy */}
      <div className="md:col-span-2 border-t border-gray-100 pt-5 mt-2">
        <h3 className="text-sm font-semibold text-gray-900 mb-1">Fleet Speed Limit Policy</h3>
        <p className="text-xs text-gray-500 mb-4">
          Used automatically for post-trip Driver Intelligence overspeed scoring and as the default Base Speed Limit when scheduling trips.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Speed Limit Mode</label>
            <select
              value={formData.speedLimitMode}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  speedLimitMode: e.target.value as 'UNIFORM' | 'PER_VEHICLE',
                }))
              }
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
            >
              <option value="UNIFORM">Uniform Base Speed Limit across entire fleet</option>
              <option value="PER_VEHICLE">Per-Vehicle Speed Limits (with company fallback)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Base Speed Limit (km/h)</label>
            <input
              type="number"
              min={20}
              max={200}
              name="baseSpeedLimit"
              value={formData.baseSpeedLimit}
              onChange={handleChange}
              placeholder="e.g. 100"
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
            />
          </div>
        </div>
      </div>
    </div>
    
    <div className="mt-8 flex justify-end gap-3">
      <a href="https://support.energysmartng.com/" target="_blank" rel="noopener noreferrer" className="bg-orange-500 text-white px-6 py-2 rounded-lg font-medium hover:bg-orange-600 transition-colors flex items-center shadow-sm">
        SUPPORT
      </a>
      <button onClick={handleSaveInfo} disabled={isSaving} className="bg-gray-900 text-white px-6 py-2 rounded-lg font-medium hover:bg-gray-800 transition-colors flex items-center disabled:opacity-50">
        <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
        </svg>
        {isSaving ? 'Saving...' : 'Save Changes'}
      </button>
    </div>
  </div>
  );
};

const NotificationsTab = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [defaultEmail, setDefaultEmail] = useState<string>('');
  const [defaultPhone, setDefaultPhone] = useState<string>('');
  const [smsConfigured, setSmsConfigured] = useState(false);

  const [prefs, setPrefs] = useState({
    emailEnabled: true,
    smsEnabled: false,
    lowBalanceAlerts: true,
    transactionAlerts: false,
    maintenanceAlerts: true,
    fuelTheftAlerts: true,
    fraudDetectionAlerts: true,
    deviceTamperAlerts: true,
    safetyAlarmAlerts: true,
  });
  const [emailsText, setEmailsText] = useState('');
  const [phonesText, setPhonesText] = useState('');

  useEffect(() => {
    api
      .get('/client/settings/notifications')
      .then((res) => {
        const d = res.data;
        if (d?.preferences) {
          setPrefs({
            emailEnabled: Boolean(d.preferences.emailEnabled),
            smsEnabled: Boolean(d.preferences.smsEnabled),
            lowBalanceAlerts: Boolean(d.preferences.lowBalanceAlerts),
            transactionAlerts: Boolean(d.preferences.transactionAlerts),
            maintenanceAlerts: Boolean(d.preferences.maintenanceAlerts),
            fuelTheftAlerts: Boolean(d.preferences.fuelTheftAlerts),
            fraudDetectionAlerts: Boolean(d.preferences.fraudDetectionAlerts),
            deviceTamperAlerts: d.preferences.deviceTamperAlerts !== false,
            safetyAlarmAlerts: d.preferences.safetyAlarmAlerts !== false,
          });
          setEmailsText((d.preferences.alertEmails || []).join(', '));
          setPhonesText((d.preferences.alertPhones || []).join(', '));
        }
        setDefaultEmail(d?.defaultEmail || '');
        setDefaultPhone(d?.defaultPhone || '');
        setSmsConfigured(Boolean(d?.smsProviderConfigured));
      })
      .catch(() => {
        setBanner({ type: 'error', text: 'Failed to load notification preferences.' });
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setBanner(null);
    try {
      const alertEmails = emailsText.split(',').map((s) => s.trim()).filter(Boolean);
      const alertPhones = phonesText.split(',').map((s) => s.trim()).filter(Boolean);
      await api.put('/client/settings/notifications', {
        ...prefs,
        alertEmails,
        alertPhones,
      });
      setBanner({ type: 'success', text: 'Notification preferences saved successfully!' });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Failed to save preferences.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    setTesting(true);
    setBanner(null);
    try {
      const res = await api.post('/client/settings/notifications/test');
      const d = res.data;
      const summary = d?.details?.length
        ? d.details.join(' • ')
        : `Emails sent: ${d?.emailsSent || 0}, SMS sent: ${d?.smsSent || 0}`;
      setBanner({
        type: (d?.emailsSent || 0) + (d?.smsSent || 0) > 0 ? 'success' : 'error',
        text: summary,
      });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Test alert failed.' });
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-8 text-center text-sm text-gray-500">
        Loading notification preferences...
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Notification Preferences</h2>
          <p className="text-gray-500 text-sm mt-1">Configure real-time Email and SMS delivery for fleet alerts, alarms, and fraud</p>
        </div>
        <button
          type="button"
          onClick={handleSendTest}
          disabled={testing}
          className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50"
        >
          {testing ? 'Sending Test...' : 'Send Test Alert'}
        </button>
      </div>

      {banner && (
        <div
          className={`mb-6 p-3.5 rounded-lg border text-xs font-medium flex items-center justify-between ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="ml-4 font-bold">✕</button>
        </div>
      )}

      <div className="space-y-8">
        {/* Communication Channels */}
        <div>
          <h3 className="text-sm font-medium text-gray-900 mb-4">Communication Channels</h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-gray-900">Email Notifications</p>
                <p className="text-sm text-gray-500">Receive real-time fleet alerts and summaries via email</p>
              </div>
              <ToggleSwitch
                checked={prefs.emailEnabled}
                onChange={(v) => setPrefs((p) => ({ ...p, emailEnabled: v }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-gray-900">
                  SMS Notifications
                  {!smsConfigured && (
                    <span className="ml-2 px-2 py-0.5 text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 rounded-full">
                      Unavailable
                    </span>
                  )}
                </p>
                <p className="text-sm text-gray-500">Receive critical tamper, theft &amp; fraud alerts via SMS</p>
              </div>
              <ToggleSwitch
                checked={prefs.smsEnabled}
                onChange={(v) => setPrefs((p) => ({ ...p, smsEnabled: v }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5 pt-5 border-t border-gray-100">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Alert Recipient Emails (comma-separated)
              </label>
              <input
                type="text"
                value={emailsText}
                onChange={(e) => setEmailsText(e.target.value)}
                placeholder={defaultEmail ? `Default: ${defaultEmail}` : 'fleet@company.com, ops@company.com'}
                className="w-full px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                SMS Alert Phone Numbers (comma-separated)
              </label>
              <input
                type="text"
                value={phonesText}
                onChange={(e) => setPhonesText(e.target.value)}
                placeholder={defaultPhone ? `Default: ${defaultPhone}` : '08012345678, 2348098765432'}
                className="w-full px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
              />
            </div>
          </div>
        </div>

        <hr className="border-gray-100" />

        {/* Alert Types */}
        <div>
          <h3 className="text-sm font-medium text-gray-900 mb-4">Alert Types</h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-gray-900">Device Tamper Alerts</p>
                <p className="text-sm text-gray-500">Immediate alert on tracker power-cut or OBD plug-out</p>
              </div>
              <ToggleSwitch
                checked={prefs.deviceTamperAlerts}
                onChange={(v) => setPrefs((p) => ({ ...p, deviceTamperAlerts: v }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-gray-900">Fuel Theft Alerts</p>
                <p className="text-sm text-gray-500">Receive alerts for suspicious fuel drops or siphoning</p>
              </div>
              <ToggleSwitch
                checked={prefs.fuelTheftAlerts}
                onChange={(v) => setPrefs((p) => ({ ...p, fuelTheftAlerts: v }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-gray-900">Fraud Detection Alerts</p>
                <p className="text-sm text-gray-500">Get notified when card spend mismatches tank telemetry</p>
              </div>
              <ToggleSwitch
                checked={prefs.fraudDetectionAlerts}
                onChange={(v) => setPrefs((p) => ({ ...p, fraudDetectionAlerts: v }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-gray-900">Safety &amp; Telemetry Alarms</p>
                <p className="text-sm text-gray-500">Engine overheating, high-severity speeding, and harsh braking</p>
              </div>
              <ToggleSwitch
                checked={prefs.safetyAlarmAlerts}
                onChange={(v) => setPrefs((p) => ({ ...p, safetyAlarmAlerts: v }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-gray-900">Low Balance Alerts</p>
                <p className="text-sm text-gray-500">Get notified when a card hits your low balance threshold</p>
              </div>
              <ToggleSwitch
                checked={prefs.lowBalanceAlerts}
                onChange={(v) => setPrefs((p) => ({ ...p, lowBalanceAlerts: v }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-gray-900">Maintenance Alerts</p>
                <p className="text-sm text-gray-500">Get notified about upcoming vehicle maintenance</p>
              </div>
              <ToggleSwitch
                checked={prefs.maintenanceAlerts}
                onChange={(v) => setPrefs((p) => ({ ...p, maintenanceAlerts: v }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-gray-900">Transaction Alerts</p>
                <p className="text-sm text-gray-500">Receive alerts for fuel card transactions</p>
              </div>
              <ToggleSwitch
                checked={prefs.transactionAlerts}
                onChange={(v) => setPrefs((p) => ({ ...p, transactionAlerts: v }))}
              />
            </div>
          </div>
        </div>

        {/* Fraud Detection System Info Box */}
        <div className="bg-red-50 rounded-xl border border-red-100 p-6">
          <div className="flex items-center mb-4 text-red-600">
            <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
            <h3 className="font-semibold">Automated Fraud &amp; Tamper Alerting</h3>
          </div>
          <p className="text-sm text-red-800 mb-3">
            When the ESN IoT Module detects tracker tampering, fuel siphoning, or card-vs-tank fraud discrepancies, FleetOS automatically dispatches Email and SMS alerts (with a 20-minute cooldown per vehicle to prevent duplicate storms).
          </p>
        </div>

        <div className="mt-8 flex justify-end gap-3">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="bg-gray-900 text-white px-6 py-2 rounded-lg font-medium hover:bg-gray-800 transition-colors flex items-center disabled:opacity-50"
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
            </svg>
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </div>
    </div>
  );
};

const SecurityTab = () => (
  <div className="space-y-6">
    {/* Change Password Card */}
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-gray-900">Change Password</h2>
        <p className="text-gray-500 text-sm mt-1">Update your password to keep your account secure</p>
      </div>
      
      <div className="space-y-4 max-w-lg">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Current Password</label>
          <div className="relative">
            <input 
              type="password" 
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors pr-10"
            />
            <button className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600">
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
            </button>
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">New Password</label>
          <div className="relative">
            <input 
              type="password" 
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors pr-10"
            />
            <button className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600">
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
            </button>
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Confirm New Password</label>
          <div className="relative">
            <input 
              type="password" 
              className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors pr-10"
            />
            <button className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600">
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
            </button>
          </div>
        </div>
        <div className="pt-2">
          <button className="w-full bg-gray-900 text-white px-6 py-2.5 rounded-lg font-medium hover:bg-gray-800 transition-colors flex items-center justify-center">
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
            Change Password
          </button>
        </div>
      </div>
    </div>

    {/* Security Preferences Card */}
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-gray-900">Security Preferences</h2>
        <p className="text-gray-500 text-sm mt-1">Configure additional security measures for your account</p>
      </div>

      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-medium text-gray-900">Two-Factor Authentication</p>
            <p className="text-sm text-gray-500">Add an extra layer of security to your account</p>
          </div>
          <ToggleSwitch defaultChecked={false} />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-900 mb-2">Session Timeout (minutes)</label>
          <div className="max-w-xs relative">
            <select className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors appearance-none">
              <option value="15">15 minutes</option>
              <option value="30">30 minutes</option>
              <option value="60">1 hour</option>
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-500">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-2">Auto-logout after period of inactivity</p>
        </div>
      </div>
      
      <div className="mt-8 flex justify-end">
        <button className="bg-gray-900 text-white px-6 py-2 rounded-lg font-medium hover:bg-gray-800 transition-colors flex items-center">
          <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
          </svg>
          Save Settings
        </button>
      </div>
    </div>
  </div>
);

// Generic Toggle Switch component (supports both controlled & uncontrolled)
const ToggleSwitch = ({
  defaultChecked = false,
  checked,
  onChange,
}: {
  defaultChecked?: boolean;
  checked?: boolean;
  onChange?: (next: boolean) => void;
}) => {
  const [internalChecked, setInternalChecked] = useState(defaultChecked);
  const isChecked = checked !== undefined ? checked : internalChecked;

  const handleToggle = () => {
    const next = !isChecked;
    if (checked === undefined) setInternalChecked(next);
    if (onChange) onChange(next);
  };

  return (
    <button
      type="button"
      className={`${isChecked ? 'bg-[#1a1d29]' : 'bg-gray-200'} relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none`}
      role="switch"
      aria-checked={isChecked}
      onClick={handleToggle}
    >
      <span
        aria-hidden="true"
        className={`${isChecked ? 'translate-x-5' : 'translate-x-0'} pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out`}
      />
    </button>
  );
};

export default SettingsPage;

const AiAgentsByokTab = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [isConfigured, setIsConfigured] = useState(false);
  const [maskedKey, setMaskedKey] = useState<string | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [feedback, setFeedback] = useState<{ msg: string; isError: boolean } | null>(null);

  useEffect(() => {
    getAiBillingStatus()
      .then((res) => {
        setEnabled(res.byok.enabled);
        setIsConfigured(res.byok.isConfigured);
        setMaskedKey(res.byok.maskedKey);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const hasNewKey = Boolean(apiKeyInput.trim());
      const res = await updateByokSettings({
        enabled: hasNewKey ? true : enabled,
        ...(hasNewKey ? { apiKey: apiKeyInput.trim() } : {}),
      });
      setEnabled(res.enabled);
      setIsConfigured(res.isConfigured);
      setMaskedKey(res.maskedKey);
      setApiKeyInput('');
      setFeedback({ msg: 'Enterprise BYOK settings saved.', isError: false });
    } catch (err: any) {
      setFeedback({ msg: err?.response?.data?.message || 'Failed to update BYOK settings', isError: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-6 max-w-2xl space-y-5">
      <div>
        <h3 className="text-lg font-bold text-gray-900">Enterprise BYOK (Bring Your Own Key)</h3>
        <p className="text-xs text-gray-500 mt-1">
          Supply your own Anthropic Claude API key (`sk-ant-...`) encrypted at rest with AES-256-GCM. When enabled, ESN AI credits are not deducted.
        </p>
      </div>

      {loading ? (
        <p className="text-xs text-gray-400">Loading BYOK status...</p>
      ) : (
        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-200">
            <div>
              <p className="text-sm font-bold text-gray-900">Enable Enterprise BYOK</p>
              <p className="text-xs text-gray-500">
                Status: {isConfigured ? `Configured (${maskedKey})` : 'Not configured'}
              </p>
            </div>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 accent-orange-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1.5">
              Anthropic API Key {isConfigured ? '(leave blank to keep existing key)' : ''}
            </label>
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={maskedKey || 'sk-ant-api03-...'}
              className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          {feedback && (
            <p className={`text-xs font-semibold ${feedback.isError ? 'text-red-600' : 'text-emerald-600'}`}>
              {feedback.msg}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save BYOK Settings'}
          </button>
        </form>
      )}
    </div>
  );
};
