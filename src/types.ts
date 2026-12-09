export interface WalkwayProperties {
  id: number;
  road_name: string;
  length_m: number;
  min_width_cm: number;
  max_slope_pct: number;
  has_steps: boolean;
  surface_quality: number;
  has_tactile: boolean;
}

export interface WalkwayFeature {
  type: "Feature";
  properties: WalkwayProperties;
  geometry: {
    type: "LineString";
    coordinates: [number, number][];
  };
}

export interface WalkwaysGeoJSON {
  type: "FeatureCollection";
  name: string;
  crs: {
    type: string;
    properties: {
      name: string;
    };
  };
  features: WalkwayFeature[];
}
export interface ObstacleProperties {
  id: number;
  obstacle_type: string;
  measurement_val: number;
  severity: number;
  description: string;
}
export type SelectedFeatureProps = WalkwayProperties | ObstacleProperties;