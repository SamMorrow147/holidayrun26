"use client";
import { Fragment } from "react";
import { googleDayRoute, appleDirections, googleDirections, googleSearch, appleSearch } from "@/lib/links";
import { statusOf, type Live } from "@/lib/schedule";
import { fmtDur, fmtTime, hhmm, to12h, tzAbbr } from "@/lib/time";
import { KM_TO_MI, trip } from "@/lib/trip";
import type { Checkins, DriveDay, PlanItem, RestDay, Route, Stop } from "@/lib/types";
import { wxAt, wxLabel, type WxSeries } from "@/lib/weather";
import Icon from "./Icon";
import { KIND_LABEL } from "./icons";

const mi = (km: number) => Math.round(km * KM_TO_MI);
const dayNum = (id: string) => trip.days.findIndex((d) => d.id === id) + 1;
const prettyDate = (date: string) =>
  new Date(date + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).toUpperCase();

function MapLinks({ stop, directions = true }: { stop: Stop; directions?: boolean }) {
  return (
    <>
      <a className="chip-btn" href={directions ? googleDirections(stop) : googleSearch(stop)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
        <Icon name="google" size={13} /> Google
      </a>
      <a className="chip-btn" href={directions ? appleDirections(stop) : appleSearch(stop)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
        <Icon name="apple" size={13} /> Apple
      </a>
    </>
  );
}

function hoursWarning(stop: Stop, arrive: number): string | null {
  if (!stop.open || !stop.close) return null;
  const t = hhmm(arrive, stop.tz);
  const leave = hhmm(arrive + stop.dwellMin * 60000, stop.tz);
  if (t < stop.open) return `Opens at ${to12h(stop.open)}. You'd get there at ${fmtTime(arrive, stop.tz)}.`;
  if (t >= stop.close) return `Closed by then (closes ${to12h(stop.close)}).`;
  if (leave > stop.close) return `Closes at ${to12h(stop.close)}. That's tight.`;
  return null;
}

function WxChip({ series, t }: { series?: WxSeries; t: number }) {
  const w = wxAt(series, t);
  if (!w) return null;
  const l = wxLabel(w.code);
  const snowy = w.snowIn > 0.05;
  return (
    <span className={`wx ${l.severe || snowy ? "wx-severe" : ""}`} title={`${l.text}, ${w.precip}% precip, wind ${w.windMph} mph`}>
      <span className="wx-icon">{l.icon}</span>
      {w.tempF}°F · {l.text}
      {w.precip >= 30 ? ` · ${w.precip}%` : ""}
      {w.windMph >= 25 ? ` · 💨 ${w.windMph}mph` : ""}
    </span>
  );
}

/* ───────────────────────── Drive day ───────────────────────── */

interface TimelineProps {
  day: DriveDay;
  route: Route;
  plan: PlanItem[];
  live: Live | null;
  isOn: (s: Stop) => boolean;
  onToggle: (s: Stop) => void;
  checkins: Checkins;
  onCheckin: (id: string, what: "a" | "d" | "clear") => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
  depart: string;
  onDepart: (v: string) => void;
  weather: WxSeries[] | null | "loading";
  isActive: boolean;
}

export function Timeline(p: TimelineProps) {
  const { day, plan, live } = p;
  const last = plan[plan.length - 1];
  const totalDrive = plan.reduce((s, x) => s + x.driveSec, 0);
  const stopCount = plan.length - 2;
  const projEnd = live?.eta[plan.length - 1];
  const st = statusOf(live?.deltaMin ?? null);
  const wx = Array.isArray(p.weather) ? p.weather : null;

  return (
    <div className="panel-inner">
      <div className="day-head">
        <div className="kicker">
          DAY {dayNum(day.id)} · {day.weekday.toUpperCase()} {prettyDate(day.date)}
          {p.isActive && <span className="live-tag">LIVE</span>}
        </div>
        <h2 className="codename">{day.codename}</h2>
        <div className="day-title">{day.title}</div>
        <div className="stats">
          <div><b>{mi(last.km)}</b><span>MILES</span></div>
          <div><b>{fmtDur(totalDrive)}</b><span>DRIVING</span></div>
          <div><b>{stopCount}</b><span>STOPS</span></div>
          <div>
            <b>{fmtTime(last.arrive, last.stop.tz)}</b>
            <span>ARRIVE {tzAbbr(last.arrive, last.stop.tz)}</span>
          </div>
        </div>
        {projEnd && Math.abs(projEnd - last.arrive) > 120000 && (
          <div className={`proj-line st-${st}`}>
            Projected arrival <b>{fmtTime(projEnd, last.stop.tz)}</b>
          </div>
        )}
        <div className="day-controls">
          <label className="depart">
            <span>DEPART</span>
            <input type="time" value={p.depart} onChange={(e) => e.target.value && p.onDepart(e.target.value)} />
            <small>{tzAbbr(plan[0].depart, plan[0].stop.tz)}</small>
          </label>
          <a className="btn btn-gold" href={googleDayRoute(plan.map((x) => x.stop))} target="_blank" rel="noreferrer">
            <Icon name="route" size={15} /> Full route in Google Maps
          </a>
        </div>
        {p.weather === "loading" && <div className="wx-note">Loading forecast…</div>}
        {p.weather === null && <div className="wx-note">Forecast shows up about 16 days before the drive.</div>}
      </div>

      <div className="timeline">
        {day.stops.map((stop) => {
          const on = stop.kind === "start" || stop.kind === "end" || p.isOn(stop);
          const idx = plan.findIndex((x) => x.stop.id === stop.id);
          if (!on || idx < 0) {
            return (
              <div key={stop.id} className={`tl-row is-off ${p.selectedId === stop.id ? "is-selected" : ""}`} onClick={() => p.onSelect(stop.id)}>
                <div className="tl-time"><small>OPTIONAL</small></div>
                <div className={`tl-node kind-${stop.kind}`}><Icon name={stop.kind} size={14} /></div>
                <div className="tl-body">
                  <div className="tl-name">{stop.name}</div>
                  <div className="tl-meta">
                    {KIND_LABEL[stop.kind]} · {stop.city} · adds ~{stop.dwellMin} min
                  </div>
                  {p.selectedId === stop.id && <StopDetails stop={stop} />}
                  <div className="tl-actions">
                    <button className="chip-btn chip-add" onClick={(e) => { e.stopPropagation(); p.onToggle(stop); }}>+ Add stop</button>
                    <MapLinks stop={stop} directions={false} />
                  </div>
                </div>
              </div>
            );
          }
          const item = plan[idx];
          const c = p.checkins[stop.id] ?? {};
          const isNext = !!live && live.nextIdx === idx && live.phase !== "done";
          const isDone = !!live && (idx < live.nextIdx || (live.phase === "done" && idx === plan.length - 1) || !!c.d);
          const proj = live?.eta[idx];
          const showTime = idx === 0 ? item.depart : item.arrive;
          const projShow = idx === 0 ? live?.etd[0] : proj;
          const diff = projShow != null ? (showTime - projShow) / 60000 : 0;
          const warn = idx > 0 ? hoursWarning(stop, proj ?? item.arrive) : null;
          const next = plan[idx + 1];
          return (
            <Fragment key={stop.id}>
              <div
                className={`tl-row ${isNext ? "is-next" : ""} ${isDone ? "is-done" : ""} ${p.selectedId === stop.id ? "is-selected" : ""}`}
                onClick={() => p.onSelect(stop.id)}
              >
                <div className="tl-time">
                  <b>{fmtTime(showTime, stop.tz)}</b>
                  <small>{tzAbbr(showTime, stop.tz)}</small>
                  {projShow != null && Math.abs(diff) >= 3 && (
                    <em className={`st-${statusOf(Math.round(diff))}`}>
                      {c.a || (idx === 0 && c.d) ? "actual " : "est "}
                      {fmtTime(projShow, stop.tz)}
                    </em>
                  )}
                </div>
                <div className={`tl-node kind-${stop.kind}`}>
                  <Icon name={stop.kind} size={14} />
                </div>
                <div className="tl-body">
                  <div className="tl-name">
                    {stop.name}
                    {stop.priority === "must" && <span className="tag tag-gold">TOP PICK</span>}
                    {c.a && !c.d && stop.kind !== "end" && <span className="tag tag-green">HERE</span>}
                  </div>
                  <div className="tl-meta">
                    {idx === 0 ? "Departure" : KIND_LABEL[stop.kind]} · {stop.city}
                    {stop.dwellMin > 0 && ` · ${stop.dwellMin} min stop`}
                  </div>
                  {warn && <div className="tl-warn">⚠ {warn}</div>}
                  {wx && <WxChip series={wx[idx]} t={proj ?? item.arrive} />}
                  {p.selectedId === stop.id && <StopDetails stop={stop} />}
                  <div className="tl-actions">
                    <MapLinks stop={stop} directions={idx > 0} />
                    {p.isActive && idx === 0 && !c.d && (
                      <button className="chip-btn chip-go" onClick={(e) => { e.stopPropagation(); p.onCheckin(stop.id, "d"); }}>
                        ▶ Start drive
                      </button>
                    )}
                    {p.isActive && idx > 0 && !c.a && (
                      <button className="chip-btn chip-go" onClick={(e) => { e.stopPropagation(); p.onCheckin(stop.id, "a"); }}>
                        ✓ Arrived
                      </button>
                    )}
                    {p.isActive && idx > 0 && c.a && !c.d && stop.kind !== "end" && (
                      <button className="chip-btn chip-go" onClick={(e) => { e.stopPropagation(); p.onCheckin(stop.id, "d"); }}>
                        ▶ Leaving
                      </button>
                    )}
                    {p.isActive && (c.a || c.d) && (
                      <button className="chip-btn chip-ghost" onClick={(e) => { e.stopPropagation(); p.onCheckin(stop.id, "clear"); }}>
                        Undo
                      </button>
                    )}
                    {stop.kind !== "start" && stop.kind !== "end" && (
                      <button className="chip-btn chip-ghost" onClick={(e) => { e.stopPropagation(); p.onToggle(stop); }}>
                        Skip
                      </button>
                    )}
                  </div>
                </div>
              </div>
              {next && (
                <div className={`tl-leg ${isDone && !isNext ? "is-done" : ""}`}>
                  <span>
                    ↓ {fmtDur(next.driveSec)} · {mi(next.distKm)} mi
                  </span>
                </div>
              )}
            </Fragment>
          );
        })}
      </div>

      <Notes notes={day.notes} />
    </div>
  );
}

function StopDetails({ stop }: { stop: Stop }) {
  return (
    <div className="tl-details" onClick={(e) => e.stopPropagation()}>
      <p>{stop.blurb}</p>
      {stop.tips && (
        <ul>
          {stop.tips.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
      {stop.hours && <div className="tl-hours">🕘 {stop.hours} <small>(holiday hours may differ)</small></div>}
      {stop.address && <div className="tl-hours">📍 {stop.address}</div>}
      {stop.website && (
        <a className="tl-web" href={stop.website} target="_blank" rel="noreferrer">
          Website ↗
        </a>
      )}
    </div>
  );
}

function Notes({ notes }: { notes: string[] }) {
  return (
    <div className="notes">
      <div className="section-label">SUGGESTED FLOW</div>
      <ul>
        {notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </div>
  );
}

/* ───────────────────────── Rest day ───────────────────────── */

export function RestPanel({ day, selectedId, onSelect }: { day: RestDay; selectedId: string | null; onSelect: (id: string) => void }) {
  return (
    <div className="panel-inner">
      <div className="day-head">
        <div className="kicker">
          DAY {dayNum(day.id)} · {day.weekday.toUpperCase()} {prettyDate(day.date)}
        </div>
        <h2 className="codename">{day.codename}</h2>
        <div className="day-title">{day.title} · no long drive</div>
      </div>
      <div className="poi-list">
        {day.pois.map((s) => (
          <div key={s.id} className={`poi ${selectedId === s.id ? "is-selected" : ""}`} onClick={() => onSelect(s.id)}>
            <div className={`tl-node kind-${s.kind}`}>
              <Icon name={s.kind} size={14} />
            </div>
            <div className="tl-body">
              <div className="tl-name">
                {s.name}
                {s.priority === "must" && <span className="tag tag-gold">TOP PICK</span>}
              </div>
              <div className="tl-meta">{s.city}</div>
              <p className="poi-blurb">{s.blurb}</p>
              {s.tips && <div className="tl-hours">{s.tips.join(" · ")}</div>}
              <div className="tl-actions">
                <MapLinks stop={s} directions={false} />
                {s.website && (
                  <a className="chip-btn" href={s.website} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                    Website ↗
                  </a>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      <Notes notes={day.notes} />
    </div>
  );
}

/* ───────────────────────── Overview ───────────────────────── */

export function Overview({
  plans,
  onOpen,
}: {
  plans: Record<string, PlanItem[]>;
  onOpen: (id: string) => void;
}) {
  let totalKm = 0, totalSec = 0;
  for (const pl of Object.values(plans)) {
    totalKm += pl[pl.length - 1].km;
    totalSec += pl.reduce((s, x) => s + x.driveSec, 0);
  }
  return (
    <div className="panel-inner">
      <div className="day-head">
        <div className="kicker">DEC 18 – 22, 2026</div>
        <h2 className="codename">{trip.title}</h2>
        <div className="day-title">{trip.subtitle}</div>
        <div className="stats">
          <div><b>{mi(totalKm).toLocaleString()}</b><span>MILES</span></div>
          <div><b>{Math.round(totalSec / 3600)}h</b><span>DRIVING</span></div>
          <div><b>5</b><span>DAYS</span></div>
          <div><b>{Object.values(plans).reduce((s, pl) => s + pl.length - 2, 0)}</b><span>STOPS</span></div>
        </div>
      </div>
      <div className="section-label">MISSIONS</div>
      <div className="mission-list">
        {trip.days.map((d) => {
          const pl = d.type === "drive" ? plans[d.id] : null;
          const stops = d.type === "drive" ? pl!.slice(1, -1).map((x) => x.stop.name) : d.pois.map((x) => x.name);
          return (
            <button key={d.id} className="mission" onClick={() => onOpen(d.id)}>
              <div className="mission-date">
                <b>{d.date.slice(8)}</b>
                <span>{d.weekday.toUpperCase()}</span>
              </div>
              <div className="mission-body">
                <div className="mission-title">{d.title}</div>
                <div className="mission-meta">
                  {pl
                    ? `${mi(pl[pl.length - 1].km)} mi · ${fmtDur(pl.reduce((s, x) => s + x.driveSec, 0))} driving · leave ${fmtTime(pl[0].depart, pl[0].stop.tz)}`
                    : "Free roam. No long drive."}
                </div>
                <div className="mission-stops">{stops.join(" · ") || "—"}</div>
              </div>
              <span className="mission-go">›</span>
            </button>
          );
        })}
      </div>
      <div className="notes">
        <div className="section-label">INTEL</div>
        <ul>
          <li>Stops are picked to be memorable and basically on the route, not for the cheapest gas.</li>
          <li>Optional shopping stops are off by default. Turn them on per day. Doing all of them adds about 4–5 hours.</li>
          <li>Check I-70 conditions in Colorado and Utah before Dec 20 (cotrip.org / udottraffic.utah.gov).</li>
          <li>Hours can change around Christmas. Check before you detour.</li>
          <li>Drive times are road-routed estimates scaled to typical Google Maps pace. Switch to Winter pace in Settings if roads are bad.</li>
        </ul>
      </div>
    </div>
  );
}
