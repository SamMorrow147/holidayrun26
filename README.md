# Holiday Run '26: Road Trip Map

GTA-style trip map for **Alexandria, MN → Denver → Las Vegas → Morgan Hill** (Dec 18–22, 2026).

- Full-screen dark map with the route in purple, stop blips, and a radar minimap
- Per-day timeline with planned times in each stop's local time zone (CST/MST/PST)
- **Live on-time status** (ON TIME / AHEAD / BEHIND) from phone GPS, or from manual "Arrived / Leaving" taps
- Auto check-in when you pull into or leave a stop
- Google Maps and Apple Maps links for every stop, plus a multi-stop Google route for each day
- Optional shopping stops you can toggle on and off. The schedule recalculates.
- Hourly forecast at each stop's ETA (Open-Meteo, about 16 days out)
- Simulator (Settings → Simulate a drive day) to preview live tracking before the trip

## Run locally

```bash
npm install
npm run dev
```

## Deploy to Vercel

Option A, CLI:

```bash
npx vercel
npx vercel --prod
```

Option B: push this folder to a GitHub repo and import it at vercel.com/new. Framework is auto-detected as Next.js. No environment variables needed.

GPS needs HTTPS, which Vercel provides. On iPhone, open the site in Safari → Share → **Add to Home Screen** for a full-screen app.

## Editing the trip

- Stops, times, dwell minutes, hours: `data/trip.json`
- If you add, move or reorder stops, regenerate the road geometry: `npm run routes`. This rewrites `data/routes.json` using the public OSRM router.
- Drive-time calibration: `PACE` in `lib/trip.ts`

## Stack

Next.js (App Router, static) · MapLibre GL · OpenFreeMap tiles (no API key) · OSRM routing (precomputed) · Open-Meteo weather (no key)
