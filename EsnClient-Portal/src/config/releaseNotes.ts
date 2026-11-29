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
  version: 'v1.14.0',
  title: "What's new on FleetOS",
  highlights: [
    {
      id: 'fuel-mileage',
      icon: 'fuel',
      text: 'Track weekly & monthly mileage, fuel consumption breakdowns, and exact KM driven before each next fuelling on Fuel Logs and the Fuel Monitoring graph.',
    },
    {
      id: 'overspeeding-playback',
      icon: 'speed',
      text: 'Pinpoint overspeeding spots on Trip Playback with numbered map pins, highlighted red road zones, and quick-jump timeline markers.',
    },
    {
      id: 'maintenance-wallet',
      icon: 'maintenance',
      text: 'Follow full workshop maintenance activity timelines, items changed, inspection photos, and itemized costs — plus fund your wallet via Bank Transfer or Paystack.',
    },
    {
      id: 'compliance-trips-roles',
      icon: 'compliance',
      text: 'Manage statutory vehicle documents on Compliance Radar, schedule multi-stop trips, and organize regional teams and driver profiles in one place.',
    },
  ],
};
