import { kmAtSec, secAtKm } from "./geo";
import type { Checkins, DriveDay, PlanItem, Route } from "./types";

export function departInstant(day: DriveDay, hhmm: string): number {
  return Date.parse(`${day.date}T${hhmm}:00${day.utcOffset}`);
}

/** Planned schedule for a drive day given which stops are switched on. */
export function buildPlan(
  day: DriveDay,
  route: Route,
  isOn: (id: string) => boolean,
  departHHMM: string,
  pace: number
): PlanItem[] {
  const t0 = departInstant(day, departHHMM);
  const stops = day.stops.filter((s) => s.kind === "start" || s.kind === "end" || isOn(s.id));
  const items: PlanItem[] = [];
  stops.forEach((stop, i) => {
    const km = route.stopKm[stop.id];
    const routeSec = route.stopSec[stop.id];
    if (i === 0) {
      items.push({ stop, km, routeSec, driveSec: 0, distKm: 0, arrive: t0, depart: t0 });
      return;
    }
    const prev = items[i - 1];
    const driveSec = (routeSec - prev.routeSec) * pace;
    const arrive = prev.depart + driveSec * 1000;
    const depart = stop.kind === "end" ? arrive : arrive + stop.dwellMin * 60000;
    items.push({ stop, km, routeSec, driveSec, distKm: km - prev.km, arrive, depart });
  });
  return items;
}

/** Where the plan says you should be at time t (km along the route). */
export function plannedKmAt(plan: PlanItem[], route: Route, t: number, pace: number): number {
  if (t <= plan[0].depart) return 0;
  for (let i = 1; i < plan.length; i++) {
    const prev = plan[i - 1], cur = plan[i];
    if (t < cur.arrive) {
      const elapsed = (t - prev.depart) / 1000 / pace;
      return kmAtSec(route, prev.routeSec + elapsed);
    }
    if (t <= cur.depart) return cur.km;
  }
  return route.totalKm;
}

export type Phase = "pre" | "driving" | "atStop" | "done";
export type Source = "gps" | "checkin" | "plan";

export interface Live {
  phase: Phase;
  source: Source;
  nextIdx: number;
  /** minutes: positive = ahead of schedule, negative = behind. null = unknown */
  deltaMin: number | null;
  eta: number[];
  etd: number[];
  posKm: number;
  remainingSec: number; // drive seconds to next target
  remainingKm: number;
  progress: number; // 0..1 of day distance
  lateStart: boolean;
}

interface LiveOpts {
  posKm: number | null; // snapped GPS / sim position, null when unknown or off-route
  checkins: Checkins;
  pace: number;
}

export function computeLive(plan: PlanItem[], route: Route, now: number, opts: LiveOpts): Live {
  const { checkins, pace } = opts;
  const n = plan.length;
  const last = n - 1;
  const ci = (i: number) => checkins[plan[i].stop.id] ?? {};
  const driveMs = (fromKm: number, toKm: number) =>
    Math.max(0, secAtKm(route, toKm) - secAtKm(route, fromKm)) * pace * 1000;

  let phase: Phase = "driving";
  let source: Source = "plan";
  let nextIdx = 1;
  let anchorEta = plan[1].arrive; // ETA for nextIdx (arrival) or projected departure when atStop
  let posKm = 0;
  let lateStart = false;

  // Latest check-in index (any arrival/departure)
  let lastCi = -1;
  for (let i = 0; i < n; i++) if (ci(i).a || ci(i).d) lastCi = i;

  const started = !!ci(0).d || (opts.posKm != null && opts.posKm > 1.5) || lastCi > 0;

  if (ci(last).a) {
    phase = "done";
    source = "checkin";
    nextIdx = last;
    anchorEta = ci(last).a!;
    posKm = route.totalKm;
  } else if (opts.posKm != null && started) {
    source = "gps";
    posKm = opts.posKm;
    // At a stop (arrived, not departed, still close)?
    const atIdx = plan.findIndex((p, i) => i > 0 && ci(i).a && !ci(i).d && Math.abs(p.km - posKm) < 1.2);
    if (atIdx > 0) {
      phase = "atStop";
      nextIdx = atIdx;
      anchorEta = Math.max(now, ci(atIdx).a! + plan[atIdx].stop.dwellMin * 60000);
    } else {
      nextIdx = plan.findIndex((p, i) => i > 0 && p.km > posKm + 0.15 && !ci(i).a);
      if (nextIdx < 0) nextIdx = last;
      anchorEta = now + driveMs(posKm, plan[nextIdx].km);
    }
  } else if (lastCi >= 0) {
    source = "checkin";
    const c = ci(lastCi);
    if (c.a && !c.d && lastCi > 0) {
      phase = "atStop";
      nextIdx = lastCi;
      posKm = plan[lastCi].km;
      anchorEta = Math.max(now, c.a + plan[lastCi].stop.dwellMin * 60000);
    } else {
      const depTime = c.d ?? c.a!;
      nextIdx = Math.min(last, lastCi + 1);
      const expected = depTime + driveMs(plan[lastCi].km, plan[nextIdx].km);
      anchorEta = Math.max(expected, now);
      // estimate position along the leg by elapsed time
      const frac = Math.min(1, Math.max(0, (now - depTime) / Math.max(1, expected - depTime)));
      posKm = plan[lastCi].km + (plan[nextIdx].km - plan[lastCi].km) * frac;
    }
  } else {
    // No signal, no check-ins
    source = "plan";
    if (now < plan[0].depart || opts.posKm != null) {
      phase = "pre";
      nextIdx = 1;
      lateStart = now > plan[0].depart;
      const startAt = Math.max(now, plan[0].depart);
      anchorEta = startAt + (plan[1].arrive - plan[0].depart);
    } else {
      // assume running to plan
      const idx = plan.findIndex((p) => p.arrive > now);
      nextIdx = idx < 0 ? last : Math.max(1, idx);
      anchorEta = plan[nextIdx].arrive;
      const prev = plan[nextIdx - 1];
      const frac = Math.min(1, Math.max(0, (now - prev.depart) / Math.max(1, plan[nextIdx].arrive - prev.depart)));
      posKm = prev.km + (plan[nextIdx].km - prev.km) * frac;
    }
  }

  // Project ETAs / ETDs
  const eta = new Array<number>(n);
  const etd = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const p = plan[i];
    const c = ci(i);
    if (i < nextIdx) {
      eta[i] = c.a ?? (i === 0 ? c.d ?? p.arrive : p.arrive);
      etd[i] = c.d ?? (i === 0 && phase === "pre" ? Math.max(now, p.depart) : p.depart);
    } else if (i === nextIdx) {
      if (phase === "atStop") {
        eta[i] = c.a!;
        etd[i] = anchorEta;
      } else {
        eta[i] = anchorEta;
        etd[i] = p.stop.kind === "end" ? anchorEta : anchorEta + p.stop.dwellMin * 60000;
      }
    } else {
      eta[i] = etd[i - 1] + p.driveSec * 1000;
      etd[i] = p.stop.kind === "end" ? eta[i] : eta[i] + p.stop.dwellMin * 60000;
    }
  }

  let deltaMin: number | null = null;
  if (phase === "atStop") deltaMin = Math.round((plan[nextIdx].depart - etd[nextIdx]) / 60000);
  else if (phase === "done") deltaMin = Math.round((plan[last].arrive - eta[last]) / 60000);
  else if (phase === "pre") deltaMin = lateStart ? Math.round((plan[1].arrive - eta[1]) / 60000) : null;
  else if (source !== "plan") deltaMin = Math.round((plan[nextIdx].arrive - eta[nextIdx]) / 60000);
  else deltaMin = null;

  const target = plan[nextIdx];
  const remainingKm = Math.max(0, target.km - posKm);
  const remainingSec = phase === "atStop" || phase === "done" ? 0 : driveMs(posKm, target.km) / 1000;

  return {
    phase,
    source,
    nextIdx,
    deltaMin,
    eta,
    etd,
    posKm,
    remainingSec,
    remainingKm,
    progress: Math.min(1, posKm / route.totalKm),
    lateStart,
  };
}

export type Status = "ahead" | "ontime" | "behind" | "unknown";
export function statusOf(delta: number | null): Status {
  if (delta == null) return "unknown";
  if (delta > 10) return "ahead";
  if (delta < -10) return "behind";
  return "ontime";
}
