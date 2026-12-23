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
  version: 'v1.23.18',
  title: "What's new on FleetOS",
  highlights: [
    {
      id: 'virtual-tank-fraud-accuracy',
      icon: 'compliance',
      text: 'Cleaner, Smarter Fraud Center: Virtual-tank vehicles no longer trigger false zero-fuel-gain alerts, and Unverified Merchant noise has been removed.',
    },
    {
      id: 'topup-consumption-trend-fix',
      icon: 'speed',
      text: 'Accurate 4-Week Top-Up vs. Consumption Trend: Overview charts now align to complete Monday–Sunday weeks and include active trips, eliminating false mid-week drop-offs.',
    },
    {
      id: 'state-benchmark-ceiling',
      icon: 'fuel',
      text: 'State Benchmark Price Ceilings & EV Directory: Regional fuel benchmarks are now capped at their configured ceilings, plus explore 47 Nigerian EV charging hubs (Early Preview).',
    },
    {
      id: 'fleet-tools-work-orders',
      icon: 'maintenance',
      text: 'Work Order Downloads, Trip Codes & Station Locations: Export maintenance work orders, track unique trip codes, and view exact filling stations on transaction CSV/PDF reports.',
    },
  ],
};
