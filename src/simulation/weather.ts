// Clima da sessão: seco, nublado ou chuva. Muda durante a sessão e afeta o
// ritmo (segundos por volta) e o desgaste dos pneus.
import type { WeatherCond } from "../types";

const randRange = (a: number, b: number): number => a + Math.random() * (b - a);

export const WEATHER: Record<WeatherCond, { label: string; icon: string; pace: number; wear: number }> = {
  seco: { label: "Seco", icon: "☀️", pace: 0.0, wear: 1.0 },
  nublado: { label: "Nublado", icon: "☁️", pace: 0.35, wear: 1.05 },
  chuva: { label: "Chuva", icon: "🌧️", pace: 2.4, wear: 0.8 },
};

export const weather: {
  cond: WeatherCond;
  timeInCond: number;
  nextChangeIn: number;
  /** Próxima condição (previsão, sorteada com antecedência para a IA antecipar). */
  nextCond: WeatherCond;
  /** Temperatura do ar (°C). */
  airTemp: number;
  /** Temperatura da pista (°C). */
  trackTemp: number;
} = {
  cond: "seco",
  timeInCond: 0,
  nextChangeIn: 300,
  nextCond: "seco",
  airTemp: 26,
  trackTemp: 38,
};

/** Sorteia a condição seguinte com as mesmas probabilidades da mudança. */
function drawNext(from: WeatherCond): WeatherCond {
  const r = Math.random();
  if (from === "seco") return r < 0.7 ? "nublado" : "seco";
  if (from === "nublado")
    return r < 0.45 ? "chuva" : r < 0.8 ? "seco" : "nublado";
  return r < 0.6 ? "nublado" : "chuva";
}

/** Alvos de temperatura por condição: ar e quanto a pista fica acima do ar. */
function tempTargets(cond: WeatherCond): { air: number; trackOff: number } {
  if (cond === "seco") return { air: 29, trackOff: 14 };
  if (cond === "nublado") return { air: 23, trackOff: 6 };
  return { air: 20, trackOff: 2 };
}

export function initWeather(): void {
  const r = Math.random();
  weather.cond = r < 0.72 ? "seco" : r < 0.9 ? "nublado" : "chuva";
  weather.timeInCond = 0;
  weather.nextChangeIn = randRange(240, 540);
  weather.nextCond = drawNext(weather.cond);
  const t = tempTargets(weather.cond);
  weather.airTemp = t.air + randRange(-3, 3);
  weather.trackTemp = weather.airTemp + t.trackOff + randRange(-2, 2);
}

// Avança o clima com o tempo de corrida (dt em segundos). Devolve true quando muda.
export function updateWeather(dt: number): boolean {
  // Temperaturas derivam devagar para o alvo da condição atual
  // (sol esquenta a pista, chuva esfria).
  const t = tempTargets(weather.cond);
  weather.airTemp += (t.air - weather.airTemp) * Math.min(1, dt / 900);
  weather.trackTemp +=
    (weather.airTemp + t.trackOff - weather.trackTemp) * Math.min(1, dt / 420);
  weather.timeInCond += dt;
  if (weather.timeInCond < weather.nextChangeIn) return false;
  weather.cond = weather.nextCond;
  weather.nextCond = drawNext(weather.cond);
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

/** Temperaturas atuais (°C): ar e pista. */
export function weatherTemps(): { air: number; track: number } {
  return { air: weather.airTemp, track: weather.trackTemp };
}

/** Previsão: condição seguinte e em quantos segundos ela chega. */
export function weatherForecast(): { cond: WeatherCond; inSeconds: number } {
  return {
    cond: weather.nextCond,
    inSeconds: Math.max(0, weather.nextChangeIn - weather.timeInCond),
  };
}

/** Segundos somados à volta pela temperatura da pista (frio = menos aderência, calor = pneu sofre). */
export function tempPace(): number {
  const t = weather.trackTemp;
  if (t < 30) return Math.min(0.6, (30 - t) * 0.02);
  if (t > 45) return Math.min(0.6, (t - 45) * 0.03);
  return 0;
}

/** Multiplicador do desgaste pelo calor da pista. */
export function tempWearFactor(): number {
  const t = weather.trackTemp;
  if (t > 45) return Math.min(1.5, 1 + (t - 45) * 0.04);
  if (t < 25) return 0.9;
  return 1;
}
