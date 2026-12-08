// Núcleo da simulação: estado da sessão (S), ritmo, voltas, eventos de corrida.
// Também hospeda os utilitários compartilhados (tempos, aleatório).
import { drsFactor, overtakeLunge } from "../ai/overtaking-agent";
import { pitLossSeconds, shouldPit } from "../ai/pit-agent";
import { directorOnRetirement, directorRandomCheck } from "../ai/race-director";
import { nextCompound } from "../ai/strategy-agent";
import { TEAMS } from "../data/teams";
import { TRACKS } from "../data/tracks";
import type { Car, SessionState } from "../types";
import { events, maybeRetire, tickNeutralisation } from "./events";
import { tyreOffset, tyreWear } from "./tyres";
import { updateWeather, weatherPace, weatherWearFactor } from "./weather";

export const S: SessionState = {
  track: TRACKS[0],
  session: "Corrida",
  type: "race",
  cars: [],
  running: false,
  ended: false,
  clock: 0,
  dur: 0,
  laps: 0,
  speed: 20,
  W: 0,
  H: 0,
  grid: [],
  fastest: null,
  lastLapTimes: [],
  _endDrawn: false,
  wxChanged: false,
};

export const fmtTime = (s: number | null | undefined): string =>
  s == null
    ? "—"
    : s >= 60
      ? Math.floor(s / 60) + ":" + (s % 60).toFixed(3).padStart(6, "0")
      : s.toFixed(3);

export const fmtGap = (s: number | null | undefined): string =>
  s == null
    ? "—"
    : "+" +
      (s >= 60
        ? Math.floor(s / 60) + ":" + (s % 60).toFixed(3).padStart(6, "0")
        : s.toFixed(3));

export const rnd = (a: number, b: number): number =>
  a + Math.random() * (b - a);

export const gauss = (sd = 1): number => {
  let u = 0;
  let v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * sd;
};

export const clamp = (v: number, a: number, b: number): number =>
  Math.max(a, Math.min(b, v));

export const mins = (s: number): string =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

export const lapsFor = (
  tr: { name: string; length: number },
  type: string,
): number =>
  type === "race"
    ? tr.name === "Mônaco"
      ? 78
      : Math.max(40, Math.round(305000 / tr.length))
    : Math.max(14, Math.round(100000 / tr.length));

export function perfOf(ti: number, di: number): number {
  const tm = TEAMS[ti];
  return 0.68 * tm.car + 0.32 * tm.d[di].r;
}

export function recalcForm(c: Car): void {
  const tm = TEAMS[c.ti];
  c.perf = 0.68 * tm.car + 0.32 * tm.d[c.di].r;
}

export type PaceMode = "quali" | "qualy" | "race" | "practice";

export function basePace(
  c: Pick<Car, "perf" | "form">,
  mode: PaceMode,
): number {
  // mode: 'quali' | 'race' | 'practice'
  const pole = S.track.pole;
  const delta = (95 - c.perf) * 0.062; // segundos por ponto de performance
  if (mode === "quali")
    return pole + 0.12 + delta * 0.9 + c.form + weatherPace();
  if (mode === "practice")
    return pole + 0.85 + delta * 1.05 + c.form * 1.4 + weatherPace();
  return pole + 0.85 + delta * 1.45 + c.form * 0.9 + weatherPace(); // corrida base
}

export function paceForLap(c: Car): number {
  const race = S.type === "race";
  if (!race) {
    return (
      basePace(c, S.type) + (S.session === "Qualy" ? gauss(0.11) : gauss(0.16))
    );
  }
  const lapFrac = clamp(c.p / Math.max(1, S.laps), 0, 1);
  const fuel =
    S.session === "Sprint" ? 0.55 * (1 - lapFrac) : 1.65 * (1 - lapFrac);
  let t =
    basePace(c, "race") +
    fuel +
    tyreOffset(c.tyre) +
    c.wear * 1.45 +
    gauss(0.075) +
    c.pitLoss;
  // ar sujo (tráfego)
  if (c.traffic > 0) t += 0.18 * c.traffic;
  if (c.drs > 0) t -= 0.3 * c.drs; // DRS: perseguidor a menos de 1s ganha ritmo
  c.pitLoss = 0;
  return Math.max(t, S.track.pole * 0.94);
}

export function step(dt: number): void {
  if (S.ended) return;
  S.clock += dt;
  const isRace = S.type === "race";
  if (updateWeather(dt)) S.wxChanged = true;
  if (isRace) directorRandomCheck(S, dt);
  if (!isRace && S.clock >= S.dur) {
    S.clock = S.dur;
    endSession();
    return;
  }

  // ordem para tráfego
  const running = S.cars
    .filter((c) => !c.retired && !c.fin)
    .sort((a, b) => b.p - a.p);
  const leadFloor0 = running.length ? Math.floor(running[0].p) : -1;
  for (let i = 0; i < running.length; i++) {
    const c = running[i];
    if (isRace && c.p >= S.laps) continue;
    if (!isRace && S.clock < (c.startDelay ?? 0)) {
      c.lt = paceForLap(c);
      continue;
    }
    const ahead = running[i - 1];
    let traffic = 0;
    let drs = 0;
    if (ahead && isRace) {
      const gap = (ahead.p - c.p) * c.lt;
      if (gap > 0 && gap < 0.9) traffic = 1 - gap / 0.9;
      if (!events.sc && !events.vsc && gap > 0) {
        drs = drsFactor(gap);
        if (drs > 0 && overtakeLunge(c, ahead, gap, dt)) c.p += 0.0006;
      }
    }
    c.traffic = traffic;
    c.drs = drs;
    let adv = dt / Math.max(1, c.lt);
    if (events.sc) {
      adv *= 0.45; // safety car: todo mundo no ritmo do carro de segurança
      const gapS = ahead ? (ahead.p - c.p) * c.lt : 0;
      if (ahead && gapS > 2) adv *= 1.3; // pelotão se reagrupa
    } else if (events.vsc) {
      adv *= 0.6; // VSC: ritmo reduzido, gaps congelados
    }
    c.p += adv;

    const f1 = Math.floor(c.p);
    if (f1 > c.floor) {
      c.floor = f1;
      if (f1 >= 1) {
        const lt = c.lt;
        c.lapStart = S.clock;
        c.last = lt;
        if (c.best == null || lt < c.best) c.best = lt;
        c.laps.push(lt);
        onLap(c, f1);
        if (c.retired || c.fin) continue;
      } else {
        c.lapStart = S.clock;
      }
    }
    if (isRace && c.p >= S.laps) {
      finishCar(c);
    }
  }
  if (
    isRace &&
    leadFloor0 >= 0 &&
    running.length &&
    Math.floor(running[0].p) > leadFloor0
  )
    tickNeutralisation();
  if (isRace && S.cars.every((c) => c.fin || c.retired)) endSession();
}

export function onLap(c: Car, lap: number): void {
  const isRace = S.type === "race";
  if (!isRace) {
    c.lt = paceForLap(c);
    return;
  }
  if (lap >= S.laps) {
    c.lt = paceForLap(c);
    return;
  }

  // falha mecânica / abandono (evento; o diretor de prova pode neutralizar)
  const dnf = maybeRetire(c, lap);
  if (dnf) {
    c.retired = true;
    c.dnfLap = lap;
    directorOnRetirement(c, lap, dnf.reason);
    return;
  }
  // desgaste / pit stop (decidido pelo agente de pit)
  c.wear += tyreWear(c.tyre) * weatherWearFactor();
  if (
    shouldPit(c, {
      lap,
      laps: S.laps,
      underSC: events.sc,
      underVSC: events.vsc,
    })
  ) {
    c.pitLoss = pitLossSeconds(events.sc);
    c.tyre = nextCompound(c);
    c.wear = 0;
    c.stops++;
  }
  c.lt = paceForLap(c);
}

export function finishCar(c: Car): void {
  c.fin = true;
  const over = c.p - S.laps;
  c.p = S.laps;
  c.finishTime = S.clock - Math.max(0, over * c.lt);
  c.floor = S.laps;
}

export function endSession(): void {
  if (S.ended) return;
  S.ended = true;
  S.running = false;
}

export function order(): Car[] {
  const isRace = S.type === "race";
  return [...S.cars].sort((a, b) => {
    if (isRace) {
      if (a.fin && b.fin) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
      if (a.fin) return -1;
      if (b.fin) return 1;
      if (a.retired && b.retired) return b.floor - a.floor || b.p - a.p;
      if (a.retired) return 1;
      if (b.retired) return -1;
      return b.p - a.p;
    }
    return (a.best ?? 1e9) - (b.best ?? 1e9);
  });
}
