import type { StopKind } from "@/lib/types";

const wrap = (inner: string, filled = false) =>
  `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="${filled ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

export const ICONS: Record<StopKind | "player" | "gps" | "fit" | "gear" | "close" | "google" | "apple" | "route" | "sim" | "play" | "pause", string> = {
  start: wrap(`<path d="M6 21V4"/><path d="M6 4h11l-2.5 4L17 12H6"/>`),
  end: wrap(`<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-5h4v5"/>`),
  gas: wrap(`<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16"/><path d="M3 21h12"/><path d="M6 8h6"/><path d="M14 10h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V9l-3-3"/>`),
  food: wrap(`<path d="M7 3v18"/><path d="M4.5 3v5a2.5 2.5 0 0 0 5 0V3"/><path d="M17.5 21V3c-2 1-3.5 4-3.5 8h3.5"/>`),
  shop: wrap(`<path d="M5 8h14l-1.2 13H6.2z"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10"/>`),
  attraction: wrap(`<path d="m12 2.8 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"/>`, true),
  flex: wrap(`<path d="M7 3v18"/><path d="M4.5 3v5a2.5 2.5 0 0 0 5 0V3"/><path d="M14 4h6M14 8h6M14 12h4"/>`),
  player: `<svg viewBox="0 0 24 24" width="100%" height="100%"><path d="M12 2 20 21l-8-4.2L4 21z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>`,
  gps: wrap(`<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/>`),
  fit: wrap(`<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>`),
  gear: wrap(`<circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>`),
  close: wrap(`<path d="M5 5l14 14M19 5 5 19"/>`),
  google: wrap(`<path d="M12 21s-7-6.4-7-12a7 7 0 0 1 14 0c0 5.6-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>`),
  apple: wrap(`<path d="m3 11 18-8-8 18-2-8z"/>`),
  route: wrap(`<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7"/>`),
  sim: wrap(`<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/><path d="m10 9 4 2-4 2z" fill="currentColor"/>`),
  play: wrap(`<path d="M7 4v16l13-8z"/>`, true),
  pause: wrap(`<path d="M7 4h3v16H7zM14 4h3v16h-3z"/>`, true),
};

export const KIND_LABEL: Record<StopKind, string> = {
  start: "Start",
  end: "Destination",
  gas: "Fuel",
  food: "Food",
  shop: "Shopping",
  attraction: "Roadside",
  flex: "Lunch / Fuel",
};
