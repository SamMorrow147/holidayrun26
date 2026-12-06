import type { Map as MLMap } from "maplibre-gl";

export const STYLE_URL = "https://tiles.openfreemap.org/styles/dark";

export const C = {
  land: "#2a2e33",
  land2: "#30353b",
  park: "#2a3a2e",
  water: "#1f3b52",
  waterLine: "#2a4f6b",
  road: "#545b63",
  roadMajor: "#7d858d",
  motorway: "#b9bec4",
  casing: "#1a1d21",
  label: "#e9e9e9",
  halo: "#0b0c0e",
  route: "#c64dff",
  routeGlow: "#d77bff",
  gold: "#f0c419",
};

/** Recolor the OpenFreeMap dark style into a crime-sim-atlas palette. */
export function applyTheme(map: MLMap) {
  const layers = map.getStyle().layers ?? [];
  const set = (id: string, prop: string, val: unknown) => {
    try {
      map.setPaintProperty(id, prop as any, val as never);
    } catch {}
  };
  for (const l of layers) {
    const id = l.id;
    if (l.type === "background") set(id, "background-color", C.land);
    else if (l.type === "fill") {
      if (id.includes("water")) set(id, "fill-color", C.water);
      else if (id.includes("park") || id.includes("wood")) set(id, "fill-color", C.park);
      else if (id.includes("residential")) set(id, "fill-color", C.land2);
      else if (id.includes("building")) set(id, "fill-color", "#363b42");
    } else if (l.type === "line") {
      if (id.includes("waterway")) set(id, "line-color", C.waterLine);
      else if (id.includes("motorway_casing") || id.includes("major_casing")) set(id, "line-color", C.casing);
      else if (id.includes("motorway")) set(id, "line-color", C.motorway);
      else if (id.includes("major")) set(id, "line-color", C.roadMajor);
      else if (id.includes("minor") || id.includes("path")) set(id, "line-color", C.road);
      else if (id.includes("boundary")) set(id, "line-color", "#6b6f78");
      else if (id.includes("railway")) set(id, "line-color", "#3c4148");
    } else if (l.type === "symbol") {
      set(id, "text-color", id.includes("water") ? "#7fa6c4" : C.label);
      set(id, "text-halo-color", C.halo);
      set(id, "text-halo-width", 1.4);
    }
  }
}
