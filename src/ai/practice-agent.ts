// Agente de treino livre: decide quando cada piloto sai dos boxes, quantas
// voltas faz e quando volta para ajustes. Só vale para TL1/TL2/TL3.
// Forma da sessão (como na F1 real): movimento no início, meio mais calmo e
// correria nos últimos ~10 min. Clima, temperaturas e tráfego pesam na
// decisão; cada piloto tem um traço próprio sorteado no reset, então cada
// sessão é diferente. Aleatoriedade só no planejamento (reset) e em atrasos
// comprometidos — nunca moeda pura por tick. Barato por tick: O(1) por carro,
// sem alocação no caminho quente.
import type { Car, PracticeGoal, PracticeState, PracticeStint, Tyre } from "../types";
import { weather, weatherForecast, weatherTemps } from "../simulation/weather";

const clamp = (v: number, a: number, b: number): number =>
  Math.max(a, Math.min(b, v));
const rand = (a: number, b: number): number => a + Math.random() * (b - a);

/** Planeja o programa de treinos de um piloto (chamado no reset). */
export function planPractice(c: Car, dur: number): PracticeState {
  // Traço do piloto: desempenho + sorteio no reset. Pilotos diferentes se
  // comportam diferente e cada sessão sorteia de novo.
  const eagerness = clamp(
    0.45 +
      (c.perf - 82) * 0.015 +
      (Math.random() + Math.random() + Math.random() - 1.5) * 0.22,
    0.15,
    0.95,
  );
  const n = 3 + Math.floor(Math.random() * 3); // 3–5 stints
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
    const tyre: Tyre =
      goal === "longrun" ? (Math.random() < 0.6 ? "M" : "H") : "S";
    stints.push({ laps, tyre, goal });
  }
  // Horas planejadas de saída: início com movimento, meio espaçado e o
  // último stint na correria final (~8 min antes do fim).
  const exits: number[] = [];
  exits.push(20 + Math.pow(Math.random(), 1.5) * 420 * (1.25 - eagerness * 0.45));
  for (let i = 1; i < n - 1; i++) {
    exits.push(dur * (i / (n - 1)) * 0.85 + rand(-120, 120));
  }
  if (n > 1) exits.push(dur - 480 + rand(-60, 120));
  return {
    pit: "in",
    stints,
    exits,
    stint: 0,
    lapsLeft: 0,
    nextExitAt: exits[0],
    eagerness,
  };
}

/** Decisão de saída dos boxes (chamada todo tick, só para carros nos boxes).
 * Sem alocação: recebe só números (relógio, duração, carros na pista). */
export function practiceTick(
  c: Car,
  clock: number,
  dur: number,
  onTrack: number,
): void {
  const pr = c.pr;
  if (!pr || pr.pit !== "in") return;
  const remaining = dur - clock;
  if (remaining < 240) return; // não há tempo para um stint útil
  if (clock < pr.nextExitAt) return;
  const stint = pr.stints[pr.stint];
  if (!stint) return;

  const fc = weatherForecast();
  const { track } = weatherTemps();
  const raining = weather.cond === "chuva";
  const rainComing = !raining && fc.cond === "chuva" && fc.inSeconds < 240;

  // Chuva agora: esperar a janela seca, se ela vem logo; se a chuva vai
  // durar, só os mais ansiosos saem para testar no molhado.
  if (raining) {
    if (fc.cond !== "chuva" && fc.inSeconds < 300) {
      pr.nextExitAt = clock + fc.inSeconds + 30;
      return;
    }
    if (pr.eagerness < 0.65) {
      pr.nextExitAt = clock + rand(90, 180);
      return;
    }
  } else if (rainComing) {
    // Chuva chegando: sair AGORA para aproveitar a pista seca.
    exitPits(c, pr);
    return;
  }

  // Tráfego: pista lotada, esperar uma volta limpa (salvo na correria final).
  if (onTrack >= 14 && remaining > 600) {
    pr.nextExitAt = clock + rand(30, 90);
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
  c.tyre = stint.tyre;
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
    if (pr.lapsLeft <= 0) pr.pit = "inlap";
    return;
  }
  if (pr.pit === "inlap") {
    pr.pit = "in";
    scheduleNextStint(pr, clock, dur);
  }
}

/** Agenda a próxima saída ao voltar aos boxes (parada para ajustes). */
function scheduleNextStint(pr: PracticeState, clock: number, dur: number): void {
  pr.stint += 1;
  if (pr.stint >= pr.stints.length) {
    pr.nextExitAt = Infinity; // programa cumprido: fica nos boxes
    return;
  }
  // Parada mínima nos boxes para ajustes: 3–7 min, mesmo que a hora
  // planejada já tenha passado.
  const minBox = 180 + Math.random() * 240;
  const planned = pr.exits[pr.stint] ?? clock + minBox;
  pr.nextExitAt = Math.max(planned, clock + minBox);
  // Último stint precisa de ~4 min para a simulação de classificação.
  const limit = pr.stint === pr.stints.length - 1 ? dur - 240 : dur - 300;
  if (pr.nextExitAt > limit) pr.nextExitAt = Infinity;
}
