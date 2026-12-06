"use client";
import { useEffect, useRef, useState } from "react";
import { bearing } from "@/lib/geo";
import type { LngLat } from "@/lib/types";

export interface Fix {
  lngLat: LngLat;
  accuracy: number;
  heading: number | null;
  speedMph: number | null;
  ts: number;
}

export function useGeolocation(enabled: boolean) {
  const [fix, setFix] = useState<Fix | null>(null);
  const [error, setError] = useState<string | null>(null);
  const prev = useRef<Fix | null>(null);

  useEffect(() => {
    if (!enabled) {
      setFix(null);
      setError(null);
      return;
    }
    if (!("geolocation" in navigator)) {
      setError("GPS not available on this device");
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const lngLat: LngLat = [pos.coords.longitude, pos.coords.latitude];
        let heading = pos.coords.heading;
        if ((heading == null || Number.isNaN(heading)) && prev.current) {
          const p = prev.current.lngLat;
          if (Math.abs(p[0] - lngLat[0]) + Math.abs(p[1] - lngLat[1]) > 0.0002) heading = bearing(p, lngLat);
          else heading = prev.current.heading;
        }
        const f: Fix = {
          lngLat,
          accuracy: pos.coords.accuracy,
          heading: heading ?? null,
          speedMph: pos.coords.speed != null ? pos.coords.speed * 2.23694 : null,
          ts: pos.timestamp,
        };
        prev.current = f;
        setFix(f);
        setError(null);
      },
      (err) => setError(err.code === 1 ? "Location permission denied" : "Waiting for GPS signal…"),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled]);

  return { fix, error };
}
