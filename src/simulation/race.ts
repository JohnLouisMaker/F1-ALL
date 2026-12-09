// Montagem da sessão: grid de largada, carros, estratégias iniciais.
import { planPractice } from "../ai/practice-agent";
import { planStrategy } from "../ai/strategy-agent";
import { SES_META, TEAMS } from "../data/teams";
import { defaultPracticeConfig } from "./practice-config";
import type { Car, PracticeConfig } from "../types";
import { S, basePace, gauss, lapsFor, paceForLap, perfOf } from "./engine";
import { resetEvents } from "./events";
import { initPracticeWeather, initWeather } from "./weather";

export function reset(practiceCfg?: PracticeConfig): void {
  const meta = SES_META[S.session];
  S.type = meta.type;
  S.clock = 0;
  S.ended = false;
  S.running = false;
  const isPractice = S.type === "practice";
  // Treino livre: duração e clima vêm da configuração da sessão; sem ela,
  // vale o padrão (60 min, clima variável).
  const cfg = isPractice ? (practiceCfg ?? defaultPracticeConfig()) : undefined;
  S.dur = isPractice ? cfg!.durationMin * 60 : meta.dur || 0;
  S.laps =
    S.type === "race"
      ? lapsFor(S.track, S.session === "Sprint" ? "sprint" : "race")
      : 0;
  S.fastest = null;
  if (isPractice) initPracticeWeather(cfg!);
  else initWeather();
  resetEvents();
  S._endDrawn = false;
  S.wxChanged = false;
  S.manualOrder = null; // nova sessão: volta à ordem natural

  // grid de largada (para corrida/sprint)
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
  const gridOrder = temp.map((x) => `${x.ti}-${x.di}`);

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
  if (isRace)
    cars.forEach((c) => {
      c.gridPos = gridOrder.indexOf(`${c.ti}-${c.di}`);
    });
}
