// Agente de treino livre: decide quando cada piloto sai dos boxes, quantas
// voltas faz e quando volta para ajustes. Só vale para TL1/TL2/TL3.
// Forma da sessão (como na F1 real): movimento no início, meio mais calmo e
// correria nos últimos ~10 min. Clima, temperaturas e tráfego pesam na
// decisão; cada piloto tem um traço próprio sorteado no reset, então cada
// sessão é diferente. Aleatoriedade só no planejamento (reset) e em atrasos
// comprometidos — nunca moeda pura por tick. Barato por tick: O(1) por carro,
// sem alocação no caminho quente.
import type {
  Car,
  PracticeConfig,
  PracticeGoal,
  PracticeState,
  PracticeStint,
} from "../types";
import { chooseTyre } from "../simulation/tyres";
import { weather, weatherForecast, weatherTemps } from "../simulation/weather";

const clamp = (v: number, a: number, b: number): number =>
  Math.max(a, Math.min(b, v));
const rand = (a: number, b: number): number => a + Math.random() * (b - a);

/** Orçamento de voltas rápidas do piloto a partir da configuração
 * (por piloto direto; por equipe, metade para cada piloto). */
function lapBudgetFor(c: Car, cfg?: PracticeConfig): number | undefined {
  if (!cfg) return undefined;
  if (cfg.lapMode === "perDriver" && cfg.lapsPerDriver)
    return cfg.lapsPerDriver;
  if (cfg.lapMode === "perTeam" && cfg.lapsPerTeam)
    return c.di === 0
      ? Math.ceil(cfg.lapsPerTeam / 2)
      : Math.floor(cfg.lapsPerTeam / 2);
  return undefined;
}

/** Planeja o programa de treinos de um piloto (chamado no reset). */
export function planPractice(
  c: Car,
  dur: number,
  cfg?: PracticeConfig,
): PracticeState {
  // Traço do piloto: desempenho + sorteio no reset. Pilotos diferentes se
  // comportam diferente e cada sessão sorteia de novo.
  const eagerness = clamp(
    0.45 +
      (c.perf - 82) * 0.015 +
      (Math.random() + Math.random() + Math.random() - 1.5) * 0.22,
    0.15,
    0.95,
  );
  // Sessão curta tem menos stints (não cabe o programa cheio em 30 min).
  const n =
    dur < 2400
      ? 2 + Math.floor(Math.random() * 2)
      : 3 + Math.floor(Math.random() * 3); // 2–3 ou 3–5 stints
  const stints: PracticeStint[] = [];
  for (let i = 0; i < n; i++) {
    const last = i === n - 1;
    const goal: PracticeGoal =
      i === 0
        ? "install"
        : last
          ? "qualisim"
          : Math.random() < 0.45
            ? "longrun"
            : "qualisim";
    const laps =
      goal === "install"
        ? 2 + Math.floor(Math.random() * 2)
        : goal === "longrun"
          ? 4 + Math.floor(Math.random() * 3)
          : 2 + Math.floor(Math.random() * 2);
    // O composto NÃO é fixado aqui: a cada saída dos boxes a IA
    // escolhe o pneu pelo clima da hora (chooseTyre, em exitPits).
    stints.push({ laps, goal });
  }
  const lapBudget = lapBudgetFor(c, cfg);
  // Orçamento de voltas: enxuga o programa (do último stint para trás) até
  // caber; se nem 1 volta por stint couber, corta stints (mantém ao menos 1).
  if (lapBudget != null) {
    let total = stints.reduce((s, x) => s + x.laps, 0);
    for (let i = stints.length - 1; i >= 0 && total > lapBudget; i--) {
      const cut = Math.min(stints[i].laps - 1, total - lapBudget);
      if (cut > 0) {
        stints[i].laps -= cut;
        total -= cut;
      }
    }
    while (stints.length > 1 && total > lapBudget) {
      total -= stints[stints.length - 1].laps;
      stints.pop();
    }
    if (stints.length > 1) stints[stints.length - 1].goal = "qualisim";
  }
  // Horas planejadas de saída: a primeira saída é espalhada pelos
  // primeiros ~30% da sessão — ansiosos cedo, calmos depois, alguns
  // esperando a pista evoluir —, o meio é espaçado e o último stint
  // cai na correria final (~8 min antes do fim). O teto de 30% garante
  // que ninguém fique parado tempo demais: todo mundo aproveita a
  // sessão e cumpre o programa. Em sessão curta, a janela encolhe
  // junto com a duração.
  const exits: number[] = [];
  const firstWindow = Math.max(60, dur * 0.3 - 20);
  exits.push(
    20 +
      Math.pow(Math.random(), 1.3) *
        firstWindow *
        (1 - eagerness * 0.45),
  );
  for (let i = 1; i < stints.length - 1; i++) {
    exits.push(dur * (i / (stints.length - 1)) * 0.85 + rand(-120, 120));
  }
  if (stints.length > 1)
    exits.push(dur - 480 + rand(-60, 120));
  return {
    pit: "in",
    kind: "practice",
    stints,
    exits,
    stint: 0,
    lapsLeft: 0,
    nextExitAt: exits[0],
    eagerness,
    lapBudget,
    flyingLaps: 0,
  };
}

/** Planeja o programa de uma sessão de classificação (Q1–Q3 e SQ1–SQ3).
 *  A mecânica é a mesma do treino livre — saída dos boxes, volta rápida,
 *  entrada e nova tentativa —, mas o programa é só de voltas rápidas:
 *  stints curtos, saídas escalonadas e correria na parte final, quando a
 *  pista está mais rápida. Assim os carros vão saindo e a intensidade
 *  cresce ao longo do tempo, em vez de todos estarem na pista desde o 0. */
export function planQualy(c: Car, dur: number): PracticeState {
  const eagerness = clamp(
    0.45 +
      (c.perf - 82) * 0.015 +
      (Math.random() + Math.random() + Math.random() - 1.5) * 0.22,
    0.15,
    0.95,
  );
  // Sessão curta (Q3/SQ3) comporta duas tentativas; etapas mais longas
  // podem ter uma saída intermediária. Cada stint é curto: 1–2 voltas
  // rápidas, suficiente para uma volta lançada limpa.
  const n = dur < 900 ? 2 : Math.random() < 0.55 ? 2 : 3;
  const stints: PracticeStint[] = [];
  for (let i = 0; i < n; i++)
    // O composto NÃO é fixado aqui: cada tentativa escolhe o pneu
    // pelo clima da hora, na saída dos boxes (chooseTyre, em exitPits).
    stints.push({
      laps: 1 + Math.floor(Math.random() * 2),
      goal: "qualisim",
    });
  // Saídas escalonadas: a primeira cedo e espalhada (ninguém sai todo de
  // uma vez), a(s) seguinte(s) deslocada(s) para o fim, criando a
  // correria final típica da classificação. A janela da primeira saída
  // é curta o bastante para sobrar tempo para a última tentativa.
  const exits: number[] = [];
  const firstWindow = Math.min(dur < 900 ? 120 : 260, dur * 0.22);
  exits.push(
    10 + Math.random() * firstWindow * (1.25 - eagerness * 0.5),
  );
  if (n === 2) exits.push(dur * 0.62 + rand(-30, 40));
  else {
    exits.push(dur * 0.34 + rand(-30, 50));
    exits.push(dur * 0.72 + rand(-30, 40));
  }
  return {
    pit: "in",
    kind: "qualy",
    stints,
    exits,
    stint: 0,
    lapsLeft: 0,
    nextExitAt: exits[0],
    eagerness,
    flyingLaps: 0,
  };
}

/** Decisão de saída dos boxes (chamada todo tick, só para carros nos boxes).
 * Sem alocação: recebe só números (relógio, duração, carros na pista e
 * aderência da pista). */
export function practiceTick(
  c: Car,
  clock: number,
  dur: number,
  onTrack: number,
  grip = 0,
): void {
  const pr = c.pr;
  if (!pr || pr.pit !== "in") return;
  const isQualy = pr.kind === "qualy";
  const remaining = dur - clock;
  // Não há tempo para um stint útil (a classificação aceita uma janela
  // final mais curta que o treino: saída + ao menos uma volta lançada).
  if (remaining < (isQualy ? 200 : 240)) return;
  if (clock < pr.nextExitAt) return;
  const stint = pr.stints[pr.stint];
  if (!stint) return;

  const fc = weatherForecast();
  const { track } = weatherTemps();
  const raining = weather.cond === "chuva";
  const rainComing = !raining && fc.cond === "chuva" && fc.inSeconds < 240;
  // Correria final: priorizar concluir — ignora as esperas por clima seco,
  // tráfego e temperatura. Na classificação ela é mais curta.
  const finalRush = remaining < (isQualy ? 240 : 600);

  // Chuva agora: esperar a janela seca, se ela vem logo; se a chuva vai
  // durar, só os mais ansiosos saem para testar no molhado. Na correria
  // final, sai mesmo na chuva: é a última chance do programa.
  if (raining) {
    if (fc.cond !== "chuva" && fc.inSeconds < 300 && !finalRush) {
      pr.nextExitAt = clock + fc.inSeconds + 30;
      return;
    }
    if (pr.eagerness < 0.65 && !finalRush) {
      pr.nextExitAt = clock + rand(90, 180);
      return;
    }
  } else if (rainComing) {
    // Chuva chegando: sair AGORA para aproveitar a pista seca.
    exitPits(c, pr);
    return;
  }

  // Tráfego: pista lotada, esperar uma volta limpa (salvo na correria
  // final). Na classificação o limite é menor: todos querem pista livre.
  const trafficLimit = isQualy ? 9 : 14;
  if (onTrack >= trafficLimit && remaining > (isQualy ? 300 : 600)) {
    pr.nextExitAt = clock + rand(20, 60);
    return;
  }

  // Pista ainda sem borracha: os mais calmos esperam a aderência
  // evoluir antes de gastar uma saída (só no treino — na classificação
  // cada tentativa conta e a espera não vale o tempo perdido).
  if (
    !isQualy &&
    grip < 0.25 &&
    pr.eagerness < 0.4 &&
    remaining > 1200 &&
    !finalRush
  ) {
    pr.nextExitAt = clock + rand(60, 120);
    return;
  }

  // Pista muito quente: esperar um pouco (o stint já sai mais curto).
  if (track > 50 && remaining > 600) {
    pr.nextExitAt = clock + rand(45, 90);
    return;
  }
  // Pista fria no começo: esperar aderência.
  if (track < 24 && remaining > 900) {
    pr.nextExitAt = clock + rand(60, 120);
    return;
  }

  exitPits(c, pr);
}

function exitPits(c: Car, pr: PracticeState): void {
  const stint = pr.stints[pr.stint];
  pr.pit = "outlap";
  // O composto é escolhido AGORA, pelo clima da hora (chooseTyre):
  // se chover no meio do stint, a próxima saída já troca de pneu.
  c.tyre = chooseTyre(stint.goal);
  c.wear = 0; // pneu novo
  // Pista quente: stint mais curto para preservar o pneu.
  const { track } = weatherTemps();
  pr.lapsLeft = track > 48 ? Math.max(1, stint.laps - 1) : stint.laps;
}

/** Transição de estado ao completar uma volta no treino (chamada no onLap). */
export function practiceLapDone(c: Car, clock: number, dur: number): void {
  const pr = c.pr;
  if (!pr) return;
  if (pr.pit === "outlap") {
    pr.pit = "track";
    return;
  }
  if (pr.pit === "track") {
    pr.lapsLeft -= 1;
    pr.flyingLaps += 1;
    if (pr.lapsLeft <= 0) pr.pit = "inlap";
    return;
  }
  if (pr.pit === "inlap") {
    pr.pit = "in";
    scheduleNextStint(pr, clock, dur, Math.max(60, c.lt));
  }
}

/** Agenda a próxima saída ao voltar aos boxes (parada para ajustes). */
function scheduleNextStint(
  pr: PracticeState,
  clock: number,
  dur: number,
  lapTime: number,
): void {
  pr.stint += 1;
  if (pr.stint >= pr.stints.length) {
    pr.nextExitAt = Infinity; // programa cumprido: fica nos boxes
    return;
  }
  // Orçamento de voltas cumprido: fica nos boxes.
  if (pr.lapBudget != null && pr.flyingLaps >= pr.lapBudget) {
    pr.nextExitAt = Infinity;
    return;
  }
  // Parada mínima nos boxes: no treino são 3–7 min de ajustes; na
  // classificação o piloto volta rápido para a próxima tentativa.
  const isQualy = pr.kind === "qualy";
  const minBox = isQualy ? 30 + Math.random() * 75 : 180 + Math.random() * 240;
  // Enxuga o próximo stint ao que falta do orçamento.
  if (pr.lapBudget != null) {
    const remaining = pr.lapBudget - pr.flyingLaps;
    pr.stints[pr.stint].laps = Math.max(
      1,
      Math.min(pr.stints[pr.stint].laps, remaining),
    );
  }
  // Tempo suficiente? O stint precisa caber (box + saída + rápidas +
  // entrada) antes do fim; se não couber, tenta só o stint final enxugado.
  const stintTime = (pr.stints[pr.stint].laps + 2) * lapTime + minBox;
  if (clock + stintTime > dur - 30) {
    const lastIdx = pr.stints.length - 1;
    if (pr.stint < lastIdx) {
      const fitLaps =
        Math.floor((dur - 30 - clock - minBox) / lapTime) - 2;
      if (fitLaps >= 1) {
        pr.stint = lastIdx;
        const remBudget =
          pr.lapBudget != null ? pr.lapBudget - pr.flyingLaps : fitLaps;
        pr.stints[lastIdx].laps = Math.min(
          pr.stints[lastIdx].laps,
          fitLaps,
          Math.max(1, remBudget),
        );
        pr.nextExitAt = clock + minBox;
        return;
      }
    }
    pr.nextExitAt = Infinity;
    return;
  }
  const planned = pr.exits[pr.stint] ?? clock + minBox;
  pr.nextExitAt = Math.max(planned, clock + minBox);
  // Último stint precisa de tempo para a simulação de classificação.
  const lastLimit = isQualy ? dur - 200 : dur - 240;
  const limit =
    pr.stint === pr.stints.length - 1
      ? lastLimit
      : isQualy
        ? dur - 180
        : dur - 300;
  if (pr.nextExitAt > limit) pr.nextExitAt = Infinity;
}
