// Núcleo da simulação: estado da sessão (S), ritmo, voltas, eventos de corrida.
// Também hospeda os utilitários compartilhados (tempos, aleatório).
import { drsFactor, overtakeLunge } from "../ai/overtaking-agent";
import { pitLossSeconds, shouldPit } from "../ai/pit-agent";
import { planQualy, practiceLapDone, practiceTick } from "../ai/practice-agent";
import { directorOnRetirement, directorRandomCheck } from "../ai/race-director";
import { nextCompound } from "../ai/strategy-agent";
import { TEAMS } from "../data/teams";
import { TRACKS } from "../data/tracks";
import type { Car, QualyStageResult, SessionState } from "../types";
import { events, maybeRetire, tickNeutralisation } from "./events";
import { tyreOffset, tyreWear } from "./tyres";
import {
  tempPace,
  tempWearFactor,
  updateWeather,
  weather,
  weatherPace,
  weatherWearFactor,
} from "./weather";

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
  manualOrder: null,
  qualyStage: 0,
  qualyDurationMin: 18,
  qualyParticipants: [],
  qualyStages: [],
  qualyFinalOrder: null,
  grip: 0,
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

/** Troca manual instantânea de composto, inclusive durante a corrida. */
export function changeTyre(c: Car, tyre: Car["tyre"]): void {
  if (c.retired || c.fin) return;
  c.tyre = tyre;
  c.wear = 0;
}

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
  const skill = c.skill ?? "NEUTRO";
  const pace = c.pace ?? "MEDIO";
  const paceDelta: Record<NonNullable<Car["pace"]>, number> = {
    PESSIMO: 0.82,
    RUIM: 0.42,
    MEDIO: 0,
    BOM: -0.3,
    EXCELENTE: -0.62,
  };
  const paceRisk: Record<NonNullable<Car["pace"]>, number> = {
    PESSIMO: 0.72,
    RUIM: 0.86,
    MEDIO: 1,
    BOM: 1.14,
    EXCELENTE: 1.32,
  };
  const skillRisk =
    skill === "PUSHING" ? 1.25 : skill === "GERENCIANDO_PNEU" ? 0.7 : 1;
  const controlError = 0.045 * paceRisk[pace] * skillRisk;
  const race = S.type === "race";
  if (!race) {
    let t =
      basePace(c, S.type) +
      paceDelta[pace] +
      (S.session === "Qualy" ? gauss(0.11) : gauss(0.16)) +
      gauss(controlError);
    if (c.pr) {
      // Composto e desgaste passam a contar também (leve) no treino e
      // na classificação.
      t += tyreOffset(c.tyre) + c.wear * 0.8 + tempPace();
      // Volta de saída/entrada é lenta; nos boxes, a próxima é a de saída.
      if (c.pr.pit !== "track") t += 9;
      // Simulação de classificação: empurra; long run: ritmo de corrida.
      const goal = c.pr.stints[c.pr.stint]?.goal;
      if (goal === "qualisim") t -= 0.15;
      else if (goal === "longrun") t += 0.25;
    }
    // Pista emborrachada: mais aderência, volta mais rápida.
    t -= S.grip * 0.4;
    return t;
  }
  const lapFrac = clamp(c.p / Math.max(1, S.laps), 0, 1);
  const fuel =
    S.session === "Sprint" ? 0.55 * (1 - lapFrac) : 1.65 * (1 - lapFrac);
  let t =
    basePace(c, "race") +
    paceDelta[pace] +
    gauss(controlError) +
    fuel +
    tyreOffset(c.tyre) +
    c.wear * 1.45 +
    gauss(0.075) +
    c.pitLoss;
  // Pista emborrachada: mais aderência, volta mais rápida.
  t -= S.grip * 0.4;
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
  const isPractice = S.type === "practice";
  // Treino livre e classificação usam a mesma mecânica de boxes
  // (saída, volta rápida, entrada, nova tentativa).
  const hasPitProgram = isPractice || S.type === "qualy";
  if (updateWeather(dt)) S.wxChanged = true;
  // Chuva lava a pista: a aderência cai enquanto chove.
  if (weather.cond === "chuva")
    S.grip = Math.max(0.2, S.grip - dt * 0.0002);
  if (isRace) directorRandomCheck(S, dt);
  if (!isRace && S.clock >= S.dur) {
    S.clock = S.dur;
    if (S.type === "qualy" && S.qualyStage < 3) {
      advanceQualyStage();
      return;
    }
    endSession();
    return;
  }

  // Treino/classificação: quantos carros estão fora dos boxes (calculado
  // uma vez por tick; o agente usa para adiar a saída e buscar volta
  // limpa). Aposentados (DNF manual) não contam: não estão na pista.
  let onTrack = 0;
  if (hasPitProgram) {
    for (let i = 0; i < S.cars.length; i++) {
      const c = S.cars[i];
      if (c.retired) continue;
      const pr = c.pr;
      if (pr && pr.pit !== "in") onTrack++;
    }
  }
  // ordem para tráfego
  const activeKeys = S.type === "qualy" ? new Set(S.qualyParticipants) : null;
  const running = S.cars
    .filter(
      (c) => !c.retired && !c.fin && (!activeKeys || activeKeys.has(carKey(c))),
    )
    .sort((a, b) => b.p - a.p);
  const leadFloor0 = running.length ? Math.floor(running[0].p) : -1;
  for (let i = 0; i < running.length; i++) {
    const c = running[i];
    if (isRace && c.p >= S.laps) continue;
    if (hasPitProgram && c.pr) {
      // Treino/classificação: a IA decide a saída dos boxes; parado lá,
      // não avança.
      practiceTick(c, S.clock, S.dur, onTrack, S.grip);
      if (c.pr.pit === "in") {
        c.lt = paceForLap(c);
        continue;
      }
    } else if (!isRace && S.clock < (c.startDelay ?? 0)) {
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
  // A pista emborracha: cada volta completada aumenta a aderência
  // (na chuva a borracha não assenta — a lavagem é feita em step()).
  if (weather.cond !== "chuva") S.grip = Math.min(1, S.grip + 0.015);
  const isRace = S.type === "race";
  const skill = c.skill ?? "NEUTRO";
  const pace = c.pace ?? "MEDIO";
  const paceWear: Record<NonNullable<Car["pace"]>, number> = {
    PESSIMO: 0.72,
    RUIM: 0.86,
    MEDIO: 1,
    BOM: 1.16,
    EXCELENTE: 1.34,
  };
  if (!isRace) {
    if (c.pr) {
      // Transição de estado (saída -> pista -> entrada -> boxes), tanto
      // no treino livre quanto na classificação.
      practiceLapDone(c, S.clock, S.dur);
      // Desgaste passa a contar (leve).
      c.wear +=
        tyreWear(c.tyre) *
        weatherWearFactor() *
        tempWearFactor() *
        paceWear[pace];
    }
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
  c.wear += tyreWear(c.tyre) * weatherWearFactor() * paceWear[pace];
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
  if (S.type === "qualy" && S.qualyStage === 3) {
    const finalOrder = order();
    const finalStage: QualyStageResult = {
      stage: 3,
      order: finalOrder.map(carKey),
      times: Object.fromEntries(finalOrder.map((c) => [carKey(c), c.best])),
      laps: Object.fromEntries(finalOrder.map((c) => [carKey(c), [...c.laps]])),
    };
    S.qualyStages.push(finalStage);
    const q1Eliminated = S.qualyStages[0]?.order.slice(16) ?? [];
    const q2Eliminated = S.qualyStages[1]?.order.slice(10) ?? [];
    S.qualyFinalOrder = [...finalStage.order, ...q2Eliminated, ...q1Eliminated];
  }
  S.ended = true;
  S.running = false;
  // Fim do treino/classificação: todo mundo volta aos boxes.
  if (S.type === "practice" || S.type === "qualy") {
    for (const c of S.cars) if (c.pr) c.pr.pit = "in";
  }
}

const carKey = (c: Car): string => `${c.ti}-${c.di}`;

/** Fecha a etapa atual, elimina quem ficou fora do corte e prepara a próxima. */
function advanceQualyStage(): void {
  const stage = S.qualyStage as 1 | 2 | 3;
  const stageOrder = order();
  const snapshot: QualyStageResult = {
    stage,
    order: stageOrder.map(carKey),
    times: Object.fromEntries(stageOrder.map((c) => [carKey(c), c.best])),
    laps: Object.fromEntries(stageOrder.map((c) => [carKey(c), [...c.laps]])),
  };
  S.qualyStages.push(snapshot);

  const survivorsCount = stage === 1 ? 16 : 10;
  const nextCars = stageOrder.slice(0, survivorsCount);
  const nextKeys = new Set(nextCars.map(carKey));
  const allKeys = new Set(S.qualyParticipants);
  S.qualyParticipants = nextCars.map(carKey);

  S.qualyStage = (stage + 1) as 2 | 3;
  S.clock = 0;
  // Durações padrão equivalentes a 18/15/12 min; o ajuste configurado
  // para a classificação escala as três etapas sem mudar essa diferença.
  const baseMin = S.qualyDurationMin;
  S.dur = Math.max(1, baseMin - (S.qualyStage - 1) * 3) * 60;

  // Os eliminados deixam a pista; os classificados iniciam a etapa seguinte
  // com uma nova tentativa, sem apagar os snapshots já registrados. Cada
  // classificados recebe um novo programa de boxes para a etapa.
  for (const c of S.cars) {
    if (!allKeys.has(carKey(c))) continue;
    if (!nextKeys.has(carKey(c))) {
      c.p = -1;
      c.floor = -1;
      c.pr = undefined;
      continue;
    }
    c.p = 0;
    c.floor = 0;
    c.lapStart = 0;
    c.best = null;
    c.last = null;
    c.laps = [];
    c.tyre = "S";
    c.wear = 0;
    c.pr = planQualy(c, S.dur);
    c.startDelay = undefined;
  }
}

export function order(): Car[] {
  const isRace = S.type === "race";
  const byBest = (a: Car, b: Car) => (a.best ?? 1e9) - (b.best ?? 1e9);
  // Treino/qualy: aposentados (DNF manual) saem da classificação ativa
  // e vão para o fim, com os tempos registrados preservados. A ordem
  // manual, quando ativa, vale só para os pilotos em atividade.
  if (!isRace) {
    if (S.type === "qualy" && S.ended && S.qualyFinalOrder) {
      const byKey = new Map(S.cars.map((c) => [carKey(c), c]));
      return S.qualyFinalOrder.flatMap((key) => {
        const c = byKey.get(key);
        return c ? [c] : [];
      });
    }
    const participants =
      S.type === "qualy" && S.qualyStage > 0
        ? new Set(S.qualyParticipants)
        : null;
    const eligible = S.cars.filter(
      (c) => !participants || participants.has(carKey(c)),
    );
    if (S.type === "qualy") {
      const retired = eligible.filter((c) => c.retired).sort(byBest);
      const active = eligible.filter((c) => !c.retired).sort(byBest);
      return [...active, ...retired];
    }
    const retired = eligible.filter((c) => c.retired).sort(byBest);
    const active = eligible.filter((c) => !c.retired);
    if (S.manualOrder) {
      const byKey = new Map(active.map((c) => [`${c.ti}-${c.di}`, c]));
      const listed: Car[] = [];
      for (const k of S.manualOrder) {
        const c = byKey.get(k);
        if (c) {
          listed.push(c);
          byKey.delete(k);
        }
      }
      const rest = [...byKey.values()].sort(byBest);
      return [...listed, ...rest, ...retired];
    }
    return [...active.sort(byBest), ...retired];
  }
  return [...S.cars].sort((a, b) => {
    if (a.fin && b.fin) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    if (a.fin) return -1;
    if (b.fin) return 1;
    if (a.retired && b.retired) return b.floor - a.floor || b.p - a.p;
    if (a.retired) return 1;
    if (b.retired) return -1;
    return b.p - a.p;
  });
}
