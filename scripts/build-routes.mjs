// Precomputes driving routes for each drive day using the public OSRM server.
// Run: npm run routes   → writes data/routes.json
import { readFileSync, writeFileSync } from "node:fs";

const trip = JSON.parse(readFileSync(new URL("../data/trip.json", import.meta.url)));
const out = {};

const R = 6371008.8;
const hav = (a, b) => {
  const toR = (d) => (d * Math.PI) / 180;
  const dLat = toR(b[1] - a[1]), dLng = toR(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a[1])) * Math.cos(toR(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

// Douglas–Peucker on lng/lat (planar approx), returns kept indexes
function simplify(coords, tol, mustKeep) {
  const keep = new Uint8Array(coords.length);
  keep[0] = keep[coords.length - 1] = 1;
  for (const i of mustKeep) keep[i] = 1;
  const stack = [];
  const anchors = [...keep.keys()].filter((i) => keep[i]);
  for (let k = 0; k < anchors.length - 1; k++) stack.push([anchors[k], anchors[k + 1]]);
  while (stack.length) {
    const [s, e] = stack.pop();
    const [x1, y1] = coords[s], [x2, y2] = coords[e];
    const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy;
    let maxD = 0, idx = -1;
    for (let i = s + 1; i < e; i++) {
      const [px, py] = coords[i];
      let t = len2 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol && idx > 0) { keep[idx] = 1; stack.push([s, idx], [idx, e]); }
  }
  return [...keep.keys()].filter((i) => keep[i]);
}

for (const day of trip.days.filter((d) => d.type === "drive")) {
  const pts = day.stops.map((s) => `${s.lng},${s.lat}`).join(";");
  const url = `https://router.project-osrm.org/route/v1/driving/${pts}?overview=full&geometries=geojson&annotations=distance,duration&continue_straight=false`;
  const res = await fetch(url, { headers: { "User-Agent": "road-trip-map-builder/1.0" } });
  const json = await res.json();
  if (json.code !== "Ok") throw new Error(`${day.id}: ${json.code} ${json.message ?? ""}`);
  const route = json.routes[0];
  const coords = route.geometry.coordinates;
  const segDist = [], segDur = [];
  const legEndIdx = [0];
  for (const leg of route.legs) {
    segDist.push(...leg.annotation.distance);
    segDur.push(...leg.annotation.duration);
    legEndIdx.push(segDist.length);
  }
  if (segDist.length !== coords.length - 1) throw new Error(`${day.id}: annotation mismatch ${segDist.length} vs ${coords.length}`);
  const cumM = [0], cumS = [0];
  for (let i = 0; i < segDist.length; i++) { cumM.push(cumM[i] + segDist[i]); cumS.push(cumS[i] + segDur[i]); }

  const kept = simplify(coords, 0.00025, legEndIdx);
  const stopKm = {}, stopSec = {};
  day.stops.forEach((s, i) => {
    stopKm[s.id] = +(cumM[legEndIdx[i]] / 1000).toFixed(3);
    stopSec[s.id] = Math.round(cumS[legEndIdx[i]]);
  });
  out[day.id] = {
    coords: kept.map((i) => [+coords[i][0].toFixed(5), +coords[i][1].toFixed(5)]),
    km: kept.map((i) => +(cumM[i] / 1000).toFixed(3)),
    sec: kept.map((i) => Math.round(cumS[i])),
    stopKm,
    stopSec,
    totalKm: +(route.distance / 1000).toFixed(1),
    totalSec: Math.round(route.duration),
  };
  console.log(
    `${day.id} ${day.title}: ${(route.distance / 1609.34).toFixed(0)} mi, ${(route.duration / 3600).toFixed(2)} h drive, ${kept.length}/${coords.length} pts`,
    route.legs.map((l) => `${(l.distance / 1609.34).toFixed(0)}mi/${(l.duration / 3600).toFixed(2)}h`).join(" | ")
  );
  await new Promise((r) => setTimeout(r, 1200));
}

writeFileSync(new URL("../data/routes.json", import.meta.url), JSON.stringify(out));
console.log("wrote data/routes.json");
