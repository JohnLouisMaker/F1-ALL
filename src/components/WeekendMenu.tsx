// Menu de fim de semana: criar um novo fim de semana (pista, formato,
// sessões, clima, resumo) ou continuar um fim de semana salvo.
// Abre como modal por cima da corrida, no mesmo padrão visual do
// painel de treinos. Os treinos usam a configuração existente
// (PracticeConfigs) — o menu só mostra o resumo e abre o painel.
import { useEffect, useState } from "react";
import { TRACKS } from "../data/tracks";
import { TEAMS } from "../data/teams";
import { fmtTime, lapsFor } from "../simulation/engine";
import {
  PRACTICE_DURATIONS,
  PRACTICE_WEATHER_LABELS,
  RAIN_PRESET_INTENSITY,
  describePracticeConfig,
} from "../simulation/practice-config";
import {
  applyWeatherToPractice,
  defaultWeekendConfig,
  describeSessionWeather,
  sanitizeWeekendConfig,
  validateWeekendConfig,
  weekendCalendar,
  weekendRaceLaps,
  weatherFromPractice,
} from "../simulation/weekend";
import { WeatherStepsEditor } from "./WeatherStepsEditor";
import type {
  ManualWeatherStep,
  PracticeConfig,
  PracticeConfigs,
  PracticeSessionName,
  PracticeWeatherPreset,
  SessionWeather,
  SessionWeatherMode,
  WeekendCalendarEntry,
  WeekendConfig,
  WeekendFormat,
  WeekendState,
} from "../types";

const clamp = (v: number, a: number, b: number): number =>
  Math.max(a, Math.min(b, v));

const WEATHER_PRESETS: PracticeWeatherPreset[] = [
  "ceuLimpo",
  "parcialNublado",
  "nublado",
  "chuvaLeve",
  "chuvaModerada",
  "chuvaIntensa",
  "variavel",
];

function WkNum({
  value,
  min,
  max,
  ariaLabel,
  suffix,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  ariaLabel: string;
  suffix?: string;
  onCommit: (v: number) => void;
}) {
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
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
      />
      {suffix && <i>{suffix}</i>}
    </span>
  );
}

/** Campo numérico opcional: vazio significa "sem valor". */
function WkNumOpt({
  value,
  min,
  max,
  ariaLabel,
  placeholder,
  onCommit,
}: {
  value: number | undefined;
  min: number;
  max: number;
  ariaLabel: string;
  placeholder: string;
  onCommit: (v: number | undefined) => void;
}) {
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

interface CopyWeatherSelectProps {
  options: { id: string; label: string }[];
  onCopy: (fromId: string) => void;
}

/** "Copiar clima de…" — copia o clima de outra sessão para esta. */
function CopyWeatherSelect(props: CopyWeatherSelectProps) {
  const [v, setV] = useState("");
  return (
    <label className="cfg-field">
      <span>Copiar clima de</span>
      <select
        className="cfg-in wide"
        aria-label="Copiar clima de outra sessão"
        value={v}
        onChange={(e) => {
          if (e.target.value) {
            props.onCopy(e.target.value);
            setV("");
          }
        }}
      >
        <option value="">—</option>
        {props.options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

interface SessionWeatherEditorProps {
  weather: SessionWeather;
  /** Duração da sessão em minutos (limite das etapas manuais). */
  durationMin: number;
  copyFrom: { id: string; label: string }[];
  onChange: (w: SessionWeather) => void;
  onCopy: (fromId: string) => void;
}

/** Editor de clima de uma sessão (qualificação, sprint ou corrida):
 *  modo automático (preset + temperaturas + chuva) ou manual (etapas). */
function SessionWeatherEditor(props: SessionWeatherEditorProps) {
  const { weather: w, onChange } = props;
  const isRain =
    w.preset === "chuvaLeve" ||
    w.preset === "chuvaModerada" ||
    w.preset === "chuvaIntensa";

  const setPreset = (p: PracticeWeatherPreset) => {
    const next: SessionWeather = { ...w, preset: p };
    if (p in RAIN_PRESET_INTENSITY)
      next.rainIntensity = RAIN_PRESET_INTENSITY[p];
    if (p !== "variavel") {
      next.rainStartMin = undefined;
      next.rainEndMin = undefined;
    }
    onChange(next);
  };

  const setMode = (m: SessionWeatherMode) => {
    const next: SessionWeather = { ...w, mode: m };
    if (m === "manual" && (next.steps?.length ?? 0) === 0)
      next.steps = [
        {
          atMin: 0,
          cond: "seco",
          rain: 0,
          airTemp: w.airTemp,
          trackTemp: w.trackTemp,
        },
      ];
    onChange(next);
  };

  const setSteps = (steps: ManualWeatherStep[]) =>
    onChange({ ...w, steps });

  return (
    <div>
      <div className="cfg-row">
        <button
          className={`cfg-opt${w.mode === "auto" ? " on" : ""}`}
          onClick={() => setMode("auto")}
        >
          Automático
        </button>
        <button
          className={`cfg-opt${w.mode === "manual" ? " on" : ""}`}
          onClick={() => setMode("manual")}
        >
          Manual (etapas)
        </button>
        <CopyWeatherSelect options={props.copyFrom} onCopy={props.onCopy} />
      </div>
      {w.mode === "manual" ? (
        <WeatherStepsEditor
          steps={w.steps ?? []}
          durationMin={props.durationMin}
          onChange={setSteps}
        />
      ) : (
        <>
          <div className="cfg-row">
            <label className="cfg-field">
              <span>Clima</span>
              <select
                className="cfg-in wide"
                aria-label="Preset de clima"
                value={w.preset}
                onChange={(e) =>
                  setPreset(e.target.value as PracticeWeatherPreset)
                }
              >
                {WEATHER_PRESETS.map((p) => (
                  <option key={p} value={p}>
                    {PRACTICE_WEATHER_LABELS[p]}
                  </option>
                ))}
              </select>
            </label>
            <label className="cfg-field">
              <span>Ar</span>
              <WkNum
                value={w.airTemp}
                min={10}
                max={40}
                ariaLabel="Temperatura do ar em graus Celsius"
                suffix="°C"
                onCommit={(v) => onChange({ ...w, airTemp: v })}
              />
            </label>
            <label className="cfg-field">
              <span>Pista</span>
              <WkNum
                value={w.trackTemp}
                min={15}
                max={60}
                ariaLabel="Temperatura da pista em graus Celsius"
                suffix="°C"
                onCommit={(v) => onChange({ ...w, trackTemp: v })}
              />
            </label>
          </div>
          {(isRain || w.preset === "variavel") && (
            <label className="cfg-field">
              <span>Intensidade da chuva</span>
              <WkNum
                value={w.rainIntensity}
                min={0}
                max={100}
                ariaLabel="Intensidade da chuva em porcentagem"
                suffix="%"
                onCommit={(v) => onChange({ ...w, rainIntensity: v })}
              />
            </label>
          )}
          {w.preset === "variavel" && (
            <div className="cfg-row">
              <label className="cfg-field">
                <span>Probabilidade de chuva</span>
                <WkNum
                  value={w.rainProbability}
                  min={0}
                  max={100}
                  ariaLabel="Probabilidade de chuva em porcentagem"
                  suffix="%"
                  onCommit={(v) => onChange({ ...w, rainProbability: v })}
                />
              </label>
              <label className="cfg-field">
                <span>Chuva começa (min)</span>
                <WkNumOpt
                  value={w.rainStartMin}
                  min={0}
                  max={props.durationMin}
                  ariaLabel="Minuto em que a chuva começa"
                  placeholder="—"
                  onCommit={(v) => onChange({ ...w, rainStartMin: v })}
                />
              </label>
              <label className="cfg-field">
                <span>Chuva termina (min)</span>
                <WkNumOpt
                  value={w.rainEndMin}
                  min={0}
                  max={props.durationMin}
                  ariaLabel="Minuto em que a chuva termina"
                  placeholder="—"
                  onCommit={(v) => onChange({ ...w, rainEndMin: v })}
                />
              </label>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Código do piloto vencedor de um resultado guardado ("ti-di" → código). */
function winnerCode(order: string[]): string {
  const first = order[0];
  if (first == null) return "—";
  const [ti, di] = first.split("-").map(Number);
  const tm = TEAMS[ti];
  return tm?.d[di]?.code ?? "—";
}

interface WeekendMenuProps {
  weekend: WeekendState | null;
  trackIndex: number;
  practiceConfigs: PracticeConfigs;
  onChangePractice: (s: PracticeSessionName, cfg: PracticeConfig) => void;
  onStart: (cfg: WeekendConfig) => void;
  onContinue: () => void;
  onClose: () => void;
}

const STEPS = ["Pista", "Formato", "Sessões", "Resumo"];

export function WeekendMenu(props: WeekendMenuProps) {
  const { weekend, practiceConfigs } = props;
  const [view, setView] = useState<"setup" | "overview">(
    weekend ? "overview" : "setup",
  );
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<WeekendConfig>(() =>
    sanitizeWeekendConfig(
      weekend?.config ?? defaultWeekendConfig(props.trackIndex),
    ),
  );

  const cal = weekendCalendar(draft.format);
  const track = TRACKS[draft.trackIndex] ?? TRACKS[0];
  const errors = validateWeekendConfig(draft, TRACKS.length);

  const newWeekend = () => {
    setDraft(
      defaultWeekendConfig(weekend?.config.trackIndex ?? props.trackIndex),
    );
    setStep(0);
    setView("setup");
  };

  /** Clima de uma sessão do calendário (treinos usam a config existente). */
  const entryWeather = (e: WeekendCalendarEntry): SessionWeather => {
    if (e.session === "TL1" || e.session === "TL2" || e.session === "TL3")
      return weatherFromPractice(practiceConfigs[e.session]);
    if (e.session === "Qualy")
      return (e.id === "SQ" ? draft.sprintQualy : draft.qualy).weather;
    return (e.id === "SPRINT" ? draft.sprint : draft.race).weather;
  };

  const setEntryWeather = (e: WeekendCalendarEntry, w: SessionWeather) => {
    if (e.session === "TL1" || e.session === "TL2" || e.session === "TL3") {
      props.onChangePractice(
        e.session,
        applyWeatherToPractice(practiceConfigs[e.session], w),
      );
      return;
    }
    if (e.session === "Qualy") {
      if (e.id === "SQ")
        setDraft({
          ...draft,
          sprintQualy: { ...draft.sprintQualy, weather: w },
        });
      else setDraft({ ...draft, qualy: { ...draft.qualy, weather: w } });
      return;
    }
    if (e.id === "SPRINT")
      setDraft({ ...draft, sprint: { ...draft.sprint, weather: w } });
    else setDraft({ ...draft, race: { ...draft.race, weather: w } });
  };

  const copyWeather = (target: WeekendCalendarEntry, fromId: string) => {
    const src = cal.find((e) => e.id === fromId);
    if (!src) return;
    setEntryWeather(target, entryWeather(src));
  };

  const copyOptions = (target: WeekendCalendarEntry) =>
    cal
      .filter((e) => e.id !== target.id)
      .map((e) => ({ id: e.id, label: e.label }));

  const start = () => {
    if (errors.length > 0) return;
    props.onStart(sanitizeWeekendConfig(draft));
  };

  return (
    <div
      className="cfg-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Fim de semana de Fórmula 1"
      onClick={props.onClose}
    >
      <div className="cfg-dialog wk-dialog" onClick={(e) => e.stopPropagation()}>
        <header>
          <h3>
            Fim de semana de Fórmula 1
            <span>
              {view === "overview"
                ? "Calendário e resultados do fim de semana"
                : "Configure pista, formato, sessões e clima"}
            </span>
          </h3>
          <button
            className="logo-close"
            aria-label="Fechar"
            onClick={props.onClose}
          >
            ✕
          </button>
        </header>

        {view === "overview" && weekend ? (
          <>
            <section className="cfg-sec">
              <h4>
                {TRACKS[weekend.config.trackIndex]?.flag ?? ""}{" "}
                {TRACKS[weekend.config.trackIndex]?.name ?? ""} ·{" "}
                {weekend.config.format === "sprint"
                  ? "Com Sprint"
                  : "Tradicional"}
              </h4>
              <div className="wk-cal">
                {weekendCalendar(weekend.config.format).map((e, i) => {
                  const res = weekend.results.find((r) => r.id === e.id);
                  const isCur =
                    weekend.active && i === weekend.currentIndex;
                  return (
                    <div
                      key={e.id}
                      className={`wk-chip${res ? " done" : ""}${isCur ? " cur" : ""}`}
                      title={e.label}
                    >
                      <b>{e.short}</b>
                      <span>
                        {res
                          ? `✓ ${winnerCode(res.order)} venceu`
                          : isCur
                            ? "▶ atual"
                            : "—"}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="cfg-note">
                {weekend.active
                  ? `Sessão atual: ${weekendCalendar(weekend.config.format)[weekend.currentIndex]?.label ?? ""}.`
                  : weekend.results.length > 0
                    ? "Fim de semana concluído — resultados guardados."
                    : "Fim de semana pausado — dá para continuar de onde parou."}
              </p>
            </section>
            <div className="cfg-actions">
              <button className="btn soft" onClick={newWeekend}>
                Novo fim de semana
              </button>
              <span className="spacer"></span>
              <button className="btn" onClick={props.onClose}>
                Fechar
              </button>
              <button className="btn primary" onClick={props.onContinue}>
                ▶ Continuar fim de semana
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="cfg-tabs" role="tablist" aria-label="Etapas">
              {STEPS.map((s, i) => (
                <button
                  key={s}
                  role="tab"
                  className={`cfg-opt${step === i ? " on" : ""}`}
                  onClick={() => setStep(i)}
                >
                  {i + 1}. {s}
                </button>
              ))}
            </div>

            {step === 0 && (
              <section className="cfg-sec">
                <h4>Escolha o circuito</h4>
                <label className="cfg-field">
                  <span>Circuito</span>
                  <select
                    className="cfg-in wide"
                    aria-label="Escolher circuito"
                    value={draft.trackIndex}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        trackIndex: Number(e.target.value),
                      })
                    }
                  >
                    {TRACKS.map((t, i) => (
                      <option key={t.id} value={i}>
                        {`${t.flag} ${t.name} — ${t.city}, ${t.country}`}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="cfg-summary">
                  {track.flag} {track.name} · {track.city}, {track.country} ·{" "}
                  {(track.length / 1000).toFixed(3)} km · pole{" "}
                  {fmtTime(track.pole)} · corrida padrão{" "}
                  {lapsFor(track, "race")} voltas · sprint padrão{" "}
                  {lapsFor(track, "sprint")} voltas
                </div>
              </section>
            )}

            {step === 1 && (
              <section className="cfg-sec">
                <h4>Formato do fim de semana</h4>
                <div className="cfg-row cfg-format-options">
                  {(
                    ["traditional", "sprint"] as WeekendFormat[]
                  ).map((f) => (
                    <button
                      key={f}
                      className={`cfg-opt cfg-format-card${draft.format === f ? " on" : ""}`}
                      onClick={() => setDraft({ ...draft, format: f })}
                    >
                      <strong>{f === "traditional" ? "Tradicional" : "Sprint"}</strong>
                      <span>{f === "traditional" ? "FP1 · FP2 · FP3 · Q · RACE" : "FP1 · SQ · SPRINT · Q · RACE"}</span>
                    </button>
                  ))}
                </div>
                <div className="wk-cal">
                  {cal.map((e) => (
                    <div key={e.id} className="wk-chip" title={e.label}>
                      <b>{e.short}</b>
                      <span>{e.label}</span>
                    </div>
                  ))}
                </div>
                <p className="cfg-note">A sequência define as sessões exibidas e a origem de cada grid.</p>
              </section>
            )}

            {step === 2 && (
              <section className="cfg-sec">
                <h4>Configuração de cada sessão</h4>
                {cal.map((e) => {
                  if (
                    e.session === "TL1" ||
                    e.session === "TL2" ||
                    e.session === "TL3"
                  ) {
                    const cfg = practiceConfigs[e.session];
                    return (
                      <div key={e.id} className="wk-sess">
                        <h5>{e.label}</h5>
                        <div className="cfg-row">
                          <label className="cfg-field">
                            <span>Duração</span>
                            <select className="cfg-in" aria-label={`Duração da ${e.label}`} value={cfg.durationMin} onChange={(event) => props.onChangePractice(e.session as PracticeSessionName, { ...cfg, durationMin: Number(event.target.value) })}>
                              {PRACTICE_DURATIONS.map((minutes) => <option key={minutes} value={minutes}>{minutes} min</option>)}
                            </select>
                          </label>
                          <label className="cfg-field">
                            <span>Voltas rápidas</span>
                            <select className="cfg-in" aria-label={`Limite de voltas da ${e.label}`} value={cfg.lapMode} onChange={(event) => props.onChangePractice(e.session as PracticeSessionName, { ...cfg, lapMode: event.target.value as PracticeConfig["lapMode"] })}>
                              <option value="unlimited">Livre</option>
                              <option value="perDriver">Por piloto</option>
                              <option value="perTeam">Por equipe</option>
                            </select>
                          </label>
                        </div>
                        <SessionWeatherEditor
                          weather={weatherFromPractice(cfg)}
                          durationMin={cfg.durationMin}
                          copyFrom={copyOptions(e)}
                          onChange={(w) => props.onChangePractice(e.session as PracticeSessionName, applyWeatherToPractice(cfg, w))}
                          onCopy={(fromId) => copyWeather(e, fromId)}
                        />
                      </div>
                    );
                  }
                  if (e.session === "Qualy") {
                    const q = e.id === "SQ" ? draft.sprintQualy : draft.qualy;
                    const setQ = (next: typeof q) =>
                      e.id === "SQ"
                        ? setDraft({ ...draft, sprintQualy: next })
                        : setDraft({ ...draft, qualy: next });
                    return (
                      <div key={e.id} className="wk-sess">
                        <h5>{e.label}</h5>
                        <div className="cfg-row">
                          <label className="cfg-field">
                            <span>Duração</span>
                            <WkNum
                              value={q.durationMin}
                              min={1}
                              max={120}
                              ariaLabel={`Duração da ${e.label} em minutos`}
                              suffix="min"
                              onCommit={(v) =>
                                setQ({ ...q, durationMin: v })
                              }
                            />
                          </label>
                        </div>
                        <SessionWeatherEditor
                          weather={q.weather}
                          durationMin={q.durationMin}
                          copyFrom={copyOptions(e)}
                          onChange={(w) => setQ({ ...q, weather: w })}
                          onCopy={(fromId) => copyWeather(e, fromId)}
                        />
                      </div>
                    );
                  }
                  const r = e.id === "SPRINT" ? draft.sprint : draft.race;
                  const isSprint = e.id === "SPRINT";
                  const setR = (next: typeof r) =>
                    isSprint
                      ? setDraft({ ...draft, sprint: next })
                      : setDraft({ ...draft, race: next });
                  const defaultLaps = weekendRaceLaps(0, track, isSprint);
                  return (
                    <div key={e.id} className="wk-sess">
                      <h5>{e.label}</h5>
                      <div className="cfg-row">
                        <label className="cfg-field">
                          <span>Voltas (0 = padrão da pista)</span>
                          <WkNum
                            value={r.laps}
                            min={0}
                            max={200}
                            ariaLabel={`Voltas da ${e.label}`}
                            onCommit={(v) => setR({ ...r, laps: v })}
                          />
                        </label>
                        <span className="cfg-note">
                          Padrão: {defaultLaps} voltas
                          {r.laps > 0 ? ` · configurado: ${r.laps}` : ""}
                        </span>
                      </div>
                      <SessionWeatherEditor
                        weather={r.weather}
                        durationMin={isSprint ? 120 : 180}
                        copyFrom={copyOptions(e)}
                        onChange={(w) => setR({ ...r, weather: w })}
                        onCopy={(fromId) => copyWeather(e, fromId)}
                      />
                    </div>
                  );
                })}
              </section>
            )}

            {step === 3 && (
              <section className="cfg-sec">
                <h4>Resumo do fim de semana</h4>
                <div className="cfg-summary">
                  {track.flag} {track.name} · {track.city}, {track.country} ·{" "}
                  {(track.length / 1000).toFixed(3)} km ·{" "}
                  {draft.format === "sprint" ? "Com Sprint" : "Tradicional"}
                </div>
                {cal.map((e) => {
                  if (
                    e.session === "TL1" ||
                    e.session === "TL2" ||
                    e.session === "TL3"
                  ) {
                    return (
                      <div key={e.id} className="wk-sess">
                        <h5>{e.label}</h5>
                        <div className="cfg-summary">
                          {describePracticeConfig(
                            practiceConfigs[e.session],
                            e.session,
                          )}
                        </div>
                      </div>
                    );
                  }
                  if (e.session === "Qualy") {
                    const q = e.id === "SQ" ? draft.sprintQualy : draft.qualy;
                    return (
                      <div key={e.id} className="wk-sess">
                        <h5>{e.label}</h5>
                        <div className="cfg-summary">
                          {q.durationMin} min ·{" "}
                          {describeSessionWeather(q.weather)}
                        </div>
                      </div>
                    );
                  }
                  const r = e.id === "SPRINT" ? draft.sprint : draft.race;
                  const laps = weekendRaceLaps(
                    r.laps,
                    track,
                    e.id === "SPRINT",
                  );
                  return (
                    <div key={e.id} className="wk-sess">
                      <h5>{e.label}</h5>
                      <div className="cfg-summary">
                        {laps} voltas{r.laps === 0 ? " (padrão)" : ""} ·{" "}
                        {describeSessionWeather(r.weather)}
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            {errors.length > 0 && (
              <ul className="cfg-err">
                {errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}

            <div className="cfg-actions">
              <button className="btn" onClick={props.onClose}>
                Fechar
              </button>
              <span className="spacer"></span>
              {step > 0 && (
                <button className="btn" onClick={() => setStep(step - 1)}>
                  ← Voltar
                </button>
              )}
              {step < 3 ? (
                <button
                  className="btn primary"
                  onClick={() => setStep(step + 1)}
                >
                  Continuar →
                </button>
              ) : (
                <button
                  className="btn primary"
                  disabled={errors.length > 0}
                  onClick={start}
                >
                  Iniciar fim de semana
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
