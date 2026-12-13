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
  version: 'v1.21.24',
  title: "What's new on FleetOS",
  highlights: [
    {
      id: 'mapbox-live-tracking',
      icon: 'speed',
      text: 'Upgraded Command Center & Trip Playback: smooth Mapbox live vehicle tracking with hardware heading, docked controls, and complete unscheduled trip history.',
    },
    {
      id: 'fuel-activity-upgrades',
      icon: 'fuel',
      text: 'Smarter Fuel Monitoring: Tank Volume, Odometer, Today’s Spend, auto-learning burn rates, and verified filling station + 36-state regional pricing benchmarks.',
    },
    {
      id: 'odometer-accuracy',
      icon: 'maintenance',
      text: 'Improved Odometer & Mileage Accuracy: newly installed tracker baselines no longer skew Weekly or Monthly Mileage cards on Vehicle Details.',
    },
    {
      id: 'personalized-portal',
      icon: 'compliance',
      text: 'Personalized Portal Experience: signed-in user greetings, role-aware profile sessions, and automatic release update notifications.',
    },
  ],
};
