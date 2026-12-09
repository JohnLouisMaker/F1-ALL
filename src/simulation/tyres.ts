// Compostos de pneu: ritmo e desgaste por volta.
// I (intermediário) e W (chuva pesada) só entram por escolha manual do
// usuário; os valores são estimativas de simulação — mais lentos que o
// seco em pista seca, com desgaste intermediário. Não há física de
// chuva por pneu além disso: o ritmo de chuva já existe via weatherPace.
import type { Car, Tyre } from "../types";

/** Desgaste máximo editável (100% = pneu no fim da vida). O agente de
 *  pit já para com wear >= 1, então 100% força a parada na próxima
 *  volta; a IA de estratégia já lê os limiares 0,45/0,75. */
export const MAX_WEAR_PCT = 100;

/** Edição manual do desgaste do pneu em uso (0–100%). O valor é
 *  guardado na mesma escala do motor (fração 0–1) e passa a valer no
 *  cálculo de ritmo das próximas voltas via paceForLap; os tempos já
 *  registrados não são tocados (lt só é recalculado no próximo onLap). */
export function setTyreWear(car: Car, pct: number): void {
  const v = Number(pct);
  car.wear = Math.max(0, Math.min(MAX_WEAR_PCT, Number.isNaN(v) ? 0 : v)) / 100;
}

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
