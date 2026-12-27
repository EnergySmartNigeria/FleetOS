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
  version: 'v1.24.12',
  title: "What's new on FleetOS",
  highlights: [
    {
      id: 'command-palette-pulse',
      icon: 'speed',
      text: 'Quick Search (Ctrl+K) & Live Fleet Pulse: Press Ctrl+K from any screen to jump straight to any vehicle, driver, or page, and monitor Moving/Idling/Alert counts right from the top header.',
    },
    {
      id: 'header-weather-snow',
      icon: 'compliance',
      text: 'Dark Theme, Live Weather Advisory & Festive Snowfall: Toggle full-platform Dark Mode from the top header (making Christmas snowflakes shine clearly), plus live weather with Wet Road/Harmattan/Heat advisories and seasonal greetings.',
    },
    {
      id: 'driver-intelligence-cornering',
      icon: 'maintenance',
      text: 'Driver Intelligence & Generator Transition: Harsh Cornering tracking, Efficiency & Waste tooltips, audible Geofence Exit alerts, and Solar+BESS recommendations for stationary generators.',
    },
  ],
};
