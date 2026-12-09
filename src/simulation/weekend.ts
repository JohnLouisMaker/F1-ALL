// Fim de semana de Fórmula 1: calendário, formatos, padrões, validação
// e resumo. Os treinos livres NÃO são duplicados aqui: usam as
// configurações existentes de PracticeConfigs (f1rc:practice-config).
// Cada sessão tem clima próprio (automático ou manual); o clima pode
// ser copiado de uma sessão para outra.
import type {
  ManualWeatherStep,
  PracticeConfig,
  QualyConfig,
  QualyStageResult,
  RaceSessionConfig,
  SessionWeather,
  Track,
  WeekendCalendarEntry,
  WeekendConfig,
  WeekendFormat,
  WeekendState,
} from "../types";
import { lapsFor } from "./engine";
import { PRACTICE_WEATHER_LABELS } from "./practice-config";
import { sanitizeManualSteps, validateManualSteps } from "./weather";

export const WEEKEND_KEY = "weekend";

/** Calendário do fim de semana por formato. A classificação sprint
 *  usa a sessão "Qualy" (não existe tipo distinto de sprint quali). */
export function weekendCalendar(format: WeekendFormat): WeekendCalendarEntry[] {
  if (format === "sprint") {
    return [
      { id: "TL1", session: "TL1", label: "Treino Livre 1", short: "FP1" },
      {
        id: "SQ",
        session: "Qualy",
        label: "Sprint Qualifying",
        short: "SQ1–SQ3",
        sprint: true,
      },
      {
        id: "SPRINT",
        session: "Sprint",
        label: "Sprint",
        short: "SPRINT",
        sprint: true,
      },
      { id: "Q", session: "Qualy", label: "Qualifying", short: "Q1–Q3" },
      { id: "RACE", session: "Corrida", label: "Corrida", short: "RACE" },
    ];
  }
  return [
    { id: "TL1", session: "TL1", label: "Treino Livre 1", short: "FP1" },
    { id: "TL2", session: "TL2", label: "Treino Livre 2", short: "FP2" },
    { id: "TL3", session: "TL3", label: "Treino Livre 3", short: "FP3" },
    { id: "Q", session: "Qualy", label: "Classificação", short: "QUALY" },
    { id: "RACE", session: "Corrida", label: "Corrida", short: "RACE" },
  ];
}

const clampNum = (
  v: unknown,
  min: number,
  max: number,
  dflt: number,
): number => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : dflt;
  return Math.max(min, Math.min(max, n));
};

/** Clima padrão de uma sessão de qualificação, sprint ou corrida. */
export function defaultSessionWeather(): SessionWeather {
  return {
    mode: "auto",
    preset: "variavel",
    airTemp: 26,
    trackTemp: 38,
    rainIntensity: 50,
    rainProbability: 30,
  };
}

export function defaultQualyConfig(): QualyConfig {
  return { durationMin: 18, weather: defaultSessionWeather() };
}

export function defaultRaceSessionConfig(): RaceSessionConfig {
  return { laps: 0, weather: defaultSessionWeather() };
}

/** Configuração padrão de um fim de semana novo (pista dada). */
export function defaultWeekendConfig(trackIndex: number): WeekendConfig {
  return {
    trackIndex,
    format: "traditional",
    qualy: defaultQualyConfig(),
    sprintQualy: defaultQualyConfig(),
    sprint: defaultRaceSessionConfig(),
    race: defaultRaceSessionConfig(),
  };
}

/** Clima de uma sessão a partir da configuração de treino (para
 *  copiar o clima de um treino para outra sessão). */
export function weatherFromPractice(cfg: PracticeConfig): SessionWeather {
  return {
    mode: cfg.weatherMode ?? "auto",
    preset: cfg.weather,
    airTemp: cfg.airTemp,
    trackTemp: cfg.trackTemp,
    rainIntensity: cfg.rainIntensity,
    rainProbability: cfg.rainProbability,
    rainStartMin: cfg.rainStartMin,
    rainEndMin: cfg.rainEndMin,
    steps: cfg.manualSteps ? sanitizeManualSteps(cfg.manualSteps) : undefined,
  };
}

/** Aplica um clima de sessão numa configuração de treino (cópia de
 *  clima de outra sessão para um treino). */
export function applyWeatherToPractice(
  cfg: PracticeConfig,
  w: SessionWeather,
): PracticeConfig {
  const next: PracticeConfig = {
    ...cfg,
    weatherMode: w.mode,
    weather: w.preset,
    airTemp: w.airTemp,
    trackTemp: w.trackTemp,
    rainIntensity: w.rainIntensity,
    rainProbability: w.rainProbability,
    rainStartMin: w.rainStartMin,
    rainEndMin: w.rainEndMin,
    manualSteps:
      w.mode === "manual" && w.steps ? sanitizeManualSteps(w.steps) : undefined,
  };
  if (w.mode !== "manual") next.manualSteps = undefined;
  return next;
}

function sanitizeSessionWeather(w: unknown): SessionWeather {
  const d = defaultSessionWeather();
  const o = (w ?? {}) as Partial<SessionWeather>;
  const out: SessionWeather = {
    mode: o.mode === "manual" ? "manual" : "auto",
    preset:
      o.preset != null &&
      (Object.keys(PRACTICE_WEATHER_LABELS) as string[]).includes(o.preset)
        ? o.preset
        : d.preset,
    airTemp: clampNum(o.airTemp, 10, 40, d.airTemp),
    trackTemp: clampNum(o.trackTemp, 15, 60, d.trackTemp),
    rainIntensity: clampNum(o.rainIntensity, 0, 100, d.rainIntensity),
    rainProbability: clampNum(o.rainProbability, 0, 100, d.rainProbability),
  };
  if (out.mode === "auto" && out.preset === "variavel") {
    const start =
      typeof o.rainStartMin === "number" && Number.isFinite(o.rainStartMin)
        ? Math.max(0, Math.floor(o.rainStartMin))
        : undefined;
    const end =
      typeof o.rainEndMin === "number" && Number.isFinite(o.rainEndMin)
        ? Math.max(0, Math.floor(o.rainEndMin))
        : undefined;
    if (start != null && end != null && start < end) {
      out.rainStartMin = start;
      out.rainEndMin = end;
    }
  }
  if (out.mode === "manual") out.steps = sanitizeManualSteps(o.steps);
  return out;
}

function sanitizeQualyConfig(c: unknown): QualyConfig {
  const d = defaultQualyConfig();
  const o = (c ?? {}) as Partial<QualyConfig>;
  return {
    durationMin: clampNum(o.durationMin, 1, 120, d.durationMin),
    weather: sanitizeSessionWeather(o.weather),
  };
}

function sanitizeRaceSessionConfig(c: unknown): RaceSessionConfig {
  const d = defaultRaceSessionConfig();
  const o = (c ?? {}) as Partial<RaceSessionConfig>;
  return {
    laps: clampNum(o.laps, 0, 200, d.laps),
    weather: sanitizeSessionWeather(o.weather),
  };
}

export function sanitizeWeekendConfig(c: unknown): WeekendConfig {
  const d = defaultWeekendConfig(0);
  const o = (c ?? {}) as Partial<WeekendConfig>;
  return {
    trackIndex: clampNum(o.trackIndex, 0, 1000, d.trackIndex),
    format: o.format === "sprint" ? "sprint" : "traditional",
    qualy: sanitizeQualyConfig(o.qualy),
    sprintQualy: sanitizeQualyConfig(o.sprintQualy),
    sprint: sanitizeRaceSessionConfig(o.sprint),
    race: sanitizeRaceSessionConfig(o.race),
  };
}

export function sanitizeWeekendState(s: unknown): WeekendState | null {
  if (s == null || typeof s !== "object") return null;
  const o = s as Partial<WeekendState>;
  const config = sanitizeWeekendConfig(o.config);
  const cal = weekendCalendar(config.format);
  const results = Array.isArray(o.results)
    ? (o.results as WeekendState["results"])
        .filter(
          (r) =>
            r &&
            typeof r.id === "string" &&
            cal.some((e) => e.id === r.id) &&
            Array.isArray(r.order),
        )
        .map((r) => ({
          ...r,
          qualifyingStages: Array.isArray(r.qualifyingStages)
            ? r.qualifyingStages.filter(
                (stage): stage is QualyStageResult =>
                  stage != null &&
                  (stage.stage === 1 ||
                    stage.stage === 2 ||
                    stage.stage === 3) &&
                  Array.isArray(stage.order) &&
                  stage.times != null &&
                  typeof stage.times === "object" &&
                  stage.laps != null &&
                  typeof stage.laps === "object",
              )
            : undefined,
        }))
    : [];
  return {
    config,
    currentIndex: clampNum(o.currentIndex, 0, cal.length - 1, 0),
    results,
    active: o.active === true,
  };
}

/** Erros de validação de um clima de sessão (pt-BR). `durationMin` é
 *  a duração da sessão em minutos (para o clima manual). */
export function validateSessionWeather(
  w: SessionWeather,
  durationMin: number,
): string[] {
  const errs: string[] = [];
  if (!Number.isFinite(w.airTemp) || w.airTemp < 10 || w.airTemp > 40)
    errs.push("Temperatura do ar deve estar entre 10 e 40 °C.");
  if (!Number.isFinite(w.trackTemp) || w.trackTemp < 15 || w.trackTemp > 60)
    errs.push("Temperatura da pista deve estar entre 15 e 60 °C.");
  if (
    !Number.isFinite(w.rainIntensity) ||
    w.rainIntensity < 0 ||
    w.rainIntensity > 100
  )
    errs.push("Intensidade da chuva deve estar entre 0 e 100%.");
  if (
    !Number.isFinite(w.rainProbability) ||
    w.rainProbability < 0 ||
    w.rainProbability > 100
  )
    errs.push("Probabilidade de chuva deve estar entre 0 e 100%.");
  if (w.mode === "auto" && w.preset === "variavel") {
    const hasStart = w.rainStartMin != null;
    const hasEnd = w.rainEndMin != null;
    if (hasStart !== hasEnd)
      errs.push(
        "Informe o início e o fim da janela de chuva (ou deixe os dois em branco).",
      );
    else if (hasStart && hasEnd) {
      if (w.rainStartMin! < 0 || w.rainStartMin! >= durationMin)
        errs.push("O início da chuva deve estar dentro da sessão.");
      if (w.rainEndMin! <= 0 || w.rainEndMin! > durationMin)
        errs.push("O fim da chuva deve estar dentro da sessão.");
      if (w.rainStartMin! >= w.rainEndMin!)
        errs.push("O início da chuva deve ser antes do fim.");
    }
  }
  if (w.mode === "manual")
    errs.push(...validateManualSteps(w.steps, durationMin));
  return errs;
}

/** Erros de validação do fim de semana inteiro (pt-BR). */
export function validateWeekendConfig(
  cfg: WeekendConfig,
  trackCount: number,
): string[] {
  const errs: string[] = [];
  if (
    !Number.isInteger(cfg.trackIndex) ||
    cfg.trackIndex < 0 ||
    cfg.trackIndex >= trackCount
  )
    errs.push("Escolha um circuito válido.");
  const checkQualy = (q: QualyConfig, label: string) => {
    if (
      !Number.isFinite(q.durationMin) ||
      q.durationMin < 1 ||
      q.durationMin > 120
    )
      errs.push(`${label}: duração deve ser entre 1 e 120 minutos.`);
    validateSessionWeather(q.weather, q.durationMin).forEach((e) =>
      errs.push(`${label}: ${e}`),
    );
  };
  const checkRace = (r: RaceSessionConfig, label: string, durMin: number) => {
    if (!Number.isFinite(r.laps) || r.laps < 0 || r.laps > 200)
      errs.push(`${label}: voltas devem ser 0 (padrão) ou de 1 a 200.`);
    validateSessionWeather(r.weather, durMin).forEach((e) =>
      errs.push(`${label}: ${e}`),
    );
  };
  if (cfg.format === "sprint") {
    checkQualy(cfg.sprintQualy, "Classificação Sprint");
    // Duração da sprint estimada pelo número de voltas padrão (~100 km).
    checkRace(cfg.sprint, "Corrida Sprint", 120);
  }
  checkQualy(cfg.qualy, "Classificação");
  checkRace(cfg.race, "Corrida", 180);
  return errs;
}

/** Resumo em uma linha do clima de uma sessão. */
export function describeSessionWeather(w: SessionWeather): string {
  if (w.mode === "manual") {
    const n = w.steps?.length ?? 0;
    const first = w.steps?.[0];
    const base =
      first != null
        ? `começa ${first.cond === "seco" ? "seco" : first.cond === "nublado" ? "nublado" : "chuva"} ${first.airTemp}°/${first.trackTemp}°`
        : "";
    return `Manual (${n} etapa${n === 1 ? "" : "s"})${base ? ` · ${base}` : ""}`;
  }
  let s = PRACTICE_WEATHER_LABELS[w.preset];
  if (
    w.preset === "chuvaLeve" ||
    w.preset === "chuvaModerada" ||
    w.preset === "chuvaIntensa" ||
    w.preset === "variavel"
  )
    s += ` (${w.rainIntensity}%)`;
  s += ` · ar ${w.airTemp}° / pista ${w.trackTemp}°`;
  if (w.preset === "variavel") {
    s += ` · chance de chuva ${w.rainProbability}%`;
    if (w.rainStartMin != null && w.rainEndMin != null)
      s += ` · chuva entre ${w.rainStartMin} e ${w.rainEndMin} min`;
  }
  return s;
}

/** Voltas de uma sessão de corrida do fim de semana (0 = padrão da pista). */
export function weekendRaceLaps(
  laps: number,
  track: Track,
  sprint: boolean,
): number {
  if (laps > 0) return laps;
  return lapsFor(track, sprint ? "sprint" : "race");
}

/** Etapa climática manual padrão (começo de sessão seca). */
export function defaultManualStep(): ManualWeatherStep {
  return { atMin: 0, cond: "seco", rain: 0, airTemp: 26, trackTemp: 38 };
}
