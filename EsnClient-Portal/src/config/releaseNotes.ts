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
  version: 'v1.17.0',
  title: "What's new on FleetOS",
  highlights: [
    {
      id: 'fraud-center',
      icon: 'compliance',
      text: 'New Fraud Center: monitor fuel vs. spend mismatches, audit fuel logs, manage station watchlists, and upload receipt photos for instant webhook reconciliation.',
    },
    {
      id: 'trip-logs',
      icon: 'speed',
      text: 'Upgraded Trip Logs in Trip Management: filter every journey by date range, status, vehicle, or driver in a clean Table or Cards view with 1-click Playback and CSV export.',
    },
    {
      id: 'fuel-mileage',
      icon: 'fuel',
      text: 'Track weekly & monthly mileage, daily/weekly/monthly fuel consumption breakdowns, and KM driven between fills on Fuel Logs.',
    },
    {
      id: 'maintenance-wallet',
      icon: 'maintenance',
      text: 'Follow full workshop maintenance activity timelines, items changed, inspection photos, and itemized costs — plus fund your wallet via Bank Transfer or Paystack.',
    },
  ],
};
