// Configuração dos treinos livres: padrões, validação e resumo.
// A configuração vive no App e é persistida no store ("f1rc:practice-config").
// Cada sessão (TL1/TL2/TL3) tem a sua, independente das outras.
import type {
  PracticeConfig,
  PracticeConfigs,
  PracticeSessionName,
  PracticeWeatherPreset,
} from "../types";
import {
  sanitizeManualSteps,
  validateManualSteps,
} from "./weather";

export const PRACTICE_CONFIG_KEY = "practice-config";

/** Durações rápidas oferecidas no painel (min). */
export const PRACTICE_DURATIONS = [30, 45, 60, 90];

/** Faixas válidas (a validação usa as mesmas). */
export const PRACTICE_LIMITS = {
  durationMin: { min: 1, max: 120 },
  lapsPerDriver: { min: 1, max: 200 },
  lapsPerTeam: { min: 2, max: 400 },
  airTemp: { min: 10, max: 40 },
  trackTemp: { min: 15, max: 60 },
  rainIntensity: { min: 0, max: 100 },
  rainProbability: { min: 0, max: 100 },
} as const;

export const PRACTICE_WEATHER_LABELS: Record<PracticeWeatherPreset, string> = {
  ceuLimpo: "Céu limpo",
  parcialNublado: "Parcialmente nublado",
  nublado: "Nublado",
  chuvaLeve: "Chuva leve",
  chuvaModerada: "Chuva moderada",
  chuvaIntensa: "Chuva intensa",
  variavel: "Variável",
};

/** Intensidade padrão de cada preset de chuva (0–100). */
export const RAIN_PRESET_INTENSITY: Record<string, number> = {
  chuvaLeve: 25,
  chuvaModerada: 50,
  chuvaIntensa: 85,
};

const clampNum = (v: unknown, min: number, max: number, dflt: number): number => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : dflt;
  return Math.max(min, Math.min(max, n));
};

export function defaultPracticeConfig(): PracticeConfig {
  return {
    durationMin: 60,
    lapMode: "unlimited",
    weather: "variavel",
    airTemp: 26,
    trackTemp: 38,
    rainIntensity: 50,
    rainProbability: 30,
  };
}

export function defaultPracticeConfigs(): PracticeConfigs {
  return {
    TL1: defaultPracticeConfig(),
    TL2: defaultPracticeConfig(),
    TL3: defaultPracticeConfig(),
  };
}

/** Corrige valores inválidos vindos do armazenamento ou da edição. */
export function sanitizePracticeConfig(c: unknown): PracticeConfig {
  const d = defaultPracticeConfig();
  const o = (c ?? {}) as Partial<PracticeConfig>;
  const out: PracticeConfig = {
    durationMin: clampNum(
      o.durationMin,
      PRACTICE_LIMITS.durationMin.min,
      PRACTICE_LIMITS.durationMin.max,
      d.durationMin,
    ),
    lapMode:
      o.lapMode === "perDriver" || o.lapMode === "perTeam"
        ? o.lapMode
        : "unlimited",
    weather:
      o.weather != null &&
      (Object.keys(PRACTICE_WEATHER_LABELS) as string[]).includes(o.weather)
        ? o.weather
        : d.weather,
    airTemp: clampNum(o.airTemp, 10, 40, d.airTemp),
    trackTemp: clampNum(o.trackTemp, 15, 60, d.trackTemp),
    rainIntensity: clampNum(o.rainIntensity, 0, 100, d.rainIntensity),
    rainProbability: clampNum(o.rainProbability, 0, 100, d.rainProbability),
  };
  if (out.lapMode === "perDriver")
    out.lapsPerDriver = clampNum(o.lapsPerDriver, 1, 200, 12);
  if (out.lapMode === "perTeam")
    out.lapsPerTeam = clampNum(o.lapsPerTeam, 2, 400, 24);
  if (out.weather === "variavel") {
    const start =
      typeof o.rainStartMin === "number" && Number.isFinite(o.rainStartMin)
        ? Math.max(0, Math.min(out.durationMin, Math.floor(o.rainStartMin)))
        : undefined;
    const end =
      typeof o.rainEndMin === "number" && Number.isFinite(o.rainEndMin)
        ? Math.max(0, Math.min(out.durationMin, Math.floor(o.rainEndMin)))
        : undefined;
    // Janela só vale se início e fim estiverem definidos e início < fim.
    if (start != null && end != null && start < end) {
      out.rainStartMin = start;
      out.rainEndMin = end;
    }
  }
  out.weatherMode = o.weatherMode === "manual" ? "manual" : "auto";
  if (out.weatherMode === "manual")
    out.manualSteps = sanitizeManualSteps(o.manualSteps);
  return out;
}

export function sanitizePracticeConfigs(c: unknown): PracticeConfigs {
  const o = (c ?? {}) as Partial<PracticeConfigs>;
  return {
    TL1: sanitizePracticeConfig(o.TL1),
    TL2: sanitizePracticeConfig(o.TL2),
    TL3: sanitizePracticeConfig(o.TL3),
  };
}

/** Erros de validação (pt-BR) — lista vazia = configuração válida. */
export function validatePracticeConfig(c: PracticeConfig): string[] {
  const errs: string[] = [];
  if (
    !Number.isFinite(c.durationMin) ||
    c.durationMin < PRACTICE_LIMITS.durationMin.min ||
    c.durationMin > PRACTICE_LIMITS.durationMin.max
  )
    errs.push("Duração deve ser entre 1 e 120 minutos.");
  if (c.lapMode === "perDriver") {
    if (
      c.lapsPerDriver == null ||
      !Number.isFinite(c.lapsPerDriver) ||
      c.lapsPerDriver < 1
    )
      errs.push("Informe o limite de voltas rápidas por piloto (mín. 1).");
  }
  if (c.lapMode === "perTeam") {
    if (
      c.lapsPerTeam == null ||
      !Number.isFinite(c.lapsPerTeam) ||
      c.lapsPerTeam < 2
    )
      errs.push("Informe as voltas rápidas planejadas por equipe (mín. 2).");
  }
  if (
    !Number.isFinite(c.airTemp) ||
    c.airTemp < PRACTICE_LIMITS.airTemp.min ||
    c.airTemp > PRACTICE_LIMITS.airTemp.max
  )
    errs.push("Temperatura do ar deve estar entre 10 e 40 °C.");
  if (
    !Number.isFinite(c.trackTemp) ||
    c.trackTemp < PRACTICE_LIMITS.trackTemp.min ||
    c.trackTemp > PRACTICE_LIMITS.trackTemp.max
  )
    errs.push("Temperatura da pista deve estar entre 15 e 60 °C.");
  if (
    !Number.isFinite(c.rainIntensity) ||
    c.rainIntensity < 0 ||
    c.rainIntensity > 100
  )
    errs.push("Intensidade da chuva deve estar entre 0 e 100%.");
  if (
    !Number.isFinite(c.rainProbability) ||
    c.rainProbability < 0 ||
    c.rainProbability > 100
  )
    errs.push("Probabilidade de chuva deve estar entre 0 e 100%.");
  if (c.weather === "variavel") {
    const hasStart = c.rainStartMin != null;
    const hasEnd = c.rainEndMin != null;
    if (hasStart !== hasEnd)
      errs.push(
        "Informe o início e o fim da janela de chuva (ou deixe os dois em branco).",
      );
    else if (hasStart && hasEnd) {
      if (c.rainStartMin! < 0 || c.rainStartMin! >= c.durationMin)
        errs.push("O início da chuva deve estar dentro da sessão.");
      if (c.rainEndMin! <= 0 || c.rainEndMin! > c.durationMin)
        errs.push("O fim da chuva deve estar dentro da sessão.");
      if (c.rainStartMin! >= c.rainEndMin!)
        errs.push("O início da chuva deve ser antes do fim.");
    }
  }
  if (c.weatherMode === "manual")
    errs.push(...validateManualSteps(c.manualSteps, c.durationMin));
  return errs;
}

/** Resumo em uma linha da configuração (usado no painel). */
export function describePracticeConfig(
  c: PracticeConfig,
  label: PracticeSessionName,
): string {
  const parts = [label, `${c.durationMin} min`];
  if (c.lapMode === "perDriver")
    parts.push(`até ${c.lapsPerDriver ?? 12} voltas rápidas por piloto`);
  else if (c.lapMode === "perTeam")
    parts.push(`${c.lapsPerTeam ?? 24} voltas rápidas por equipe`);
  else parts.push("voltas ilimitadas");
  let w = PRACTICE_WEATHER_LABELS[c.weather];
  if (c.weatherMode === "manual") {
    const n = c.manualSteps?.length ?? 0;
    w = `Manual (${n} etapa${n === 1 ? "" : "s"})`;
  } else if (
    c.weather === "chuvaLeve" ||
    c.weather === "chuvaModerada" ||
    c.weather === "chuvaIntensa" ||
    c.weather === "variavel"
  )
    w += ` (${c.rainIntensity}%)`;
  parts.push(w);
  parts.push(`ar ${c.airTemp}° / pista ${c.trackTemp}°`);
  if (c.weather === "variavel") {
    parts.push(`chance de chuva ${c.rainProbability}%`);
    if (c.rainStartMin != null && c.rainEndMin != null)
      parts.push(`chuva entre ${c.rainStartMin} e ${c.rainEndMin} min`);
  }
  return parts.join(" · ");
}
