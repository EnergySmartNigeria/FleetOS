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
  version: 'v1.24.1',
  title: "What's new on FleetOS",
  highlights: [
    {
      id: 'ev-cng-readiness-audit',
      icon: 'fuel',
      text: 'Automated 6-Month EV/CNG Readiness Audit: Analyze real GPS trips and fuel spend to pinpoint which vehicles should convert to EV or CNG first with projected Naira payback.',
    },
    {
      id: 'ocpp-depot-energy',
      icon: 'speed',
      text: 'OCPP & Depot Smart Charging: Manage depot EV chargers with RFID/QR sessions, inverter load-balancing, and Solar + BESS + Grid + Gen blended ₦/kWh billing.',
    },
    {
      id: 'simulator-bridge',
      icon: 'maintenance',
      text: 'Simulator → FleetOS Bridge: Auto-assign targeted ESN Driving Simulator modules from 30-day harsh-driving telemetry alerts and verify 90-day fuel & safety ROI.',
    },
    {
      id: 'carbon-mrv-export',
      icon: 'compliance',
      text: 'Tamper-Evident Carbon Credit MRV: Generate ISO-14064 Scope 1 CO₂ audit certificates with SHA-256 verification hashes and one-click CSV/JSON exports.',
    },
  ],
};
