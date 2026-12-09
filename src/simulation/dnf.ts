// DNF manual: marcar/desmarcar um piloto como abandono, reutilizando a
// flag `retired` que o motor já usa para os abandonos sorteados — nenhum
// sistema paralelo de abandono.
// - Marcar: o motor passa a pular o piloto (a lista `running` do step()
//   já filtra aposentados), então ele não avança, não registra voltas,
//   não disputa posições nem entra nas decisões de estratégia/IA; no
//   treino ele volta aos boxes e o practiceTick nunca o traz de volta
//   (só roda para carros na lista `running`). Tempos e histórico
//   registrados antes do abandono são preservados.
// - Desmarcar: reintegra o piloto à sessão. Na corrida ele retoma do
//   ponto onde parou; no treino volta aos boxes e o agente agenda uma
//   nova saída (parada mínima de 3 min), respeitando o programa.
import { S } from "./engine";
import { emitSim } from "./simBus";
import type { Car } from "../types";

export function setDnf(car: Car, on: boolean): void {
  if (on === car.retired) return;
  if (on) {
    car.retired = true;
    car.dnfLap = Math.max(0, Math.floor(car.p));
    if (S.type === "practice" && car.pr) car.pr.pit = "in";
  } else {
    car.retired = false;
    car.dnfLap = null;
    if (S.type === "practice" && car.pr) {
      car.pr.pit = "in";
      // Parada mínima nos boxes antes de uma nova saída (igual ao
      // scheduleNextStint do agente). Se o programa já acabou, o
      // practiceTick não encontra stint e ele fica nos boxes.
      car.pr.nextExitAt = S.clock + 180;
    }
  }
  emitSim();
}
