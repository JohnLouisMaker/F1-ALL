// Eventos de corrida: abandonos, safety car e VSC. O estado vive aqui;
// quem decide quando neutralizar é o diretor de prova (ai/race-director).
import { TEAMS } from "../data/teams";
import type { Car } from "../types";

export const events: { sc: boolean; vsc: boolean; lapsLeft: number; reason: string } = {
  sc: false,
  vsc: false,
  lapsLeft: 0,
  reason: "",
};

export function resetEvents(): void {
  events.sc = false;
  events.vsc = false;
  events.lapsLeft = 0;
  events.reason = "";
}

export function startSafetyCar(reason: string, laps = 3): void {
  events.sc = true;
  events.vsc = false;
  events.lapsLeft = laps;
  events.reason = reason;
}

export function startVSC(reason: string, laps = 2): void {
  events.sc = false;
  events.vsc = true;
  events.lapsLeft = laps;
  events.reason = reason;
}

export function endNeutralisation(): void {
  events.sc = false;
  events.vsc = false;
  events.lapsLeft = 0;
  events.reason = "";
}

// Chamado a cada volta do líder enquanto houver neutralização ativa.
export function tickNeutralisation(): void {
  if (!events.sc && !events.vsc) return;
  events.lapsLeft -= 1;
  if (events.lapsLeft <= 0) endNeutralisation();
}

const DNF_REASONS = ["Falha mecânica", "Problema hidráulico", "Falha no motor", "Problema elétrico"];

// Sorteia um abandono por volta (mesma fórmula do original: carros mais fracos
// quebram mais). Devolve { reason } ou null.
export function maybeRetire(car: Car, lap: number): { reason: string } | null {
  const base = 0.00008 + Math.pow(Math.max(0, 92 - TEAMS[car.ti].car), 2) * 1.5e-7;
  const skillFactor = car.skill === "PUSHING" ? 1.2 : car.skill === "GERENCIANDO_PNEU" ? 0.78 : 1;
  const paceFactor = car.pace === "EXCELENTE" ? 1.16 : car.pace === "PESSIMO" ? 0.9 : 1;
  // Abaixo de 50% o desgaste não adiciona risco relevante. A partir daí,
  // o risco cresce gradualmente, sem transformar o erro em evento garantido.
  const wearFactor = car.wear < 0.5 ? 1 : 1 + (car.wear - 0.5) * 2.4;
  const lapFactor = lap >= 22 && lap <= 25 ? 1.35 : 1;
  const rel = base * skillFactor * paceFactor * wearFactor * lapFactor;
  if (Math.random() < rel) {
    return { reason: DNF_REASONS[Math.floor(Math.random() * DNF_REASONS.length)] };
  }
  return null;
}
