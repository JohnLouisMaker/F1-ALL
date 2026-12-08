// Clima da sessão: seco, nublado ou chuva. Muda durante a sessão e afeta o
// ritmo (segundos por volta) e o desgaste dos pneus.
import type { PracticeConfig, PracticeWeatherPreset, WeatherCond } from "../types";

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
  /** Intensidade da chuva 0–1 (só quando cond === "chuva"). */
  rainIntensity: number;
  /** Penalidade extra de ritmo em segundos/volta (parcialmente nublado). */
  paceBonus: number;
  /** Probabilidade de chuva 0–1 (só no modo variável). */
  rainProb: number;
  /** Janela de chuva agendada em segundos de sessão (só variável). */
  rainStartSec: number | null;
  rainEndSec: number | null;
  /** A chuva atual foi forçada pela janela agendada. */
  rainForced: boolean;
  /** Modo variável (evolui com probabilidade de chuva) ou fixo. */
  variable: boolean;
  /** Tempo de sessão decorrido (s), para a janela agendada. */
  elapsed: number;
  /** Temperaturas configuradas ficam fixas (presets fixos de treino). */
  fixedTemps: boolean;
  /** Temperatura do ar configurada (°C). */
  airBase: number;
  /** Temperatura da pista configurada (°C). */
  trackBase: number;
} = {
  cond: "seco",
  timeInCond: 0,
  nextChangeIn: 300,
  nextCond: "seco",
  airTemp: 26,
  trackTemp: 38,
  rainIntensity: 0.5,
  paceBonus: 0,
  rainProb: 0.3,
  rainStartSec: null,
  rainEndSec: null,
  rainForced: false,
  variable: false,
  elapsed: 0,
  fixedTemps: false,
  airBase: 26,
  trackBase: 38,
};

/** Sorteia a condição seguinte com as mesmas probabilidades da mudança. */
function drawNext(from: WeatherCond): WeatherCond {
  const r = Math.random();
  if (from === "seco") return r < 0.7 ? "nublado" : "seco";
  if (from === "nublado")
    return r < 0.45 ? "chuva" : r < 0.8 ? "seco" : "nublado";
  return r < 0.6 ? "nublado" : "chuva";
}

/** Como drawNext, mas a probabilidade de chuva configurada empurra a
 * evolução na direção da chuva (só no modo variável de treino). */
function drawNextBiased(from: WeatherCond, rainProb: number): WeatherCond {
  const r = Math.random();
  if (from === "seco") {
    if (r < 0.55) return "nublado";
    if (r < 0.55 + rainProb * 0.3) return "chuva";
    return "seco";
  }
  if (from === "nublado") {
    if (r < 0.35 + rainProb * 0.3) return "chuva";
    if (r < 0.8) return "seco";
    return "nublado";
  }
  return r < 0.6 ? "nublado" : "chuva";
}

/** Alvos de temperatura por condição: ar e quanto a pista fica acima do ar. */
function tempTargets(cond: WeatherCond): { air: number; trackOff: number } {
  if (cond === "seco") return { air: 29, trackOff: 14 };
  if (cond === "nublado") return { air: 23, trackOff: 6 };
  return { air: 20, trackOff: 2 };
}

/** Mapeia um preset de treino para a condição do motor (3 condições). */
function presetToCond(
  preset: PracticeWeatherPreset,
): { cond: WeatherCond; paceBonus: number; fixed: boolean } {
  switch (preset) {
    case "ceuLimpo":
      return { cond: "seco", paceBonus: 0, fixed: true };
    case "parcialNublado":
      return { cond: "seco", paceBonus: 0.15, fixed: true };
    case "nublado":
      return { cond: "nublado", paceBonus: 0, fixed: true };
    case "chuvaLeve":
    case "chuvaModerada":
    case "chuvaIntensa":
      return { cond: "chuva", paceBonus: 0, fixed: true };
    default: // variavel
      return { cond: "seco", paceBonus: 0, fixed: false };
  }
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
  weather.rainIntensity = 0.5;
  weather.paceBonus = 0;
  weather.rainProb = 0.3;
  weather.rainStartSec = null;
  weather.rainEndSec = null;
  weather.rainForced = false;
  weather.variable = false;
  weather.elapsed = 0;
  weather.fixedTemps = false;
  weather.airBase = weather.airTemp;
  weather.trackBase = weather.trackTemp;
}

/** Clima de treino a partir da configuração da sessão: condição inicial,
 * temperaturas configuradas, intensidade/probabilidade de chuva e, no modo
 * variável, a janela agendada de chuva. */
export function initPracticeWeather(cfg: PracticeConfig): void {
  const p = presetToCond(cfg.weather);
  weather.cond = p.cond;
  weather.paceBonus = p.paceBonus;
  weather.timeInCond = 0;
  weather.elapsed = 0;
  weather.rainForced = false;
  weather.airTemp = cfg.airTemp;
  weather.trackTemp = cfg.trackTemp;
  weather.airBase = cfg.airTemp;
  weather.trackBase = cfg.trackTemp;
  weather.fixedTemps = p.fixed;
  weather.rainIntensity = cfg.rainIntensity / 100;
  weather.rainProb = cfg.rainProbability / 100;
  if (p.fixed) {
    // Preset fixo: a condição não muda durante a sessão.
    weather.variable = false;
    weather.nextCond = p.cond;
    weather.nextChangeIn = Infinity;
    weather.rainStartSec = null;
    weather.rainEndSec = null;
  } else {
    weather.variable = true;
    weather.nextChangeIn = randRange(240, 540);
    weather.nextCond = drawNextBiased(weather.cond, weather.rainProb);
    weather.rainStartSec =
      cfg.rainStartMin != null ? cfg.rainStartMin * 60 : null;
    weather.rainEndSec = cfg.rainEndMin != null ? cfg.rainEndMin * 60 : null;
  }
}

// Avança o clima com o tempo de corrida (dt em segundos). Devolve true quando muda.
export function updateWeather(dt: number): boolean {
  // Temperaturas derivam devagar para o alvo: na configuração fixa, para
  // os valores configurados; no resto, para o alvo da condição atual
  // (sol esquenta a pista, chuva esfria).
  const t = weather.fixedTemps
    ? { air: weather.airBase, trackOff: weather.trackBase - weather.airBase }
    : tempTargets(weather.cond);
  weather.airTemp += (t.air - weather.airTemp) * Math.min(1, dt / 900);
  weather.trackTemp +=
    (weather.airTemp + t.trackOff - weather.trackTemp) * Math.min(1, dt / 420);
  weather.elapsed += dt;
  weather.timeInCond += dt;
  // Janela de chuva agendada (modo variável): força chuva dentro da janela
  // e volta para nublado quando ela termina, sem mudança brusca.
  if (
    weather.variable &&
    weather.rainStartSec != null &&
    weather.rainEndSec != null
  ) {
    const inWindow =
      weather.elapsed >= weather.rainStartSec &&
      weather.elapsed < weather.rainEndSec;
    if (inWindow && weather.cond !== "chuva") {
      weather.cond = "chuva";
      weather.nextCond = "chuva";
      weather.rainForced = true;
      weather.timeInCond = 0;
      weather.nextChangeIn = weather.rainEndSec - weather.elapsed;
      return true;
    }
    if (!inWindow && weather.rainForced) {
      weather.cond = "nublado";
      weather.nextCond = drawNextBiased("nublado", weather.rainProb);
      weather.rainForced = false;
      weather.timeInCond = 0;
      weather.nextChangeIn = randRange(240, 600);
      return true;
    }
  }
  if (weather.timeInCond < weather.nextChangeIn) return false;
  weather.cond = weather.nextCond;
  weather.nextCond = weather.variable
    ? drawNextBiased(weather.cond, weather.rainProb)
    : drawNext(weather.cond);
  weather.timeInCond = 0;
  weather.nextChangeIn = randRange(240, 600);
  return true;
}

// Segundos somados ao tempo de volta por causa do clima.
// Chuva leve custa pouco; chuva intensa custa até ~4s por volta.
export function weatherPace(): number {
  if (weather.cond === "chuva")
    return 0.8 + weather.rainIntensity * 3.2;
  return WEATHER[weather.cond].pace + weather.paceBonus;
}

// Multiplicador do desgaste dos pneus (chuva desgasta menos).
export function weatherWearFactor(): number {
  if (weather.cond === "chuva") return 1 - weather.rainIntensity * 0.4;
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

/** Previsão: condição seguinte e em quantos segundos ela chega.
 * No modo variável, a janela de chuva agendada conta como previsão. */
export function weatherForecast(): { cond: WeatherCond; inSeconds: number } {
  if (
    weather.variable &&
    weather.rainStartSec != null &&
    weather.cond !== "chuva"
  ) {
    const toWindow = weather.rainStartSec - weather.elapsed;
    const toChange = weather.nextChangeIn - weather.timeInCond;
    if (toWindow >= 0 && toWindow < toChange)
      return { cond: "chuva", inSeconds: Math.max(0, toWindow) };
  }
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
