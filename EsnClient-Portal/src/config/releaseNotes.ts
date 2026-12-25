export interface ReleaseHighlight {
  id: string;
  icon: 'fuel' | 'speed' | 'maintenance' | 'compliance';
  text: string;
}

export interface ReleaseNotesConfig {
  version: string;
  title: string;
  highlights: ReleaseHighlight[];
}

export const LATEST_RELEASE_NOTES: ReleaseNotesConfig = {
  version: 'v1.24.3',
  title: "What's new on FleetOS",
  highlights: [
    {
      id: 'geofence-exit-sound',
      icon: 'compliance',
      text: 'Audible Geofence Zone Exit Alerts: FleetOS now plays a live 3-tone dispatch chime and surfaces an instant alert banner on any screen whenever a vehicle exits its geofenced operating zone or enters a restricted zone (with Mute & Test Sound controls).',
    },
    {
      id: 'ev-cng-readiness-audit',
      icon: 'fuel',
      text: 'Energy & Transition Hub: Run Automated 6-Month EV/CNG Readiness Audits, manage OCPP Solar+BESS+Gen Depot Charging, and export SHA-256 Carbon Credit MRV certificates.',
    },
    {
      id: 'simulator-bridge',
      icon: 'maintenance',
      text: 'Simulator → FleetOS Bridge: Auto-assign targeted ESN Driving Simulator modules from 30-day harsh-driving telemetry alerts and verify 90-day fuel & safety ROI.',
    },
  ],
};
