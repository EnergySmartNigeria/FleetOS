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
  version: 'v1.24.0',
  title: "What's new on FleetOS",
  highlights: [
    {
      id: 're-intelligence-lab',
      icon: 'speed',
      text: 'New R&E Intelligence Lab: Run Automated 6-Month EV/CNG Readiness Audits, manage OCPP Solar+BESS+Gen Depot Charging, and bridge Driving Simulator training directly to 90-day fuel & safety ROI.',
    },
    {
      id: 'carbon-mrv-export',
      icon: 'compliance',
      text: 'Tamper-Evident Carbon Credit MRV: Generate ISO-14064 Scope 1 CO₂ audit reports with SHA-256 verification hashes and one-click CSV/JSON exports for CNG & EV fleets.',
    },
    {
      id: 'kalman-purity-tropical-ev',
      icon: 'fuel',
      text: 'Physical R&E Lab Telemetry: Live 1D Kalman Tank-Slosh Filter & surge monitor, Nigeria Filling Station Purity Index (inline dielectric/optical sensing), and 35–45°C Tropical EV Battery SoH study.',
    },
    {
      id: 'industry-onboarding',
      icon: 'maintenance',
      text: 'Client Industry & Service-Tier Intelligence: Onboarding now captures industry vertical and Cards / Cards+IoT / IoT-Only deployment models.',
    },
  ],
};
