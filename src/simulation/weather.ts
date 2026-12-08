// Clima da sessão: seco, nublado ou chuva. Muda durante a sessão e afeta o
// ritmo (segundos por volta) e o desgaste dos pneus.
import type { WeatherCond } from "../types";

const randRange = (a: number, b: number): number => a + Math.random() * (b - a);

export const WEATHER: Record<WeatherCond, { label: string; icon: string; pace: number; wear: number }> = {
  seco: { label: "Seco", icon: "☀️", pace: 0.0, wear: 1.0 },
  nublado: { label: "Nublado", icon: "☁️", pace: 0.35, wear: 1.05 },
  chuva: { label: "Chuva", icon: "🌧️", pace: 2.4, wear: 0.8 },
};

export const weather: { cond: WeatherCond; timeInCond: number; nextChangeIn: number } = {
  cond: "seco",
  timeInCond: 0,
  nextChangeIn: 300,
};

export function initWeather(): void {
  const r = Math.random();
  weather.cond = r < 0.72 ? "seco" : r < 0.9 ? "nublado" : "chuva";
  weather.timeInCond = 0;
  weather.nextChangeIn = randRange(240, 540);
}

// Avança o clima com o tempo de corrida (dt em segundos). Devolve true quando muda.
export function updateWeather(dt: number): boolean {
  weather.timeInCond += dt;
  if (weather.timeInCond < weather.nextChangeIn) return false;
  const from = weather.cond;
  const r = Math.random();
  if (from === "seco") weather.cond = r < 0.7 ? "nublado" : "seco";
  else if (from === "nublado") weather.cond = r < 0.45 ? "chuva" : r < 0.8 ? "seco" : "nublado";
  else weather.cond = r < 0.6 ? "nublado" : "chuva";
  weather.timeInCond = 0;
  weather.nextChangeIn = randRange(240, 600);
  return true;
}

// Segundos somados ao tempo de volta por causa do clima.
export function weatherPace(): number {
  return WEATHER[weather.cond].pace;
}

// Multiplicador do desgaste dos pneus (chuva desgasta menos).
export function weatherWearFactor(): number {
  return WEATHER[weather.cond].wear;
}

export function weatherLabel(): string {
  const w = WEATHER[weather.cond];
  return `${w.icon} ${w.label}`;
}
