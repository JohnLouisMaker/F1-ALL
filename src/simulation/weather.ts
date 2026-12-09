// Clima da sessão: seco, nublado ou chuva. Muda durante a sessão e afeta o
// ritmo (segundos por volta) e o desgaste dos pneus.
import type {
  ManualWeatherStep,
  PracticeConfig,
  PracticeWeatherPreset,
  SessionWeather,
  WeatherCond,
} from "../types";

const randRange = (a: number, b: number): number => a + Math.random() * (b - a);

/** Corrige uma etapa climática manual (valores nas faixas do sistema). */
export function sanitizeManualStep(s: unknown): ManualWeatherStep {
  const o = (s ?? {}) as Partial<ManualWeatherStep>;
  const clampNum = (v: unknown, min: number, max: number, dflt: number) => {
    const n = typeof v === "number" && Number.isFinite(v) ? v : dflt;
    return Math.max(min, Math.min(max, n));
  };
  return {
    atMin: Math.max(0, Math.floor(clampNum(o.atMin, 0, 10000, 0))),
    cond:
      o.cond === "nublado" || o.cond === "chuva" ? o.cond : "seco",
    rain: clampNum(o.rain, 0, 100, 50),
    airTemp: clampNum(o.airTemp, 10, 40, 26),
    trackTemp: clampNum(o.trackTemp, 15, 60, 38),
  };
}

/** Corrige uma sequência de etapas manuais (ordena por minuto). */
export function sanitizeManualSteps(s: unknown): ManualWeatherStep[] {
  if (!Array.isArray(s)) return [];
  return (s as unknown[])
    .slice(0, 12)
    .map(sanitizeManualStep)
    .sort((a, b) => a.atMin - b.atMin);
}

/** Erros de validação da sequência manual (pt-BR). `durationMin` é a
 *  duração da sessão em minutos. */
export function validateManualSteps(
  steps: ManualWeatherStep[] | undefined,
  durationMin: number,
): string[] {
  const errs: string[] = [];
  if (steps == null || steps.length === 0) {
    errs.push("O clima manual precisa de ao menos uma etapa.");
    return errs;
  }
  if (steps.length > 12)
    errs.push("O clima manual aceita no máximo 12 etapas.");
  if (steps[0].atMin !== 0)
    errs.push("A primeira etapa do clima manual deve começar no minuto 0.");
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    if (!Number.isFinite(st.atMin) || st.atMin < 0 || st.atMin > durationMin)
      errs.push(
        `A etapa ${i + 1} deve começar dentro da sessão (0 a ${durationMin} min).`,
      );
    if (i > 0 && st.atMin <= steps[i - 1].atMin)
      errs.push(
        "As etapas do clima manual devem ter minutos crescentes (sem repetir).",
      );
    if (!Number.isFinite(st.rain) || st.rain < 0 || st.rain > 100)
      errs.push("A intensidade da chuva de cada etapa deve estar entre 0 e 100%.");
    if (!Number.isFinite(st.airTemp) || st.airTemp < 10 || st.airTemp > 40)
      errs.push("A temperatura do ar de cada etapa deve estar entre 10 e 40 °C.");
    if (
      !Number.isFinite(st.trackTemp) ||
      st.trackTemp < 15 ||
      st.trackTemp > 60
    )
      errs.push(
        "A temperatura da pista de cada etapa deve estar entre 15 e 60 °C.",
      );
  }
  return errs;
}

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
  /** Modo manual: o clima segue a sequência de etapas configurada. */
  manual: boolean;
  /** Etapas climáticas manuais (só quando manual). */
  steps: ManualWeatherStep[];
  /** Índice da próxima etapa manual a aplicar. */
  stepIndex: number;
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
  weather.manual = false;
  weather.steps = [];
  weather.stepIndex = 0;
}

/** Clima de uma sessão a partir da configuração de clima: no modo
 *  automático vale o preset (como no treino); no modo manual vale a
 *  sequência de etapas. */
export function initWeatherFrom(w: SessionWeather): void {
  if (w.mode === "manual" && w.steps && w.steps.length > 0) {
    initManualWeather(w.steps);
    return;
  }
  const p = presetToCond(w.preset);
  weather.cond = p.cond;
  weather.paceBonus = p.paceBonus;
  weather.timeInCond = 0;
  weather.elapsed = 0;
  weather.rainForced = false;
  weather.manual = false;
  weather.steps = [];
  weather.stepIndex = 0;
  weather.airTemp = w.airTemp;
  weather.trackTemp = w.trackTemp;
  weather.airBase = w.airTemp;
  weather.trackBase = w.trackTemp;
  weather.fixedTemps = p.fixed;
  weather.rainIntensity = w.rainIntensity / 100;
  weather.rainProb = w.rainProbability / 100;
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
      w.rainStartMin != null ? w.rainStartMin * 60 : null;
    weather.rainEndSec = w.rainEndMin != null ? w.rainEndMin * 60 : null;
  }
}

/** Clima manual: a sessão começa com a primeira etapa (minuto 0) e
 *  aplica cada etapa seguinte quando o tempo decorrido a alcança.
 *  As temperaturas derivam suavemente para o alvo de cada etapa
 *  (a deriva existente), sem salto brusco. */
export function initManualWeather(steps: ManualWeatherStep[]): void {
  const list = sanitizeManualSteps(steps);
  const first = list[0] ?? {
    atMin: 0,
    cond: "seco" as WeatherCond,
    rain: 0,
    airTemp: 26,
    trackTemp: 38,
  };
  weather.cond = first.cond;
  weather.paceBonus = 0;
  weather.timeInCond = 0;
  weather.elapsed = 0;
  weather.rainForced = false;
  weather.manual = true;
  weather.steps = list;
  // A primeira etapa (minuto 0) já está aplicada; a próxima é a segunda.
  weather.stepIndex = 1;
  weather.airTemp = first.airTemp;
  weather.trackTemp = first.trackTemp;
  weather.airBase = first.airTemp;
  weather.trackBase = first.trackTemp;
  weather.fixedTemps = false;
  weather.rainIntensity = first.rain / 100;
  weather.rainProb = 0;
  weather.variable = false;
  weather.nextCond = first.cond;
  weather.nextChangeIn = Infinity;
  weather.rainStartSec = null;
  weather.rainEndSec = null;
}

/** Clima de treino a partir da configuração da sessão: condição inicial,
 * temperaturas configuradas, intensidade/probabilidade de chuva e, no modo
 * variável, a janela agendada de chuva. */
export function initPracticeWeather(cfg: PracticeConfig): void {
  initWeatherFrom({
    mode: cfg.weatherMode ?? "auto",
    preset: cfg.weather,
    airTemp: cfg.airTemp,
    trackTemp: cfg.trackTemp,
    rainIntensity: cfg.rainIntensity,
    rainProbability: cfg.rainProbability,
    rainStartMin: cfg.rainStartMin,
    rainEndMin: cfg.rainEndMin,
    steps: cfg.manualSteps,
  });
}

// Avança o clima com o tempo de corrida (dt em segundos). Devolve true quando muda.
export function updateWeather(dt: number): boolean {
  // Temperaturas derivam devagar para o alvo: na configuração fixa e no
  // modo manual, para os valores configurados (da etapa atual); no
  // resto, para o alvo da condição atual (sol esquenta a pista, chuva
  // esfria).
  const t =
    weather.fixedTemps || weather.manual
      ? { air: weather.airBase, trackOff: weather.trackBase - weather.airBase }
      : tempTargets(weather.cond);
  weather.airTemp += (t.air - weather.airTemp) * Math.min(1, dt / 900);
  weather.trackTemp +=
    (weather.airTemp + t.trackOff - weather.trackTemp) * Math.min(1, dt / 420);
  weather.elapsed += dt;
  weather.timeInCond += dt;
  // Modo manual: aplica a próxima etapa quando o tempo decorrido a
  // alcança. A condição muda no minuto configurado (como no modo
  // variável) e as temperaturas derivam suavemente para o alvo da
  // etapa, sem salto brusco.
  if (weather.manual) {
    let changed = false;
    while (
      weather.stepIndex < weather.steps.length &&
      weather.elapsed >= weather.steps[weather.stepIndex].atMin * 60
    ) {
      const st = weather.steps[weather.stepIndex];
      weather.cond = st.cond;
      weather.rainIntensity = st.rain / 100;
      weather.airBase = st.airTemp;
      weather.trackBase = st.trackTemp;
      weather.timeInCond = 0;
      weather.stepIndex += 1;
      changed = true;
    }
    if (changed) {
      weather.nextCond = weather.cond;
      weather.nextChangeIn = Infinity;
      return true;
    }
    return false;
  }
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
 * No modo variável, a janela de chuva agendada conta como previsão.
 * No modo manual, a próxima etapa da sequência. */
export function weatherForecast(): { cond: WeatherCond; inSeconds: number } {
  if (weather.manual && weather.stepIndex < weather.steps.length) {
    const st = weather.steps[weather.stepIndex];
    return {
      cond: st.cond,
      inSeconds: Math.max(0, st.atMin * 60 - weather.elapsed),
    };
  }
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
