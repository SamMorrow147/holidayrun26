export interface Wx {
  tempF: number;
  code: number;
  precip: number; // probability %
  snowIn: number;
  windMph: number;
}

export interface WxSeries {
  times: number[]; // epoch ms (hourly, UTC)
  rows: Wx[];
}

/** Fetch hourly forecasts for several points at once (Open-Meteo, no key). */
export async function fetchWeather(points: { lat: number; lng: number }[], date: string): Promise<WxSeries[] | null> {
  const end = new Date(Date.parse(date + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${points.map((p) => p.lat).join(",")}` +
    `&longitude=${points.map((p) => p.lng).join(",")}` +
    `&hourly=temperature_2m,weather_code,precipitation_probability,snowfall,wind_speed_10m` +
    `&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=GMT` +
    `&start_date=${date}&end_date=${end}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = await res.json();
    const arr = Array.isArray(json) ? json : [json];
    return arr.map((loc: any) => {
      const h = loc.hourly;
      return {
        times: h.time.map((t: string) => Date.parse(t + ":00Z")),
        rows: h.time.map((_: string, i: number) => ({
          tempF: Math.round(h.temperature_2m[i]),
          code: h.weather_code[i],
          precip: h.precipitation_probability?.[i] ?? 0,
          snowIn: h.snowfall?.[i] ?? 0,
          windMph: Math.round(h.wind_speed_10m[i]),
        })),
      };
    });
  } catch {
    return null;
  }
}

export function wxAt(series: WxSeries | undefined, t: number): Wx | null {
  if (!series || !series.times.length) return null;
  const i = Math.round((t - series.times[0]) / 3600000);
  if (i < 0 || i >= series.rows.length || series.rows[i]?.tempF == null || Number.isNaN(series.rows[i].tempF)) return null;
  return series.rows[i];
}

export function wxLabel(code: number): { icon: string; text: string; severe: boolean } {
  if (code === 0) return { icon: "☀", text: "Clear", severe: false };
  if (code <= 2) return { icon: "⛅", text: "Partly cloudy", severe: false };
  if (code === 3) return { icon: "☁", text: "Overcast", severe: false };
  if (code === 45 || code === 48) return { icon: "🌫", text: "Fog", severe: true };
  if (code >= 51 && code <= 57) return { icon: "🌦", text: "Drizzle", severe: code >= 56 };
  if (code >= 61 && code <= 67) return { icon: "🌧", text: code >= 66 ? "Freezing rain" : "Rain", severe: code >= 65 };
  if (code >= 71 && code <= 77) return { icon: "❄", text: "Snow", severe: true };
  if (code >= 80 && code <= 82) return { icon: "🌧", text: "Showers", severe: code === 82 };
  if (code === 85 || code === 86) return { icon: "❄", text: "Snow showers", severe: true };
  if (code >= 95) return { icon: "⛈", text: "Thunderstorm", severe: true };
  return { icon: "·", text: "—", severe: false };
}
