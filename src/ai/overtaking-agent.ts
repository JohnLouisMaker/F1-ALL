// Agente de ultrapassagem: DRS e "mergulhos" que influenciam os gaps.
import type { Car } from "../types";

// DRS: a menos de 1s do carro da frente, o perseguidor ganha ritmo.
// Devolve 0..1 (1 = colado no carro da frente).
export function drsFactor(gapSeconds: number | null | undefined): number {
  if (gapSeconds == null || gapSeconds <= 0 || gapSeconds >= 1) return 0;
  return Math.max(0, Math.min(1, 1 - gapSeconds));
}

// Chance de uma ultrapassagem de fato por sub-passo da simulação.
// Só acontece a menos de 0,35s do carro da frente e com ritmo mais rápido.
// dt é o passo de simulação em segundos de corrida.
export function overtakeLunge(
  car: Car,
  ahead: Car | undefined,
  gapSeconds: number | null | undefined,
  dt: number,
): boolean {
  if (!ahead || gapSeconds == null || gapSeconds > 0.35) return false;
  const speedEdge = Math.max(0, ahead.lt - car.lt);
  // Ultrapassagens espontâneas são raras; a posição ainda pode mudar por
  // ritmo, DRS e ações manuais sem transformar cada volta em uma disputa.
  const rate = 0.0008 + Math.min(0.003, speedEdge * 0.006);
  return Math.random() < rate * dt * 4;
}
