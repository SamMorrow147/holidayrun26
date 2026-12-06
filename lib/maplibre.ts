import * as maplibregl from "maplibre-gl";

let configured = false;
export function getMaplibre() {
  if (!configured && typeof window !== "undefined") {
    maplibregl.setWorkerUrl(new URL("/maplibre-gl-worker.mjs", window.location.origin).href);
    configured = true;
  }
  return maplibregl;
}
