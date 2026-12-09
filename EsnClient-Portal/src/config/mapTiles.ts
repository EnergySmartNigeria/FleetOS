export type MapStyle = "street" | "satellite" | "dark";

export interface MapTileLayerConfig {
  label: string;
  url: string;
  attribution: string;
  tileSize?: number;
  maxZoom?: number;
}

export const MAPBOX_TOKEN =
  (import.meta.env["VITE_MAPBOX_TOKEN"] as string | undefined)?.trim() || "";

export const MAPBOX_STYLES: Record<MapStyle, { label: string; styleUrl: string }> = {
  street: {
    label: "Street",
    styleUrl: "mapbox://styles/mapbox/navigation-day-v1",
  },
  satellite: {
    label: "Satellite",
    styleUrl: "mapbox://styles/mapbox/satellite-streets-v12",
  },
  dark: {
    label: "Dark",
    styleUrl: "mapbox://styles/mapbox/navigation-night-v1",
  },
};

const MAPTILER_KEY =
  (import.meta.env["VITE_MAPTILER_KEY"] as string | undefined)?.trim() ||
  "G9Hm6lqQfijGzWGmirB0";

const MAPTILER_ATTRIBUTION =
  '&copy; <a href="https://www.maptiler.com/copyright/" target="_blank" rel="noreferrer">MapTiler</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';

export const MAP_TILE_LAYERS: Record<MapStyle, MapTileLayerConfig> = {
  street: {
    label: "Street",
    url: `https://api.maptiler.com/maps/streets-v2/256/{z}/{x}/{y}@2x.png?key=${MAPTILER_KEY}`,
    attribution: MAPTILER_ATTRIBUTION,
    tileSize: 256,
    maxZoom: 20,
  },
  satellite: {
    label: "Satellite",
    url: `https://api.maptiler.com/maps/hybrid/256/{z}/{x}/{y}@2x.jpg?key=${MAPTILER_KEY}`,
    attribution: MAPTILER_ATTRIBUTION,
    tileSize: 256,
    maxZoom: 20,
  },
  dark: {
    label: "Dark",
    url: `https://api.maptiler.com/maps/dataviz-dark/256/{z}/{x}/{y}@2x.png?key=${MAPTILER_KEY}`,
    attribution: MAPTILER_ATTRIBUTION,
    tileSize: 256,
    maxZoom: 20,
  },
};
