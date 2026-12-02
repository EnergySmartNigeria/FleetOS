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
  version: 'v1.18.3',
  title: "What's new on FleetOS",
  highlights: [
    {
      id: 'reports-export',
      icon: 'compliance',
      text: 'Upgraded Reports Center: preview any team report and download directly in PDF, Excel (.xls), or CSV format with 1 click.',
    },
    {
      id: 'live-fuel-pricing',
      icon: 'fuel',
      text: 'Dynamic Regional Fuel Pricing: wallet available litres, trip cost estimates, and fuel forecasts now use live ESN state & station pump benchmarks.',
    },
    {
      id: 'fraud-center',
      icon: 'compliance',
      text: 'Streamlined Fraud Center with receipt photo/PDF upload, station watchlists, and verified fuel vs. spend mismatch alerts.',
    },
    {
      id: 'trip-logs',
      icon: 'speed',
      text: 'Trip Logs in Trip Management: filter every journey by date range, status, vehicle, or driver with Table/Cards views, Playback, and CSV export.',
    },
  ],
};
