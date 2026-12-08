// Compostos de pneu: ritmo e desgaste por volta.
import type { Tyre } from "../types";

export function tyreOffset(t: Tyre): number {
  return t === "S" ? -0.55 : t === "M" ? -0.18 : 0.05;
}

export function tyreWear(t: Tyre): number {
  return t === "S" ? 1 / 26 : t === "M" ? 1 / 34 : 1 / 45;
}
