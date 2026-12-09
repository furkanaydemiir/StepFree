import type { WalkwayProperties } from "../types";

export const minWidthCm = 90;
export const maxSlopePct = 8;

export function getWalkwayCondition(
  { has_steps, min_width_cm, max_slope_pct }: Pick<
    WalkwayProperties,
    "has_steps" | "min_width_cm" | "max_slope_pct"
  >,
) {
  if (has_steps || min_width_cm < minWidthCm) return "blocked";
  if (max_slope_pct > maxSlopePct) return "steep";
  return "accessible";
}
