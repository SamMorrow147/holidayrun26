import type { Stop } from "./types";

const q = (s: Stop) => (s.kind === "flex" ? s.address ?? s.city : s.address ? `${s.name}, ${s.address}` : s.city);
const enc = encodeURIComponent;

export const googleSearch = (s: Stop) => `https://www.google.com/maps/search/?api=1&query=${enc(q(s))}`;
export const googleDirections = (s: Stop) =>
  `https://www.google.com/maps/dir/?api=1&destination=${enc(q(s))}&travelmode=driving`;
export const appleSearch = (s: Stop) => `https://maps.apple.com/?q=${enc(s.name)}&ll=${s.lat},${s.lng}`;
export const appleDirections = (s: Stop) =>
  `https://maps.apple.com/?daddr=${enc(s.address ?? `${s.lat},${s.lng}`)}&dirflg=d`;

/** Multi-stop Google Maps route (origin → waypoints → destination). */
export function googleDayRoute(stops: Stop[]): string {
  const [first, ...rest] = stops;
  const last = rest.pop();
  if (!first || !last) return googleDirections(first);
  const wp = rest.map(q).join("|");
  return (
    `https://www.google.com/maps/dir/?api=1&origin=${enc(q(first))}&destination=${enc(q(last))}` +
    (wp ? `&waypoints=${enc(wp)}` : "") +
    `&travelmode=driving`
  );
}
