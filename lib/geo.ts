import type { LngLat, Route } from "./types";

const R = 6371008.8;
const toRad = (d: number) => (d * Math.PI) / 180;

export function haversineM(a: LngLat, b: LngLat): number {
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function bearing(a: LngLat, b: LngLat): number {
  const y = Math.sin(toRad(b[0] - a[0])) * Math.cos(toRad(b[1]));
  const x =
    Math.cos(toRad(a[1])) * Math.sin(toRad(b[1])) -
    Math.sin(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.cos(toRad(b[0] - a[0]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** index i such that arr[i] <= v < arr[i+1] */
function bisect(arr: number[], v: number): number {
  let lo = 0, hi = arr.length - 1;
  if (v <= arr[0]) return 0;
  if (v >= arr[hi]) return hi - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= v) lo = mid;
    else hi = mid;
  }
  return lo;
}

function interp(xs: number[], ys: number[], x: number): number {
  const i = bisect(xs, x);
  const x0 = xs[i], x1 = xs[i + 1];
  const t = x1 === x0 ? 0 : Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
  return ys[i] + (ys[i + 1] - ys[i]) * t;
}

export const secAtKm = (r: Route, km: number) => interp(r.km, r.sec, km);
export const kmAtSec = (r: Route, sec: number) => interp(r.sec, r.km, sec);

export function pointAtKm(r: Route, km: number): LngLat {
  const i = bisect(r.km, km);
  const k0 = r.km[i], k1 = r.km[i + 1];
  const t = k1 === k0 ? 0 : Math.min(1, Math.max(0, (km - k0) / (k1 - k0)));
  const a = r.coords[i], b = r.coords[i + 1];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

export function headingAtKm(r: Route, km: number): number {
  const a = pointAtKm(r, Math.max(0, km - 0.3));
  const b = pointAtKm(r, Math.min(r.totalKm, km + 0.3));
  return bearing(a, b);
}

/** Snap a position onto the route polyline. */
export function projectOnRoute(r: Route, p: LngLat): { km: number; offM: number; point: LngLat } {
  const cosLat = Math.cos(toRad(p[1]));
  const mx = 111320 * cosLat, my = 110540;
  let best = { d2: Infinity, km: 0, point: r.coords[0] as LngLat };
  for (let i = 0; i < r.coords.length - 1; i++) {
    const a = r.coords[i], b = r.coords[i + 1];
    const ax = (a[0] - p[0]) * mx, ay = (a[1] - p[1]) * my;
    const bx = (b[0] - p[0]) * mx, by = (b[1] - p[1]) * my;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 ? -(ax * dx + ay * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const cx = ax + dx * t, cy = ay + dy * t;
    const d2 = cx * cx + cy * cy;
    if (d2 < best.d2) {
      best = {
        d2,
        km: r.km[i] + (r.km[i + 1] - r.km[i]) * t,
        point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
      };
    }
  }
  return { km: best.km, offM: Math.sqrt(best.d2), point: best.point };
}

export function sliceRoute(r: Route, fromKm: number, toKm = r.totalKm): LngLat[] {
  if (toKm <= fromKm) return [];
  const out: LngLat[] = [pointAtKm(r, fromKm)];
  for (let i = 0; i < r.coords.length; i++) {
    if (r.km[i] > fromKm && r.km[i] < toKm) out.push(r.coords[i]);
  }
  out.push(pointAtKm(r, toKm));
  return out;
}

export function boundsOf(points: LngLat[]): [LngLat, LngLat] {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return [[minX, minY], [maxX, maxY]];
}
