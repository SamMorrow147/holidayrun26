"use client";
import { getMaplibre } from "@/lib/maplibre";
import type { GeoJSONSource, Map as MLMap } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { applyTheme, C, STYLE_URL } from "@/lib/mapTheme";
import type { LngLat } from "@/lib/types";
import { ICONS } from "./icons";

interface Props {
  player: { lngLat: LngLat; heading: number };
  route: LngLat[];
  next: LngLat | null;
  buffer: number; // 0..1 schedule meter
  bufferColor: string;
  progress: number; // 0..1
  speedMph: number | null;
}

export default function MiniMap(p: Props) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const maplibregl = getMaplibre();
    const map = new maplibregl.Map({
      container: el.current!,
      style: STYLE_URL,
      center: p.player.lngLat,
      zoom: 11.5,
      pitch: 50,
      bearing: p.player.heading,
      interactive: false,
      attributionControl: false,
    });
    mapRef.current = map;
    map.on("load", () => {
      applyTheme(map);
      map.addSource("r", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addSource("n", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: "r-case", type: "line", source: "r", paint: { "line-color": "#22062f", "line-width": 8 }, layout: { "line-cap": "round", "line-join": "round" } });
      map.addLayer({ id: "r-line", type: "line", source: "r", paint: { "line-color": C.route, "line-width": 5 }, layout: { "line-cap": "round", "line-join": "round" } });
      map.addLayer({ id: "n-dot", type: "circle", source: "n", paint: { "circle-radius": 7, "circle-color": C.gold, "circle-stroke-color": "#111", "circle-stroke-width": 2 } });
      setReady(true);
    });
    return () => map.remove();
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    (map.getSource("r") as GeoJSONSource).setData({
      type: "Feature",
      properties: {},
      geometry: { type: "LineString", coordinates: p.route.length > 1 ? p.route : [p.player.lngLat, p.player.lngLat] },
    });
    (map.getSource("n") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: p.next ? [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: p.next } }] : [],
    });
  }, [ready, p.route, p.next]);

  useEffect(() => {
    mapRef.current?.easeTo({ center: p.player.lngLat, bearing: p.player.heading, duration: 800 });
  }, [p.player.lngLat[0], p.player.lngLat[1], p.player.heading]);

  return (
    <div className="radar">
      <div className="radar-map">
        <div ref={el} className="radar-gl" />
        <span className="radar-player" dangerouslySetInnerHTML={{ __html: ICONS.player }} />
        <span className="radar-north" style={{ transform: `rotate(${-p.player.heading}deg) translateY(-62px)` }}>N</span>
        {p.speedMph != null && <span className="radar-speed">{Math.round(p.speedMph)}<small>MPH</small></span>}
      </div>
      <div className="radar-bars">
        <div className="bar" title="Schedule buffer">
          <i style={{ width: `${Math.round(p.buffer * 100)}%`, background: p.bufferColor }} />
        </div>
        <div className="bar bar-blue" title="Day progress">
          <i style={{ width: `${Math.round(p.progress * 100)}%` }} />
        </div>
      </div>
    </div>
  );
}
