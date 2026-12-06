"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useGeolocation } from "@/hooks/useGeolocation";
import { usePersistent } from "@/hooks/usePersistent";
import { useWakeLock } from "@/hooks/useWakeLock";
import { boundsOf, haversineM, headingAtKm, pointAtKm, projectOnRoute, secAtKm, sliceRoute } from "@/lib/geo";
import { buildPlan, computeLive, plannedKmAt, statusOf, type Live } from "@/lib/schedule";
import { fmtDelta, fmtDur, fmtTime, fmtTimeTz, tzAbbr, ymd } from "@/lib/time";
import { driveDays, KM_TO_MI, PACE, routes, trip, type PaceKey } from "@/lib/trip";
import type { Checkins, Day, DriveDay, LngLat, PlanItem, Stop } from "@/lib/types";
import { fetchWeather, type WxSeries } from "@/lib/weather";
import Icon from "./Icon";
import MapView, { type FitSpec, type MarkerSpec } from "./MapView";
import MiniMap from "./MiniMap";
import { Overview, RestPanel, Timeline } from "./Panels";

const dayTz = (d: Day) => (d.type === "drive" ? d.stops[0].tz : d.tz);
const dayById = (id: string) => trip.days.find((d) => d.id === id)!;

const TABS = [
  { id: "trip", top: "TRIP", sub: "MAP" },
  ...trip.days.map((d) => ({ id: d.id, top: `${d.weekday.toUpperCase()} ${d.date.slice(8)}`, sub: d.type === "drive" ? d.title.split(" → ")[1].toUpperCase() : "FREE ROAM" })),
];

interface Sim {
  on: boolean;
  dayId: string;
  t: number;
  offset: number; // minutes behind plan
  playing: boolean;
}
interface Toast {
  id: number;
  title: string;
  sub: string;
}

function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

function useIsDesktop() {
  const [d, setD] = useState(() => typeof window !== "undefined" && window.innerWidth >= 900);
  useEffect(() => {
    const on = () => setD(window.innerWidth >= 900);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return d;
}

export default function TripApp() {
  const [tab, setTab] = usePersistent<string>("rt.tab", "trip");
  const [enabled, setEnabled] = usePersistent<Record<string, boolean>>("rt.enabled", {});
  const [departs, setDeparts] = usePersistent<Record<string, string>>("rt.departs", {});
  const [paceKey, setPaceKey] = usePersistent<PaceKey>("rt.pace", "normal");
  const [realCheckins, setRealCheckins] = usePersistent<Checkins>("rt.checkins", {});
  const [gpsOn, setGpsOn] = usePersistent("rt.gps", false);
  const [autoCheck, setAutoCheck] = usePersistent("rt.auto", true);
  const [wake, setWake] = usePersistent("rt.wake", false);
  const [sim, setSim] = useState<Sim>({ on: false, dayId: "d1", t: 0, offset: 0, playing: false });
  const [simCheckins, setSimCheckins] = useState<Checkins>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [follow, setFollow] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [weather, setWeather] = useState<Record<string, WxSeries[] | null | "loading">>({});
  const desktop = useIsDesktop();

  const realNow = useNow(10000);
  const now = sim.on ? sim.t : realNow;
  const pace = PACE[paceKey]?.factor ?? PACE.normal.factor;
  const isOn = useCallback((s: Stop) => enabled[s.id] ?? s.defaultOn, [enabled]);

  const plans = useMemo(() => {
    const out: Record<string, PlanItem[]> = {};
    for (const d of driveDays) {
      out[d.id] = buildPlan(d, routes[d.id], (id) => {
        const s = d.stops.find((x) => x.id === id)!;
        return enabled[id] ?? s.defaultOn;
      }, departs[d.id] ?? d.depart, pace);
    }
    return out;
  }, [enabled, departs, pace]);

  // ── Which day is "live"
  const activeDayId = sim.on ? sim.dayId : trip.days.find((d) => ymd(realNow, dayTz(d)) === d.date)?.id ?? null;
  const activeDay = activeDayId ? dayById(activeDayId) : null;
  const activeDrive = activeDay?.type === "drive" ? (activeDay as DriveDay) : null;
  const activeRoute = activeDrive ? routes[activeDrive.id] : null;
  const activePlan = activeDrive ? plans[activeDrive.id] : null;

  const checkins = sim.on ? simCheckins : realCheckins;
  const setCheckins = sim.on ? setSimCheckins : setRealCheckins;

  const { fix, error: gpsError } = useGeolocation(gpsOn && !sim.on);
  useWakeLock(wake);

  // ── Player position
  const position = useMemo(() => {
    if (sim.on && activeRoute && activePlan) {
      const km = plannedKmAt(activePlan, activeRoute, sim.t - sim.offset * 60000, pace);
      return { lngLat: pointAtKm(activeRoute, km), heading: headingAtKm(activeRoute, km), posKm: km, offRoute: false, speed: null as number | null };
    }
    if (fix) {
      let posKm: number | null = null, offRoute = false;
      if (activeRoute) {
        const pr = projectOnRoute(activeRoute, fix.lngLat);
        offRoute = pr.offM > 5000;
        posKm = offRoute ? null : pr.km;
      }
      return { lngLat: fix.lngLat, heading: fix.heading ?? 0, posKm, offRoute, speed: fix.speedMph };
    }
    return null;
  }, [sim.on, sim.t, sim.offset, activeRoute, activePlan, pace, fix]);

  const live: Live | null = useMemo(() => {
    if (!activePlan || !activeRoute) return null;
    return computeLive(activePlan, activeRoute, now, { posKm: position?.posKm ?? null, checkins, pace });
  }, [activePlan, activeRoute, now, position?.posKm, checkins, pace]);

  // ── Toasts
  const showToast = useCallback((title: string, sub: string) => setToast({ id: Date.now(), title, sub }), []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(id);
  }, [toast]);

  const announceArrival = useCallback(
    (item: PlanItem, at: number) => {
      const d = Math.round((item.arrive - at) / 60000);
      const sub = `${item.stop.name} · ${Math.abs(d) <= 10 ? "on time" : d > 0 ? `${fmtDelta(d).toLowerCase()} ahead` : `${fmtDelta(d).toLowerCase()} behind`}`;
      showToast(item.stop.kind === "end" ? "DAY COMPLETE" : "STOP REACHED", sub);
    },
    [showToast]
  );

  // ── Manual check-ins
  const onCheckin = useCallback(
    (id: string, what: "a" | "d" | "clear") => {
      setCheckins((prev) => {
        const next = { ...prev };
        if (what === "clear") delete next[id];
        else next[id] = { ...next[id], [what]: now };
        return next;
      });
      if (what === "a" && activePlan) {
        const item = activePlan.find((x) => x.stop.id === id);
        if (item) announceArrival(item, now);
      }
      if (what === "d" && activePlan?.[0].stop.id === id) showToast("ROAD TRIP STARTED", activeDrive?.codename ?? "");
    },
    [now, activePlan, activeDrive, setCheckins, announceArrival, showToast]
  );

  // ── Auto check-ins from GPS / sim position
  const posKey = position ? `${position.lngLat[0].toFixed(5)},${position.lngLat[1].toFixed(5)}` : "";
  useEffect(() => {
    if (!autoCheck || !position || !activePlan || !activeRoute) return;
    const updates: Checkins = {};
    let arrived: PlanItem | null = null;
    activePlan.forEach((item, i) => {
      const c = checkins[item.stop.id] ?? {};
      if (i === 0) {
        if (!c.d && position.posKm != null && position.posKm > 2) {
          // back-date the departure by the time it takes to drive to the current position
          const back = secAtKm(activeRoute, position.posKm) * pace * 1000;
          updates[item.stop.id] = { ...c, d: Math.max(now - back, item.depart - 3 * 3600000) };
        }
        return;
      }
      const dist = Math.min(
        haversineM(position.lngLat, [item.stop.lng, item.stop.lat]),
        haversineM(position.lngLat, pointAtKm(activeRoute, item.km))
      );
      if (!c.a && dist < 350) {
        updates[item.stop.id] = { ...c, a: now };
        arrived = item;
      } else if (c.a && !c.d && dist > 800 && item.stop.kind !== "end") {
        updates[item.stop.id] = { ...c, d: now };
      }
    });
    if (Object.keys(updates).length) {
      setCheckins((prev) => ({ ...prev, ...updates }));
      if (arrived) announceArrival(arrived, now);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posKey, now, autoCheck, activePlan]);

  // ── Simulator
  const simPlan = plans[sim.dayId];
  const simStart = simPlan ? simPlan[0].depart - 30 * 60000 : 0;
  const simEnd = simPlan ? simPlan[simPlan.length - 1].arrive + 30 * 60000 : 0;
  const setSimTime = (t: number) => {
    setSim((s) => ({ ...s, t }));
    setSimCheckins((prev) => {
      const next: Checkins = {};
      for (const [k, v] of Object.entries(prev)) {
        const a = v.a && v.a <= t ? v.a : undefined;
        const d = v.d && v.d <= t ? v.d : undefined;
        if (a || d) next[k] = { a, d };
      }
      return next;
    });
  };
  useEffect(() => {
    if (!sim.on || !sim.playing) return;
    const id = setInterval(() => {
      setSim((s) => {
        const t = s.t + 90_000;
        return t >= simEnd ? { ...s, t: simEnd, playing: false } : { ...s, t };
      });
    }, 100);
    return () => clearInterval(id);
  }, [sim.on, sim.playing, simEnd]);

  const startSim = (dayId: string) => {
    const pl = plans[dayId];
    setSimCheckins({});
    setSim({ on: true, dayId, t: pl[0].depart - 10 * 60000, offset: 0, playing: false });
    setTab(dayId);
    setFollow(true);
    setSettingsOpen(false);
  };

  // ── Weather for the viewed drive day
  const viewDay = tab === "trip" ? null : dayById(tab);
  const viewPlan = viewDay?.type === "drive" ? plans[viewDay.id] : null;
  const wxKey = viewDay && viewPlan ? `${viewDay.id}:${viewPlan.map((x) => x.stop.id).join(",")}` : "";
  useEffect(() => {
    if (!wxKey || weather[wxKey] !== undefined || !viewDay || !viewPlan) return;
    setWeather((w) => ({ ...w, [wxKey]: "loading" }));
    fetchWeather(viewPlan.map((x) => x.stop), viewDay.date).then((res) => setWeather((w) => ({ ...w, [wxKey]: res })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wxKey]);

  // ── Map data
  const sheetH = typeof window !== "undefined" ? Math.round(window.innerHeight * (sheetOpen ? 0.74 : 0.4)) : 300;
  const padding = desktop ? { top: 140, right: 530, bottom: 130, left: 70 } : { top: 210, right: 60, bottom: sheetH + 30, left: 30 };

  const mapData = useMemo(() => {
    const markers: MarkerSpec[] = [];
    let dimLines: LngLat[][] = [];
    let focusLines: LngLat[][] = [];
    let doneLine: LngLat[] | null = null;
    let fit: FitSpec;

    if (tab === "trip") {
      focusLines = driveDays.map((d) => routes[d.id].coords);
      for (const d of driveDays) {
        for (const item of plans[d.id]) {
          if (item.stop.kind === "start" && d.id !== "d1") continue;
          markers.push({ key: d.id + item.stop.id, stop: item.stop, on: true, state: "normal", small: item.stop.kind !== "start" && item.stop.kind !== "end" });
        }
      }
      fit = { key: "trip", bounds: boundsOf(focusLines.flat()) };
    } else {
      const day = dayById(tab);
      const others = driveDays.filter((d) => d.id !== tab).map((d) => routes[d.id].coords);
      dimLines = others;
      if (day.type === "drive") {
        const r = routes[day.id];
        const isLive = live && activeDayId === day.id;
        if (isLive && live.posKm > 0) {
          focusLines = [sliceRoute(r, live.posKm)];
          doneLine = sliceRoute(r, 0, live.posKm);
        } else focusLines = [r.coords];
        const pl = plans[day.id];
        for (const s of day.stops) {
          const idx = pl.findIndex((x) => x.stop.id === s.id);
          const state = isLive && idx >= 0 ? (idx === live.nextIdx && live.phase !== "done" ? "next" : idx < live.nextIdx ? "done" : "normal") : "normal";
          markers.push({ key: s.id, stop: s, on: idx >= 0, state });
        }
        fit = { key: `${day.id}`, bounds: boundsOf(r.coords) };
      } else {
        for (const s of day.pois) markers.push({ key: s.id, stop: s, on: true, state: "normal" });
        fit = { key: day.id, center: day.center, zoom: day.zoom };
      }
    }
    return { markers, dimLines, focusLines, doneLine, fit };
  }, [tab, plans, live?.posKm, live?.nextIdx, live?.phase, activeDayId]);

  const [fitNonce, setFitNonce] = useState(0);
  const fit = useMemo(() => ({ ...mapData.fit, key: `${mapData.fit.key}:${fitNonce}:${desktop}` }), [mapData.fit, fitNonce, desktop]);

  // ── HUD derived values
  const tripStart = plans.d1[0].depart;
  const tripEnd = plans.d5[plans.d5.length - 1].arrive;
  const st = statusOf(live?.deltaMin ?? null);
  const nextItem = live && activePlan ? activePlan[live.nextIdx] : null;
  const clockTz = position && activeDay ? dayTz(activeDay) : activeDay ? dayTz(activeDay) : Intl.DateTimeFormat().resolvedOptions().timeZone;
  const liveClockTz = nextItem && live?.phase !== "pre" ? activePlan![Math.max(0, live!.nextIdx - (live!.phase === "atStop" ? 0 : 1))].stop.tz : clockTz;

  let pill: { cls: string; big: string; small: string };
  if (live && live.phase === "done") pill = { cls: "st-ontime", big: "ARRIVED", small: live.deltaMin != null ? (statusOf(live.deltaMin) === "ontime" ? "ON TIME" : `${fmtDelta(live.deltaMin)} ${live.deltaMin > 0 ? "EARLY" : "LATE"}`) : "" };
  else if (live && live.deltaMin != null) {
    pill =
      st === "ontime"
        ? { cls: "st-ontime", big: "ON TIME", small: live.deltaMin === 0 ? "ON THE DOT" : `${fmtDelta(live.deltaMin)} ${live.deltaMin > 0 ? "AHEAD" : "BEHIND"}` }
        : { cls: `st-${st}`, big: `${fmtDelta(live.deltaMin)}`, small: st === "ahead" ? "AHEAD" : "BEHIND" };
  } else if (live && live.phase === "pre") {
    const mins = Math.round((activePlan![0].depart - now) / 60000);
    pill = { cls: "st-unknown", big: mins > 0 ? (mins >= 60 ? `${Math.floor(mins / 60)}H ${mins % 60}M` : `${mins} MIN`) : "GO TIME", small: mins > 0 ? "TO DEPARTURE" : "READY" };
  } else if (live) pill = { cls: "st-unknown", big: "NO SIGNAL", small: "TURN ON GPS" };
  else if (now < tripStart) {
    const days = Math.ceil((tripStart - now) / 86400000);
    pill = { cls: "st-unknown", big: `T-${days}`, small: days === 1 ? "DAY" : "DAYS" };
  } else if (now > tripEnd + 86400000) pill = { cls: "st-ontime", big: "COMPLETE", small: "TRIP DONE" };
  else pill = { cls: "st-unknown", big: "FREE ROAM", small: activeDay?.title.toUpperCase() ?? "" };

  // Objective line
  let objective: React.ReactNode = null;
  if (live && activePlan && nextItem) {
    const etaMs = live.eta[live.nextIdx];
    const mi = Math.round(live.remainingKm * KM_TO_MI);
    if (live.phase === "pre")
      objective = (
        <>
          <div>Leave <span className="y">{activePlan[0].stop.name}</span> at {fmtTimeTz(activePlan[0].depart, activePlan[0].stop.tz)}.</div>
          <small>First stop: {activePlan[1].stop.name} · planned {fmtTime(activePlan[1].arrive, activePlan[1].stop.tz)}</small>
        </>
      );
    else if (live.phase === "atStop")
      objective = (
        <>
          <div>At <span className="y">{nextItem.stop.name}</span>. Leave by {fmtTime(nextItem.depart, nextItem.stop.tz)} to stay on schedule.</div>
          <small>{live.nextIdx + 1 < activePlan.length ? `Next: ${activePlan[live.nextIdx + 1].stop.name} · ${fmtDur(activePlan[live.nextIdx + 1].driveSec)}` : ""}</small>
        </>
      );
    else if (live.phase === "done")
      objective = (
        <>
          <div>Made it to <span className="y">{nextItem.stop.name}</span>.</div>
          <small>{activeDrive?.codename} complete.</small>
        </>
      );
    else
      objective = (
        <>
          <div>Head to <span className="y">{nextItem.stop.name}</span>.</div>
          <small>
            ETA {fmtTimeTz(etaMs, nextItem.stop.tz)} · {mi} mi · {fmtDur(live.remainingSec)}
            {live.source === "plan" ? " · from plan (no GPS)" : ""}
            {position?.offRoute ? " · OFF ROUTE" : ""}
          </small>
        </>
      );
  } else if (activeDay?.type === "rest") {
    objective = (
      <>
        <div>Free roam: <span className="y">{activeDay.title}</span>.</div>
        <small>{activeDay.codename}</small>
      </>
    );
  }

  const bufferPct = live?.deltaMin != null ? Math.max(0.04, Math.min(1, 0.5 + live.deltaMin / 120)) : 0.5;
  const bufferColor = st === "behind" ? "#d9453b" : st === "ahead" ? "#4aa3df" : "#6fbf4a";
  const showRadar = !!position && (desktop || !sheetOpen);

  const toggleStop = (s: Stop) => setEnabled((e) => ({ ...e, [s.id]: !(e[s.id] ?? s.defaultOn) }));

  const panel =
    tab === "trip" ? (
      <Overview plans={plans} onOpen={(id) => { setTab(id); setSelectedId(null); }} />
    ) : viewDay?.type === "drive" ? (
      <Timeline
        day={viewDay}
        route={routes[viewDay.id]}
        plan={plans[viewDay.id]}
        live={activeDayId === viewDay.id ? live : null}
        isOn={isOn}
        onToggle={toggleStop}
        checkins={checkins}
        onCheckin={onCheckin}
        selectedId={selectedId}
        onSelect={(id) => setSelectedId((cur) => (cur === id ? null : id))}
        depart={departs[viewDay.id] ?? viewDay.depart}
        onDepart={(v) => setDeparts((d) => ({ ...d, [viewDay.id]: v }))}
        weather={weather[wxKey] ?? "loading"}
        isActive={activeDayId === viewDay.id}
      />
    ) : viewDay ? (
      <RestPanel day={viewDay} selectedId={selectedId} onSelect={(id) => setSelectedId((cur) => (cur === id ? null : id))} />
    ) : null;

  return (
    <div className={`app ${desktop ? "is-desktop" : "is-mobile"} ${sheetOpen ? "sheet-open" : ""}`}>
      <MapView
        markers={mapData.markers}
        dimLines={mapData.dimLines}
        focusLines={mapData.focusLines}
        doneLine={mapData.doneLine}
        player={position ? { lngLat: position.lngLat, heading: position.heading } : null}
        selectedId={selectedId}
        onSelect={(id) => {
          setSelectedId(id);
          if (id && !desktop) setSheetOpen(true);
        }}
        fit={fit}
        follow={follow}
        onUserMove={() => setFollow(false)}
        padding={padding}
      />
      <div className="vignette" />

      <header className="topbar">
        <div className="brand">
          <span className="brand-title">HOLIDAY RUN</span>
          <span className="brand-year">&apos;26</span>
        </div>
        <nav className="tabs">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`tab ${tab === t.id ? "is-active" : ""} ${activeDayId === t.id ? "is-live" : ""}`}
              onClick={() => {
                setTab(t.id);
                setSelectedId(null);
                setFitNonce((n) => n + 1);
              }}
            >
              <b>{t.top}</b>
              <span>{t.sub}</span>
            </button>
          ))}
        </nav>
        <div className="hud-right">
          <div className="clock">
            <b>{fmtTime(now, liveClockTz)}</b>
            <span>{tzAbbr(now, liveClockTz)}{sim.on ? " · SIM" : ""}</span>
          </div>
          <div className={`pill ${pill.cls}`}>
            <b>{pill.big}</b>
            <span>{pill.small}</span>
          </div>
          <button className="icon-btn" onClick={() => setSettingsOpen(true)} aria-label="Settings">
            <Icon name="gear" size={20} />
          </button>
        </div>
      </header>

      <div className="map-ctrls">
        <button
          className={`icon-btn ${follow && position ? "is-on" : ""} ${gpsOn || sim.on ? "gps-on" : ""}`}
          onClick={() => {
            if (!gpsOn && !sim.on) setGpsOn(true);
            setFollow((f) => !f || !position);
          }}
          aria-label="Track my location"
          title="GPS / follow me"
        >
          <Icon name="gps" size={20} />
        </button>
        <button className="icon-btn" onClick={() => { setFollow(false); setFitNonce((n) => n + 1); }} aria-label="Fit route" title="Fit route">
          <Icon name="fit" size={20} />
        </button>
      </div>

      {gpsOn && !sim.on && gpsError && <div className="gps-err">{gpsError}</div>}

      {objective && <div className="objective">{objective}</div>}

      {showRadar && position && (
        <MiniMap
          player={{ lngLat: position.lngLat, heading: position.heading }}
          route={activeRoute && live ? sliceRoute(activeRoute, live.posKm) : []}
          next={nextItem ? [nextItem.stop.lng, nextItem.stop.lat] : null}
          buffer={bufferPct}
          bufferColor={bufferColor}
          progress={live?.progress ?? 0}
          speedMph={position.speed}
        />
      )}

      <aside className="panel">
        {!desktop && (
          <button className="sheet-handle" onClick={() => setSheetOpen((o) => !o)} aria-label="Toggle panel">
            <i />
          </button>
        )}
        {panel}
      </aside>

      {sim.on && simPlan && (
        <div className="simbar">
          <div className="simbar-row">
            <span className="sim-tag">SIM</span>
            <button className="icon-btn sm" onClick={() => setSim((s) => ({ ...s, playing: !s.playing, t: s.t >= simEnd ? simStart : s.t }))}>
              <Icon name={sim.playing ? "pause" : "play"} size={14} />
            </button>
            <input
              type="range"
              min={simStart}
              max={simEnd}
              step={60000}
              value={sim.t}
              onChange={(e) => setSimTime(Number(e.target.value))}
            />
            <span className="sim-time">{fmtTime(sim.t, liveClockTz)}</span>
            <button className="chip-btn chip-ghost" onClick={() => { setSim((s) => ({ ...s, on: false, playing: false })); setFollow(false); }}>
              Exit
            </button>
          </div>
          <div className="simbar-row">
            <span className="sim-lbl">Pace</span>
            <input type="range" min={-60} max={90} step={5} value={sim.offset} onChange={(e) => setSim((s) => ({ ...s, offset: Number(e.target.value) }))} />
            <span className="sim-time">{sim.offset === 0 ? "on plan" : sim.offset > 0 ? `${sim.offset}m late` : `${-sim.offset}m early`}</span>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast" key={toast.id}>
          <div className="toast-band">
            <div className="toast-title">{toast.title}</div>
            <div className="toast-sub">{toast.sub}</div>
          </div>
        </div>
      )}

      {settingsOpen && (
        <div className="modal-bg" onClick={() => setSettingsOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>SETTINGS</h3>
              <button className="icon-btn sm" onClick={() => setSettingsOpen(false)}>
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="menu">
              <div className="menu-row">
                <span>Drive pace</span>
                <div className="seg">
                  {(Object.keys(PACE) as PaceKey[]).map((k) => (
                    <button key={k} className={paceKey === k ? "is-on" : ""} onClick={() => setPaceKey(k)}>
                      {PACE[k].label}
                    </button>
                  ))}
                </div>
              </div>
              <label className="menu-row">
                <span>GPS tracking<small>Uses your phone&apos;s location to work out ETAs and whether you&apos;re on schedule</small></span>
                <input type="checkbox" checked={gpsOn} onChange={(e) => setGpsOn(e.target.checked)} />
              </label>
              <label className="menu-row">
                <span>Auto check-in<small>Marks arrival and departure when you pull into and leave a stop</small></span>
                <input type="checkbox" checked={autoCheck} onChange={(e) => setAutoCheck(e.target.checked)} />
              </label>
              <label className="menu-row">
                <span>Keep screen awake<small>Stops the phone from sleeping while the app is open</small></span>
                <input type="checkbox" checked={wake} onChange={(e) => setWake(e.target.checked)} />
              </label>
              <div className="menu-row col">
                <span>Simulate a drive day<small>Preview the live tracking before the trip</small></span>
                <div className="seg">
                  {driveDays.map((d) => (
                    <button key={d.id} onClick={() => startSim(d.id)}>
                      <Icon name="sim" size={13} /> {d.weekday} {d.date.slice(8)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="menu-row col">
                <span>Reset</span>
                <div className="seg">
                  <button onClick={() => confirm("Clear all arrival/departure check-ins?") && setRealCheckins({})}>Check-ins</button>
                  <button onClick={() => setEnabled({})}>Stops → recommended</button>
                  <button onClick={() => setDeparts({})}>Departure times</button>
                </div>
              </div>
            </div>
            <p className="modal-foot">
              Map © OpenFreeMap / OpenStreetMap · Routing OSRM · Weather Open-Meteo. Always check winter road conditions before you leave.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
