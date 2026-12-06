"use client";
import { getMaplibre } from "@/lib/maplibre";
import type { GeoJSONSource, Map as MLMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { applyTheme, C, STYLE_URL } from "@/lib/mapTheme";
import type { LngLat, Stop } from "@/lib/types";
import { ICONS } from "./icons";

export interface MarkerSpec {
  key: string;
  stop: Stop;
  on: boolean;
  state: "next" | "done" | "normal";
  small?: boolean;
}

export interface FitSpec {
  key: string;
  bounds?: [LngLat, LngLat];
  center?: LngLat;
  zoom?: number;
}

interface Props {
  markers: MarkerSpec[];
  dimLines: LngLat[][];
  focusLines: LngLat[][];
  doneLine: LngLat[] | null;
  player: { lngLat: LngLat; heading: number } | null;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  fit: FitSpec;
  follow: boolean;
  onUserMove: () => void;
  padding: { top: number; right: number; bottom: number; left: number };
}

const lines = (ls: LngLat[][]): any => ({
  type: "FeatureCollection",
  features: ls
    .filter((c) => c.length > 1)
    .map((coordinates) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates } })),
});

export default function MapView(p: Props) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const playerRef = useRef<Marker | null>(null);
  const [ready, setReady] = useState(false);
  const propsRef = useRef(p);
  propsRef.current = p;

  // init
  useEffect(() => {
    const maplibregl = getMaplibre();
    const map = new maplibregl.Map({
      container: el.current!,
      style: STYLE_URL,
      center: [-106, 40],
      zoom: 4,
      attributionControl: { compact: true },
      pitchWithRotate: false,
      dragRotate: false,
    });
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();
    map.on("load", () => {
      applyTheme(map);
      const empty = lines([]);
      map.addSource("dim", { type: "geojson", data: empty });
      map.addSource("done", { type: "geojson", data: empty });
      map.addSource("focus", { type: "geojson", data: empty });
      map.addLayer({
        id: "dim-line",
        type: "line",
        source: "dim",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#8a7a99", "line-opacity": 0.55, "line-width": 2.5, "line-dasharray": [1.5, 1.5] },
      });
      map.addLayer({
        id: "done-line",
        type: "line",
        source: "done",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#9aa0a6", "line-opacity": 0.75, "line-width": 4 },
      });
      map.addLayer({
        id: "focus-glow",
        type: "line",
        source: "focus",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": C.routeGlow, "line-opacity": 0.35, "line-width": 14, "line-blur": 8 },
      });
      map.addLayer({
        id: "focus-casing",
        type: "line",
        source: "focus",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#22062f", "line-width": 7.5 },
      });
      map.addLayer({
        id: "focus-line",
        type: "line",
        source: "focus",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": C.route, "line-width": 4.5 },
      });
      setReady(true);
    });
    map.on("dragstart", (e: any) => {
      if ((e as any).originalEvent) propsRef.current.onUserMove();
    });
    map.on("click", (e: any) => {
      if ((e.originalEvent.target as HTMLElement).closest(".blip")) return;
      propsRef.current.onSelect(null);
    });
    return () => map.remove();
  }, []);

  // lines
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    (map.getSource("dim") as GeoJSONSource).setData(lines(p.dimLines));
    (map.getSource("focus") as GeoJSONSource).setData(lines(p.focusLines));
    (map.getSource("done") as GeoJSONSource).setData(lines(p.doneLine ? [p.doneLine] : []));
  }, [ready, p.dimLines, p.focusLines, p.doneLine]);

  // markers
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = p.markers.map((m) => {
      const div = document.createElement("div");
      const selected = p.selectedId === m.stop.id;
      div.className = `blip kind-${m.stop.kind} state-${m.state} ${m.on ? "" : "is-off"} ${selected ? "is-selected" : ""} ${m.small ? "is-small" : ""}`;
      div.innerHTML = `<span class="blip-ring"></span><span class="blip-icon">${ICONS[m.stop.kind]}</span><span class="blip-label">${m.stop.name}</span>`;
      div.addEventListener("click", (e) => {
        e.stopPropagation();
        propsRef.current.onSelect(m.stop.id);
      });
      return new (getMaplibre().Marker)({ element: div, anchor: "center" }).setLngLat([m.stop.lng, m.stop.lat]).addTo(map);
    });
  }, [ready, p.markers, p.selectedId]);

  // player
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    if (!p.player) {
      playerRef.current?.remove();
      playerRef.current = null;
      return;
    }
    if (!playerRef.current) {
      const div = document.createElement("div");
      div.className = "player-blip";
      div.innerHTML = `<span class="player-pulse"></span><span class="player-arrow">${ICONS.player}</span>`;
      playerRef.current = new (getMaplibre().Marker)({ element: div, rotationAlignment: "map" })
        .setLngLat(p.player.lngLat)
        .addTo(map);
    }
    playerRef.current!.setLngLat(p.player.lngLat).setRotation(p.player.heading);
    if (p.follow) map.easeTo({ center: p.player.lngLat, zoom: Math.max(map.getZoom(), 9), duration: 700 });
  }, [ready, p.player?.lngLat[0], p.player?.lngLat[1], p.player?.heading, p.follow]);

  // fit
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    map.setPadding(p.padding);
    if (p.fit.bounds) map.fitBounds(p.fit.bounds, { padding: 24, duration: 900, maxZoom: 12 });
    else if (p.fit.center) map.flyTo({ center: p.fit.center, zoom: p.fit.zoom ?? 10, duration: 900 });
  }, [ready, p.fit.key]);

  // keep camera padding in sync with the panel layout
  const padKey = `${p.padding.top},${p.padding.right},${p.padding.bottom},${p.padding.left}`;
  useEffect(() => {
    if (ready) mapRef.current?.setPadding(p.padding);
  }, [ready, padKey]);

  // fly to selection
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !p.selectedId) return;
    const m = p.markers.find((x) => x.stop.id === p.selectedId);
    if (m) map.flyTo({ center: [m.stop.lng, m.stop.lat], zoom: Math.max(map.getZoom(), 10.5), duration: 900 });
  }, [ready, p.selectedId]);

  return <div ref={el} className="map" />;
}
