import tripJson from "@/data/trip.json";
import routesJson from "@/data/routes.json";
import type { DriveDay, Route, Trip } from "./types";

export const trip = tripJson as unknown as Trip;
export const routes = routesJson as unknown as Record<string, Route>;

export const driveDays = trip.days.filter((d): d is DriveDay => d.type === "drive");

/** OSRM's public server runs slower than real-world interstate travel.
 *  These factors line its times up with typical Google Maps estimates. */
export const PACE = {
  normal: { label: "Normal", factor: 0.82 },
  winter: { label: "Winter roads (+15%)", factor: 0.94 },
} as const;
export type PaceKey = keyof typeof PACE;

export const KM_TO_MI = 0.621371;
