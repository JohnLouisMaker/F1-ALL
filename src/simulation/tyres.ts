// Compostos de pneu: ritmo e desgaste por volta.
// I (intermediário) e W (chuva pesada) só entram por escolha manual do
// usuário; os valores são estimativas de simulação — mais lentos que o
// seco em pista seca, com desgaste intermediário. Não há física de
// chuva por pneu além disso: o ritmo de chuva já existe via weatherPace.
import type { Tyre } from "../types";

export function tyreOffset(t: Tyre): number {
  if (t === "S") return -0.55;
  if (t === "M") return -0.18;
  if (t === "I") return 0.4;
  if (t === "W") return 0.85;
  return 0.05;
}

export function tyreWear(t: Tyre): number {
  if (t === "S") return 1 / 26;
  if (t === "M") return 1 / 34;
  if (t === "I") return 1 / 30;
  if (t === "W") return 1 / 40;
  return 1 / 45;
}
