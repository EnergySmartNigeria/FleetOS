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
  version: 'v1.21.25',
  title: "What's new on FleetOS",
  highlights: [
    {
      id: 'three-level-card-load',
      icon: 'compliance',
      text: '3-Level Card Load Authorization: distinct Initiator, Reviewer & Approver logins with stage isolation, instant on-site schedule preview, and automated stage email alerts.',
    },
    {
      id: 'breakdown-tow-dispatch',
      icon: 'maintenance',
      text: 'Vehicle Breakdown & Tow Truck Dispatch: 1-click breakdown reporting with live GPS pin, WhatsApp tow magic-link job cards, and automatic workshop repair handoff on delivery.',
    },
    {
      id: 'shadcn-ui-refresh',
      icon: 'speed',
      text: 'Fresh Fleet Intelligence OS Interface: cleaner shadcn/ui sidebar, frosted header, Fleet Intelligence OS / Lite platform login, and accessible Radix dialogs.',
    },
    {
      id: 'trip-report-fuel-markers',
      icon: 'fuel',
      text: 'Trip Management Report Fuel Markers: reconstructed odometers for VL863 trips, timestamp-matched fuel purchase markers, and standalone refueling rows in WAT.',
    },
  ],
};
