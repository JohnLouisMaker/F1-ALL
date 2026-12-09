// Montagem da sessão: grid de largada, carros, estratégias iniciais.
import { planPractice, planQualy } from "../ai/practice-agent";
import { planStrategy } from "../ai/strategy-agent";
import { SES_META, TEAMS } from "../data/teams";
import type { Car, PracticeConfig, SessionWeather } from "../types";
import { S, basePace, gauss, lapsFor, paceForLap, perfOf } from "./engine";
import { resetEvents } from "./events";
import { defaultPracticeConfig } from "./practice-config";
import { initPracticeWeather, initWeather, initWeatherFrom } from "./weather";

/** Opções do fim de semana para o reset: grid vindo do resultado da
 *  sessão anterior, voltas/duração e clima configurados da sessão. */
export interface ResetOpts {
  /** Ordem do grid (chaves "ti-di") vinda da classificação anterior.
   *  Só vale se tiver as 22 chaves, sem repetir; senão o grid é
   *  sorteado por performance, como antes. */
  gridOrder?: string[];
  /** Voltas da corrida (0/ausente = padrão da pista). */
  lapsOverride?: number;
  /** Duração da classificação em minutos (ausente = 18 min). */
  durationMinOverride?: number;
  /** Clima configurado da sessão (ausente = clima aleatório). */
  weather?: SessionWeather;
}

function validGridOrder(g: string[] | undefined): string[] | null {
  if (g == null || g.length !== 22) return null;
  if (new Set(g).size !== 22) return null;
  if (!g.every((k) => /^\d+-\d+$/.test(k))) return null;
  return g;
}

export function reset(practiceCfg?: PracticeConfig, opts?: ResetOpts): void {
  const meta = SES_META[S.session];
  S.type = meta.type;
  S.clock = 0;
  S.grip = 0; // pista limpa: sem borracha no início da sessão
  S.ended = false;
  S.running = false;
  const isPractice = S.type === "practice";
  // Treino livre: duração e clima vêm da configuração da sessão; sem ela,
  // vale o padrão (60 min, clima variável).
  const cfg = isPractice ? (practiceCfg ?? defaultPracticeConfig()) : undefined;
  S.qualyStage = S.type === "qualy" ? 1 : 0;
  S.qualyDurationMin = opts?.durationMinOverride ?? 18;
  S.qualyParticipants = [];
  S.qualyStages = [];
  S.qualyFinalOrder = null;
  S.dur = isPractice
    ? cfg!.durationMin * 60
    : S.type === "qualy"
      ? S.qualyDurationMin * 60
      : meta.dur || 0;
  S.laps =
    S.type === "race"
      ? opts?.lapsOverride != null && opts.lapsOverride > 0
        ? opts.lapsOverride
        : lapsFor(S.track, S.session === "Sprint" ? "sprint" : "race")
      : 0;
  S.fastest = null;
  if (isPractice) initPracticeWeather(cfg!);
  else if (opts?.weather) initWeatherFrom(opts.weather);
  else initWeather();
  resetEvents();
  S._endDrawn = false;
  S.wxChanged = false;
  S.manualOrder = null; // nova sessão: volta à ordem natural

  // grid de largada (para corrida/sprint): no fim de semana, vem do
  // resultado da classificação; fora dele, é sorteado por performance.
  const drawnOrder = (() => {
    const temp: { ti: number; di: number; q: number }[] = [];
    TEAMS.forEach((tm, ti) =>
      tm.d.forEach((dr, di) => {
        temp.push({
          ti,
          di,
          q: basePace({ perf: perfOf(ti, di), form: gauss(0.22) }, "quali"),
        });
      }),
    );
    temp.sort((a, b) => a.q - b.q);
    return temp.map((x) => `${x.ti}-${x.di}`);
  })();
  const gridOrder = validGridOrder(opts?.gridOrder) ?? drawnOrder;

  const cars: Car[] = [];
  TEAMS.forEach((tm, ti) =>
    tm.d.forEach((dr, di) => {
      cars.push({
        ti,
        di,
        code: dr.code,
        name: dr.name,
        num: dr.num,
        col: tm.color,
        team: tm.name,
        logo: tm.logo ?? null,
        p: 0,
        floor: 0,
        lapStart: 0,
        best: null,
        last: null,
        laps: [],
        tyre: "M",
        wear: 0,
        stops: 0,
        pitLoss: 0,
        traffic: 0,
        drs: 0,
        retired: false,
        fin: false,
        finishTime: null,
        dnfLap: null,
        form: gauss(S.type === "qualy" ? 0.2 : 0.16),
        perf: perfOf(ti, di),
        skill: "NEUTRO",
        pace: "MEDIO",
        lt: 0,
      });
    }),
  );

  const isRace = S.type === "race";
  cars.forEach((c) => {
    if (isRace) {
      const gi = gridOrder.indexOf(`${c.ti}-${c.di}`);
      c.gridPos = gi;
      // Grid parado em 2 colunas, escalonado, igual à F1: fileira =
      // gi/2, lado alternado (gi par à esquerda, ímpar à direita) e
      // uma fileira por trás da outra, atrás da linha de chegada.
      // P1/P2 ficam na frente (p menos negativo) e order() segue certa.
      const row = Math.floor(gi / 2);
      c.p = -(row + 1) * 0.004;
      c.gridLat = (gi % 2 === 0 ? -1 : 1) * 0.35;
      c.floor = Math.floor(c.p);
      c.tyre = gi < 10 ? "S" : gi < 16 ? "M" : "H";
      // estratégia inicial (agente de estratégia)
      c.strategy = planStrategy(c.tyre, S.laps);
    } else if (S.type === "practice") {
      // Treino livre: todos começam nos boxes com o programa da IA,
      // moldado pela configuração da sessão (duração e voltas).
      c.pr = planPractice(c, S.dur, cfg);
      c.startDelay = undefined;
    } else if (S.type === "qualy") {
      // Classificação (Q1–Q3 e SQ1–SQ3): mesma mecânica de boxes do
      // treino, mas com programa de voltas rápidas e saídas escalonadas.
      c.p = 0;
      c.floor = 0;
      c.tyre = "S";
      c.pr = planQualy(c, S.dur);
      c.startDelay = undefined;
    } else {
      c.p = 0;
      c.floor = 0;
      c.tyre = "S";
      c.startDelay = Math.random() * 0.6;
    }
    c.lt = paceForLap(c);
    c.lapStart = 0;
  });
  S.cars = cars;
  S.grid = gridOrder;
  if (S.type === "qualy")
    S.qualyParticipants = cars.map((c) => `${c.ti}-${c.di}`);
  if (isRace)
    cars.forEach((c) => {
      c.gridPos = gridOrder.indexOf(`${c.ti}-${c.di}`);
    });
}
