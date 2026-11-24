import * as L from 'leaflet';

declare module 'leaflet' {
  interface Marker {
    setRotationAngle(angle: number): this;
    setRotationOrigin(origin: string): this;
  }

  interface MarkerOptions {
    rotationAngle?: number;
    rotationOrigin?: string;
  }
}

// Fallback for when @types/leaflet is not installed
declare module 'leaflet-rotatedmarker';
