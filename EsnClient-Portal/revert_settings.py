import re

file_path = "/Users/mac/Documents/projects/EsnClient-Portal/src/pages/SettingsPage.tsx"

with open(file_path, 'r') as f:
    content = f.read()

# Replace from `const NotificationsTab = () => {` to the end of file
start_marker = "const NotificationsTab = () => {"
original_text = """const NotificationsTab = () => (
  <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
    <div className="mb-6">
      <h2 className="text-lg font-semibold text-gray-900">Notification Preferences</h2>
      <p className="text-gray-500 text-sm mt-1">Choose how you want to receive alerts and updates</p>
    </div>

    <div className="space-y-8">
      {/* Communication Channels */}
      <div>
        <h3 className="text-sm font-medium text-gray-900 mb-4">Communication Channels</h3>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-gray-900">Email Notifications</p>
              <p className="text-sm text-gray-500">Receive notifications via email</p>
            </div>
            <ToggleSwitch defaultChecked={true} />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-gray-900">SMS Notifications</p>
              <p className="text-sm text-gray-500">Receive critical alerts via SMS</p>
            </div>
            <ToggleSwitch defaultChecked={false} />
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
              <p className="font-medium text-gray-900">Low Balance Alerts</p>
              <p className="text-sm text-gray-500">Get notified when wallet balance is low</p>
            </div>
            <ToggleSwitch defaultChecked={true} />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-gray-900">Transaction Alerts</p>
              <p className="text-sm text-gray-500">Receive alerts for all fuel transactions</p>
            </div>
            <ToggleSwitch defaultChecked={true} />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-gray-900">Maintenance Alerts</p>
              <p className="text-sm text-gray-500">Get notified about upcoming vehicle maintenance</p>
            </div>
            <ToggleSwitch defaultChecked={true} />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-gray-900">Fuel Theft Alerts</p>
              <p className="text-sm text-gray-500">Receive alerts for suspicious fuel activity</p>
            </div>
            <ToggleSwitch defaultChecked={true} />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-gray-900">Fraud Detection Alerts</p>
              <p className="text-sm text-gray-500">Get notified about potential fraud activities</p>
            </div>
            <ToggleSwitch defaultChecked={true} />
          </div>
        </div>
      </div>

      {/* Fraud Detection System Info Box */}
      <div className="bg-red-50 rounded-xl border border-red-100 p-6">
        <div className="flex items-center mb-4 text-red-600">
          <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
          <h3 className="font-semibold">Fraud Detection System</h3>
        </div>
        <p className="text-sm text-red-800 mb-4">
          Our advanced fraud detection system uses telemetry data from the ESN IoT Module to identify suspicious fuel transactions and potential theft.
        </p>
        <div className="bg-white rounded-lg p-4 mb-4 border border-red-100 shadow-sm">
          <p className="font-medium text-sm text-gray-900 mb-1">How it works:</p>
          <p className="text-xs text-gray-600 leading-relaxed">
            Telemetry is received for odometer readings and fuel gauge levels from the ESN IoT Module. An intelligent algorithm calculates the expected fuel level based on the amount charged on the smartcard during transactions. Any variation between the expected and actual fuel levels is automatically flagged as fraudulent activity.
          </p>
        </div>
        <div>
          <p className="font-medium text-sm text-red-800 mb-2">What triggers fraud alerts:</p>
          <ul className="text-xs text-red-700 space-y-1 list-disc pl-4">
            <li>Discrepancy between fuel charged and fuel received</li>
            <li>Unusual fuel consumption patterns detected by ESN IoT Module</li>
            <li>Fuel gauge readings inconsistent with transaction amounts</li>
            <li>Multiple suspicious transactions within short time periods</li>
            <li>Odometer readings that don't align with fuel usage</li>
          </ul>
        </div>
      </div>

      <div className="mt-8 flex justify-end">
        <button className="bg-gray-900 text-white px-6 py-2 rounded-lg font-medium hover:bg-gray-800 transition-colors flex items-center">
          <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
          </svg>
          Save Preferences
        </button>
      </div>
    </div>
  </div>
);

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

const FuelPricingTab = () => {
  const currentPrices = [
    { station: 'TotalEnergies Lekki', state: 'Lagos', price: 820, change: '+2.5%', updated: '06 Dec 2025, 09:45' },
    { station: 'TotalEnergies Victoria Island', state: 'Lagos', price: 815, change: '+1.8%', updated: '06 Dec 2025, 09:30' },
    { station: 'MRS Oil Ikeja', state: 'Lagos', price: 810, change: '+3.2%', updated: '06 Dec 2025, 09:20' },
    { station: 'TotalEnergies Abuja Central', state: 'Abuja', price: 795, change: '+1.5%', updated: '06 Dec 2025, 08:15' },
    { station: 'MRS Oil Garki', state: 'Abuja', price: 790, change: '+2.0%', updated: '06 Dec 2025, 08:00' },
    { station: 'TotalEnergies Port Harcourt', state: 'Rivers', price: 775, change: '+0.8%', updated: '06 Dec 2025, 07:45' },
    { station: 'MRS Oil Trans Amadi', state: 'Rivers', price: 780, change: '+1.2%', updated: '06 Dec 2025, 07:30' },
    { station: 'TotalEnergies Kano', state: 'Kano', price: 805, change: '+2.8%', updated: '06 Dec 2025, 08:30' },
  ];

  return (
    <div className="space-y-6">
      {/* Automated Fuel Pricing */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-gray-900">Automated Fuel Pricing</h2>
          <p className="text-gray-500 text-sm mt-1">How the system automatically determines fuel costs</p>
        </div>

        {/* Info Box */}
        <div className="bg-orange-50 rounded-xl border border-orange-100 p-6 mb-8">
          <div className="flex items-center mb-4 text-orange-600">
            <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <h3 className="font-semibold text-sm">Automated Price Calculation</h3>
          </div>
          <p className="text-xs text-orange-800 mb-4 leading-relaxed">
            The platform automatically determines the cost of fuel per litre based on transactions made via fuel-card POS purchases across different states in Nigeria, where pump price varies by station location.
          </p>
          
          <div className="bg-white/60 rounded-lg p-4 mb-4 font-mono text-xs text-gray-800">
            <p><span className="font-semibold">Formula:</span> fuel_price_per_litre = transaction_amount ÷ litres_dispensed</p>
            <p className="mt-2"><span className="font-semibold">Example:</span> Transaction: ₦8,000 | Fuel dispensed: 10 Litres</p>
            <p>Result: ₦8,000 ÷ 10 = <span className="font-semibold text-orange-600">₦800 per litre</span></p>
          </div>

          <div>
            <p className="font-semibold text-xs text-orange-900 mb-2">Key Points:</p>
            <ul className="text-xs text-orange-800 space-y-1 list-disc pl-4">
              <li>Each POS terminal is pre-linked to a filling station</li>
              <li>Station name and state/location are automatically captured</li>
              <li>No manual price input required - system derives from purchase data</li>
              <li>Prices are stored per station, state, and timestamp</li>
              <li>Independent of odometer data from ESN IoT Module</li>
            </ul>
          </div>
        </div>

        {/* Settings */}
        <div className="space-y-6">
          <div className="flex items-center justify-between border-b border-gray-100 pb-6">
            <div>
              <p className="font-medium text-gray-900">Enable Automatic Pricing</p>
              <p className="text-sm text-gray-500">Process and calculate fuel prices from POS transactions</p>
            </div>
            <ToggleSwitch defaultChecked={true} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            <div>
              <label className="block text-sm font-medium text-gray-900 mb-2">Price Change Alert Threshold (%)</label>
              <input 
                type="number" 
                defaultValue="10" 
                className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors"
              />
              <p className="text-xs text-gray-500 mt-2">Get alerted when price changes exceed this percentage</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-900 mb-2">Price Update Frequency</label>
              <div className="relative">
                <select className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors appearance-none">
                  <option>Real-time (Instant)</option>
                  <option>Daily</option>
                  <option>Weekly</option>
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-500">
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>
        
        <div className="mt-8 flex justify-end space-x-3">
          <button className="bg-white border border-gray-200 text-gray-700 px-6 py-2 rounded-lg font-medium hover:bg-gray-50 transition-colors flex items-center">
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Refresh Prices
          </button>
          <button className="bg-gray-900 text-white px-6 py-2 rounded-lg font-medium hover:bg-gray-800 transition-colors flex items-center">
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
            </svg>
            Save Settings
          </button>
        </div>
      </div>

      {/* Current Fuel Prices Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <div className="flex justify-between items-start mb-6">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Current Fuel Prices</h2>
            <p className="text-gray-500 text-sm mt-1">Real-time fuel prices calculated from POS transactions</p>
          </div>
          <button className="bg-white border border-gray-200 text-gray-700 px-4 py-2 rounded-lg font-medium text-sm hover:bg-gray-50 transition-colors flex items-center">
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Export
          </button>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Filter by State</label>
            <div className="relative">
              <select className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 appearance-none">
                <option>All States</option>
                <option>Lagos</option>
                <option>Abuja</option>
                <option>Rivers</option>
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-500">
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
              </div>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Filter by Station</label>
            <div className="relative">
              <select className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 appearance-none">
                <option>All Stations</option>
                <option>TotalEnergies</option>
                <option>MRS Oil</option>
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-500">
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
              </div>
            </div>
          </div>
          <div className="flex items-end">
            <button className="w-full bg-white border border-gray-200 text-gray-700 px-4 py-2 rounded-lg font-medium text-sm hover:bg-gray-50 transition-colors flex items-center justify-center">
              <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" /></svg>
              Clear Filters
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto border border-gray-100 rounded-lg mb-8">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wider border-b border-gray-100">
                <th className="px-6 py-3 font-medium">Station</th>
                <th className="px-6 py-3 font-medium flex items-center">
                  <svg className="w-3.5 h-3.5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                  State
                </th>
                <th className="px-6 py-3 font-medium">Price per Litre</th>
                <th className="px-6 py-3 font-medium">24h Change</th>
                <th className="px-6 py-3 font-medium flex items-center">
                  <svg className="w-3.5 h-3.5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                  Last Updated
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {currentPrices.map((item, index) => (
                <tr key={index} className="hover:bg-gray-50/50 transition-colors">
                  <td className="px-6 py-4 text-sm text-gray-900 font-medium">{item.station}</td>
                  <td className="px-6 py-4 text-sm text-gray-600">{item.state}</td>
                  <td className="px-6 py-4 text-sm font-semibold text-gray-900">₦{item.price}</td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800">
                      {item.change}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-500">{item.updated}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-gray-50 rounded-xl p-5 border border-gray-100">
            <p className="text-xs font-medium text-gray-500 mb-1">Average Price</p>
            <p className="text-2xl font-bold text-gray-900">₦799</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-5 border border-gray-100">
            <p className="text-xs font-medium text-gray-500 mb-1">Lowest Price</p>
            <p className="text-2xl font-bold text-gray-900">₦775</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-5 border border-gray-100 flex justify-between items-center">
            <div>
              <p className="text-xs font-medium text-gray-500 mb-1">Highest Price</p>
              <p className="text-2xl font-bold text-gray-900">₦820</p>
            </div>
            <div className="text-right">
               <p className="text-xs font-medium text-gray-500 mb-1">Stations Tracked</p>
               <p className="text-xl font-bold text-gray-900">8</p>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

// Generic Toggle Switch component
const ToggleSwitch = ({ defaultChecked = false }: { defaultChecked?: boolean }) => {
  const [isChecked, setIsChecked] = useState(defaultChecked);
  
  return (
    <button 
      type="button"
      className={`${isChecked ? 'bg-[#1a1d29]' : 'bg-gray-200'} relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none`}
      role="switch"
      aria-checked={isChecked}
      onClick={() => setIsChecked(!isChecked)}
    >
      <span 
        aria-hidden="true" 
        className={`${isChecked ? 'translate-x-5' : 'translate-x-0'} pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out`} 
      />
    </button>
  );
};

export default SettingsPage;
"""

index = content.find(start_marker)
if index != -1:
    new_content = content[:index] + original_text
    with open(file_path, 'w') as f:
        f.write(new_content)
    print("Reverted settings page correctly.")
else:
    print("Failed to find start marker.")
