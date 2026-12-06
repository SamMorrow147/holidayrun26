export type StopKind = "start" | "end" | "gas" | "food" | "shop" | "attraction" | "flex";
export type LngLat = [number, number];

export interface Stop {
  id: string;
  name: string;
  kind: StopKind;
  city: string;
  address?: string;
  lat: number;
  lng: number;
  tz: string;
  dwellMin: number;
  defaultOn: boolean;
  priority?: "must" | "high" | "optional";
  hours?: string;
  open?: string;
  close?: string;
  website?: string;
  blurb: string;
  tips?: string[];
}

interface DayBase {
  id: string;
  date: string;
  weekday: string;
  title: string;
  codename: string;
  notes: string[];
}
export interface DriveDay extends DayBase {
  type: "drive";
  depart: string;
  utcOffset: string;
  stops: Stop[];
}
export interface RestDay extends DayBase {
  type: "rest";
  tz: string;
  center: LngLat;
  zoom: number;
  pois: Stop[];
}
export type Day = DriveDay | RestDay;

export interface Trip {
  title: string;
  subtitle: string;
  days: Day[];
}

export interface Route {
  coords: LngLat[];
  km: number[];
  sec: number[];
  stopKm: Record<string, number>;
  stopSec: Record<string, number>;
  totalKm: number;
  totalSec: number;
}

export type Checkins = Record<string, { a?: number; d?: number }>;

export interface PlanItem {
  stop: Stop;
  km: number;
  routeSec: number;
  driveSec: number; // paced drive time from previous plan item
  distKm: number; // distance from previous plan item
  arrive: number; // planned, epoch ms
  depart: number; // planned, epoch ms
}
