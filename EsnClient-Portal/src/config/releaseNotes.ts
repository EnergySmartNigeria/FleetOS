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
  version: 'v1.24.11',
  title: "What's new on FleetOS",
  highlights: [
    {
      id: 'header-weather-snow',
      icon: 'speed',
      text: 'Live Weather & Festive Snowfall: Your header bar now displays real-time local temperature and weather conditions alongside the live clock, plus a toggleable Christmas snowfall effect.',
    },
    {
      id: 'driver-intelligence-cornering',
      icon: 'maintenance',
      text: 'Driver Intelligence Upgrades: Harsh Cornering is now tracked alongside Harsh Braking and Acceleration, with built-in tooltips explaining Efficiency scoring and Estimated Monthly Waste.',
    },
    {
      id: 'geofence-exit-sound',
      icon: 'compliance',
      text: 'Audible Geofence Zone Exit Alerts: Instant 3-tone dispatch chime and live alert card whenever a vehicle leaves its geofenced zone, plus Generator Solar+BESS recommendations in Energy & Transition.',
    },
  ],
};
