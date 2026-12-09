// Agente de estratégia: escolhe os stints e os compostos de cada carro.
import type { Car, Tyre } from "../types";

// Plano de paradas a partir do composto de largada e do total de voltas.
export function planStrategy(startTyre: Tyre, totalLaps: number): Tyre[] {
  if (totalLaps <= 20) return startTyre === "S" ? ["M"] : ["S"];
  if (startTyre === "S") return ["M", "H"];
  if (startTyre === "M") return ["H", "S"];
  // H, I ou W: o plano segue para compostos de seco (o pneu de chuva
  // só entra por escolha manual, não pelo plano de paradas).
  return ["S", "M"];
}

// Próximo composto do plano, conforme as paradas já feitas.
export function nextCompound(car: Car): Tyre {
  const plan = car.strategy ?? ["M"];
  return plan[Math.min(car.stops, plan.length - 1)];
}
