// Textos derivados do estado da sessão (relógio, contadores, volta rápida).
// Mesma lógica da versão anterior (renderTower/showResults).
import { S, fmtTime, mins, order } from "./engine";
import { SES_META } from "../data/teams";

export function clockText(): string {
  if (S.type === "race") {
    if (S.cars.length === 0) return `1/${S.laps}`;
    const leadLap = Math.min(
      S.laps,
      Math.max(1, Math.floor(Math.max(...S.cars.map((c) => Math.min(c.p, S.laps)))) + 1),
    );
    return S.ended ? "FIM" : `${leadLap}/${S.laps}`;
  }
  return mins(Math.max(0, S.dur - S.clock));
}

export function clockLabel(): string {
  return S.type === "race" ? "volta" : "restante";
}

export function countText(): string {
  if (S.type === "race") {
    if (S.cars.length === 0) return `0/${S.laps} voltas`;
    const leadLap = Math.min(
      S.laps,
      Math.max(1, Math.floor(Math.max(...S.cars.map((c) => Math.min(c.p, S.laps)))) + 1),
    );
    return `${S.ended ? S.laps : Math.max(0, leadLap - 1)}/${S.laps} voltas`;
  }
  return `${mins(Math.max(0, S.dur - S.clock))} restantes`;
}

export function fastestLapText(): string {
  // Igual ao original: só mostra a volta rápida no fim da sessão.
  if (!S.ended) return S.type === "race" ? "volta rápida —" : "melhor volta —";
  const bestAll = S.cars.reduce<number | null>(
    (m, c) => (c.best != null && (m == null || c.best < m) ? c.best : m),
    null,
  );
  const fl = S.cars.find((c) => c.best === bestAll);
  if (fl && bestAll != null) return `Volta rápida · ${fl.code} ${fmtTime(bestAll)}`;
  return S.type === "race" ? "volta rápida —" : "melhor volta —";
}

export function resultsTitle(): string {
  return `Classificação final · ${SES_META[S.session].label} — ${S.track.name}`;
}

export function orderedCars() {
  return order();
}
