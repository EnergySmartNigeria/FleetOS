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
  version: 'v1.23.17',
  title: "What's new on FleetOS",
  highlights: [
    {
      id: 'virtual-tank-fraud-accuracy',
      icon: 'compliance',
      text: 'Smarter Fraud Center & Virtual Tank Accuracy: Vehicles using virtual fuel tracking without physical tank sensors no longer trigger false cashback or zero-fuel-gain alerts.',
    },
    {
      id: 'topup-consumption-trend-fix',
      icon: 'speed',
      text: 'Accurate 4-Week Top-Up vs. Consumption Trend: Overview charts now align to complete Monday–Sunday weeks and include active trips, eliminating false mid-week drop-offs.',
    },
    {
      id: 'ev-directory-multi-energy',
      icon: 'fuel',
      text: 'EV Charging Directory & Multi-Energy Calculators: Browse 47 Nigerian EV charging & swap hubs (Early Preview) and compare Petrol/Diesel vs. CNG vs. EV fleet savings.',
    },
    {
      id: 'fleet-tools-work-orders',
      icon: 'maintenance',
      text: 'Work Order Downloads, Trip Codes & Station Locations: Export maintenance work orders, track unique trip codes, view exact filling stations on transaction CSV/PDF reports, and explore Fleet Intelligence OS Advanced.',
    },
  ],
};
