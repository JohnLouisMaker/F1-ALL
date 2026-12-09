// Painel de configuração dos treinos livres (TL1/TL2/TL3): duração, voltas,
// clima, temperaturas e chuva. Abre como modal por cima da corrida.
// Editar já salva (via onChange); "Iniciar sessão" valida, aplica a
// configuração e começa a sessão.
import { useEffect, useState } from "react";
import {
  PRACTICE_DURATIONS,
  PRACTICE_WEATHER_LABELS,
  RAIN_PRESET_INTENSITY,
  defaultPracticeConfig,
  describePracticeConfig,
  sanitizePracticeConfig,
  validatePracticeConfig,
} from "../simulation/practice-config";
import { defaultManualStep } from "../simulation/weekend";
import { WeatherStepsEditor } from "./WeatherStepsEditor";
import type {
  ManualWeatherStep,
  PracticeConfig,
  PracticeConfigs,
  PracticeLapMode,
  PracticeSessionName,
  PracticeWeatherPreset,
  SessionWeatherMode,
} from "../types";

const TABS: PracticeSessionName[] = ["TL1", "TL2", "TL3"];
const TAB_LABELS: Record<PracticeSessionName, string> = {
  TL1: "FP1",
  TL2: "FP2",
  TL3: "FP3",
};
const WEATHER_PRESETS: PracticeWeatherPreset[] = [
  "ceuLimpo",
  "parcialNublado",
  "nublado",
  "chuvaLeve",
  "chuvaModerada",
  "chuvaIntensa",
  "variavel",
];
const LAP_MODES: { id: PracticeLapMode; label: string }[] = [
  { id: "unlimited", label: "Ilimitadas" },
  { id: "perDriver", label: "Por piloto" },
  { id: "perTeam", label: "Por equipe" },
];

const clamp = (v: number, a: number, b: number): number =>
  Math.max(a, Math.min(b, v));

interface CfgNumProps {
  value: number;
  min: number;
  max: number;
  ariaLabel: string;
  suffix?: string;
  onCommit: (v: number) => void;
}

/** Campo numérico com commit ao sair/Enter (mesmo padrão do TeamsPanel). */
function CfgNum({ value, min, max, ariaLabel, suffix, onCommit }: CfgNumProps) {
  const [v, setV] = useState(String(value));
  useEffect(() => setV(String(value)), [value]);
  const commit = () => {
    const n = Number.parseInt(v, 10);
    if (!Number.isFinite(n)) {
      setV(String(value));
      return;
    }
    const c = clamp(n, min, max);
    onCommit(c);
    setV(String(c));
  };
  return (
    <span className="cfg-num-wrap">
      <input
        type="number"
        className="cfg-in"
        value={v}
        min={min}
        max={max}
        aria-label={ariaLabel}
        onChange={(e) => setV(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter")
            (e.target as HTMLInputElement).blur();
        }}
      />
      {suffix && <i>{suffix}</i>}
    </span>
  );
}

interface CfgNumOptProps {
  value: number | undefined;
  min: number;
  max: number;
  ariaLabel: string;
  placeholder: string;
  onCommit: (v: number | undefined) => void;
}

/** Campo numérico opcional: vazio significa "sem valor". */
function CfgNumOpt({
  value,
  min,
  max,
  ariaLabel,
  placeholder,
  onCommit,
}: CfgNumOptProps) {
  const [v, setV] = useState(value == null ? "" : String(value));
  useEffect(() => setV(value == null ? "" : String(value)), [value]);
  const commit = () => {
    if (v.trim() === "") {
      onCommit(undefined);
      return;
    }
    const n = Number.parseInt(v, 10);
    if (!Number.isFinite(n)) {
      setV(value == null ? "" : String(value));
      return;
    }
    const c = clamp(n, min, max);
    onCommit(c);
    setV(String(c));
  };
  return (
    <input
      type="number"
      className="cfg-in"
      value={v}
      min={min}
      max={max}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

interface PracticeConfigPanelProps {
  session: PracticeSessionName;
  configs: PracticeConfigs;
  onChange: (s: PracticeSessionName, cfg: PracticeConfig) => void;
  onStart: (s: PracticeSessionName, cfg: PracticeConfig) => void;
  onClose: () => void;
}

export function PracticeConfigPanel(props: PracticeConfigPanelProps) {
  const [tab, setTab] = useState<PracticeSessionName>(props.session);
  const [draft, setDraft] = useState<PracticeConfig>(() =>
    sanitizePracticeConfig(props.configs[props.session]),
  );
  const errors = validatePracticeConfig(draft);

  const update = (next: PracticeConfig) => {
    setDraft(next);
    props.onChange(tab, next);
  };
  const patch = (p: Partial<PracticeConfig>) => update({ ...draft, ...p });

  const switchTab = (s: PracticeSessionName) => {
    setTab(s);
    setDraft(sanitizePracticeConfig(props.configs[s]));
  };

  const setWeather = (w: PracticeWeatherPreset) => {
    const next: PracticeConfig = { ...draft, weather: w };
    if (w in RAIN_PRESET_INTENSITY)
      next.rainIntensity = RAIN_PRESET_INTENSITY[w];
    if (w !== "variavel") {
      next.rainStartMin = undefined;
      next.rainEndMin = undefined;
    }
    update(next);
  };

  const setWeatherMode = (m: SessionWeatherMode) => {
    const next: PracticeConfig = { ...draft, weatherMode: m };
    if (m === "manual" && (next.manualSteps?.length ?? 0) === 0)
      next.manualSteps = [defaultManualStep()];
    update(next);
  };

  const setManualSteps = (steps: ManualWeatherStep[]) =>
    update({ ...draft, manualSteps: steps });

  const setLapMode = (m: PracticeLapMode) => {
    const next: PracticeConfig = { ...draft, lapMode: m };
    if (m === "perDriver" && next.lapsPerDriver == null)
      next.lapsPerDriver = 12;
    if (m === "perTeam" && next.lapsPerTeam == null) next.lapsPerTeam = 24;
    update(next);
  };

  const start = () => {
    if (errors.length > 0) return;
    props.onStart(tab, sanitizePracticeConfig(draft));
  };

  const isRain =
    draft.weather === "chuvaLeve" ||
    draft.weather === "chuvaModerada" ||
    draft.weather === "chuvaIntensa";

  return (
    <div
      className="cfg-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Configurar treino livre"
      onClick={props.onClose}
    >
      <div className="cfg-dialog" onClick={(e) => e.stopPropagation()}>
        <header>
          <h3>
            Configurar treino livre
            <span>TL1, TL2 e TL3 têm configuração própria</span>
          </h3>
          <button
            className="logo-close"
            aria-label="Fechar"
            onClick={props.onClose}
          >
            ✕
          </button>
        </header>

        <div className="cfg-tabs" role="tablist" aria-label="Sessão">
          {TABS.map((s) => (
            <button
              key={s}
              role="tab"
              className={`cfg-opt${tab === s ? " on" : ""}`}
              onClick={() => switchTab(s)}
            >
              {TAB_LABELS[s]}
            </button>
          ))}
        </div>

        <section className="cfg-sec">
          <h4>Duração</h4>
          <div className="cfg-row">
            {PRACTICE_DURATIONS.map((m) => (
              <button
                key={m}
                className={`cfg-opt${draft.durationMin === m ? " on" : ""}`}
                onClick={() => patch({ durationMin: m })}
              >
                {m} min
              </button>
            ))}
            <label className="cfg-field">
              <span>Personalizada</span>
              <CfgNum
                value={draft.durationMin}
                min={1}
                max={120}
                ariaLabel="Duração personalizada em minutos"
                suffix="min"
                onCommit={(v) => patch({ durationMin: v })}
              />
            </label>
          </div>
        </section>

        <section className="cfg-sec">
          <h4>Voltas</h4>
          <div className="cfg-row">
            {LAP_MODES.map((m) => (
              <button
                key={m.id}
                className={`cfg-opt${draft.lapMode === m.id ? " on" : ""}`}
                onClick={() => setLapMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>
          {draft.lapMode === "perDriver" && (
            <label className="cfg-field">
              <span>Voltas rápidas por piloto</span>
              <CfgNum
                value={draft.lapsPerDriver ?? 12}
                min={1}
                max={200}
                ariaLabel="Voltas rápidas por piloto"
                onCommit={(v) => patch({ lapsPerDriver: v })}
              />
            </label>
          )}
          {draft.lapMode === "perTeam" && (
            <label className="cfg-field">
              <span>Voltas rápidas por equipe</span>
              <CfgNum
                value={draft.lapsPerTeam ?? 24}
                min={2}
                max={400}
                ariaLabel="Voltas rápidas por equipe"
                onCommit={(v) => patch({ lapsPerTeam: v })}
              />
            </label>
          )}
          <p className="cfg-note">
            {draft.lapMode === "unlimited"
              ? "Sem limite: os pilotos fazem o programa completo dentro da duração."
              : "Quando o piloto cumpre as voltas, fica nos boxes até o fim."}
          </p>
        </section>

        <section className="cfg-sec">
          <h4>Clima</h4>
          <div className="cfg-row">
            <button
              className={`cfg-opt${(draft.weatherMode ?? "auto") === "auto" ? " on" : ""}`}
              onClick={() => setWeatherMode("auto")}
            >
              Automático (dinâmico)
            </button>
            <button
              className={`cfg-opt${draft.weatherMode === "manual" ? " on" : ""}`}
              onClick={() => setWeatherMode("manual")}
            >
              Manual (etapas)
            </button>
          </div>
          {draft.weatherMode === "manual" ? (
            <WeatherStepsEditor
              steps={draft.manualSteps ?? [defaultManualStep()]}
              durationMin={draft.durationMin}
              onChange={setManualSteps}
            />
          ) : (
            <>
          <div className="cfg-row">
            {WEATHER_PRESETS.map((w) => (
              <button
                key={w}
                className={`cfg-opt${draft.weather === w ? " on" : ""}`}
                onClick={() => setWeather(w)}
              >
                {PRACTICE_WEATHER_LABELS[w]}
              </button>
            ))}
          </div>
          <div className="cfg-row">
            <label className="cfg-field">
              <span>Ar</span>
              <CfgNum
                value={draft.airTemp}
                min={10}
                max={40}
                ariaLabel="Temperatura do ar em graus Celsius"
                suffix="°C"
                onCommit={(v) => patch({ airTemp: v })}
              />
            </label>
            <label className="cfg-field">
              <span>Pista</span>
              <CfgNum
                value={draft.trackTemp}
                min={15}
                max={60}
                ariaLabel="Temperatura da pista em graus Celsius"
                suffix="°C"
                onCommit={(v) => patch({ trackTemp: v })}
              />
            </label>
          </div>
          {(isRain || draft.weather === "variavel") && (
            <label className="cfg-field">
              <span>Intensidade da chuva</span>
              <CfgNum
                value={draft.rainIntensity}
                min={0}
                max={100}
                ariaLabel="Intensidade da chuva em porcentagem"
                suffix="%"
                onCommit={(v) => patch({ rainIntensity: v })}
              />
            </label>
          )}
          {draft.weather === "variavel" && (
            <>
              <label className="cfg-field">
                <span>Probabilidade de chuva</span>
                <CfgNum
                  value={draft.rainProbability}
                  min={0}
                  max={100}
                  ariaLabel="Probabilidade de chuva em porcentagem"
                  suffix="%"
                  onCommit={(v) => patch({ rainProbability: v })}
                />
              </label>
              <div className="cfg-row">
                <label className="cfg-field">
                  <span>Chuva começa (min)</span>
                  <CfgNumOpt
                    value={draft.rainStartMin}
                    min={0}
                    max={draft.durationMin}
                    ariaLabel="Minuto em que a chuva começa"
                    placeholder="—"
                    onCommit={(v) => patch({ rainStartMin: v })}
                  />
                </label>
                <label className="cfg-field">
                  <span>Chuva termina (min)</span>
                  <CfgNumOpt
                    value={draft.rainEndMin}
                    min={0}
                    max={draft.durationMin}
                    ariaLabel="Minuto em que a chuva termina"
                    placeholder="—"
                    onCommit={(v) => patch({ rainEndMin: v })}
                  />
                </label>
              </div>
              <p className="cfg-note">
                Deixe início e fim em branco para a chuva ficar por conta da
                probabilidade. Fora da janela, o clima varia sozinho.
              </p>
            </>
          )}
            </>
          )}
        </section>

        <div className="cfg-summary">{describePracticeConfig(draft, tab)}</div>

        {errors.length > 0 && (
          <ul className="cfg-err">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}

        <div className="cfg-actions">
          <button
            className="btn soft"
            onClick={() => update(defaultPracticeConfig())}
          >
            Restaurar padrão
          </button>
          <span className="spacer"></span>
          <button className="btn" onClick={props.onClose}>
            Fechar
          </button>
          <button
            className="btn primary"
            disabled={errors.length > 0}
            onClick={start}
          >
            ▶ Iniciar {TAB_LABELS[tab]}
          </button>
        </div>
      </div>
    </div>
  );
}
