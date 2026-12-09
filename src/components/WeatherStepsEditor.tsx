// Editor da sequência climática manual: lista de etapas (minuto,
// condição, chuva, temperaturas) com adicionar/editar/remover.
// Usado no painel de treino e no menu de fim de semana.
import { useEffect, useState } from "react";
import { validateManualSteps } from "../simulation/weather";
import { defaultManualStep } from "../simulation/weekend";
import type { ManualWeatherStep, WeatherCond } from "../types";

const clamp = (v: number, a: number, b: number): number =>
  Math.max(a, Math.min(b, v));

const CONDS: { id: WeatherCond; label: string }[] = [
  { id: "seco", label: "Seco" },
  { id: "nublado", label: "Nublado" },
  { id: "chuva", label: "Chuva" },
];

function StepNum({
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

interface WeatherStepsEditorProps {
  steps: ManualWeatherStep[];
  /** Duração da sessão em minutos (limite das etapas). */
  durationMin: number;
  onChange: (steps: ManualWeatherStep[]) => void;
}

export function WeatherStepsEditor(props: WeatherStepsEditorProps) {
  const { steps, durationMin, onChange } = props;
  const errors = validateManualSteps(steps, durationMin);

  const patch = (i: number, p: Partial<ManualWeatherStep>) => {
    const next = steps.map((s, j) => (j === i ? { ...s, ...p } : s));
    onChange(next);
  };

  const addStep = () => {
    if (steps.length >= 12) return;
    const last = steps[steps.length - 1] ?? defaultManualStep();
    // Sem espaço para outra etapa dentro da sessão.
    if ((last.atMin ?? 0) >= durationMin) return;
    const atMin = Math.min(
      durationMin,
      (last.atMin ?? 0) + 10,
    );
    onChange([
      ...steps,
      { ...defaultManualStep(), ...last, atMin },
    ]);
  };

  const canAdd =
    steps.length < 12 &&
    (steps[steps.length - 1]?.atMin ?? 0) < durationMin;

  const removeStep = (i: number) => {
    if (steps.length <= 1) return;
    onChange(steps.filter((_, j) => j !== i));
  };

  return (
    <div>
      {steps.map((st, i) => (
        <div className="cfg-row wk-step" key={i}>
          <label className="cfg-field">
            <span>{i === 0 ? "Início (min 0)" : "Minuto"}</span>
            <StepNum
              value={st.atMin}
              min={0}
              max={durationMin}
              ariaLabel={`Minuto da etapa ${i + 1}`}
              suffix="min"
              onCommit={(v) => patch(i, { atMin: v })}
            />
          </label>
          <label className="cfg-field">
            <span>Condição</span>
            <select
              className="cfg-in"
              aria-label={`Condição da etapa ${i + 1}`}
              value={st.cond}
              onChange={(e) =>
                patch(i, { cond: e.target.value as WeatherCond })
              }
            >
              {CONDS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          {st.cond === "chuva" && (
            <label className="cfg-field">
              <span>Chuva</span>
              <StepNum
                value={st.rain}
                min={0}
                max={100}
                ariaLabel={`Intensidade da chuva da etapa ${i + 1}`}
                suffix="%"
                onCommit={(v) => patch(i, { rain: v })}
              />
            </label>
          )}
          <label className="cfg-field">
            <span>Ar</span>
            <StepNum
              value={st.airTemp}
              min={10}
              max={40}
              ariaLabel={`Temperatura do ar da etapa ${i + 1}`}
              suffix="°C"
              onCommit={(v) => patch(i, { airTemp: v })}
            />
          </label>
          <label className="cfg-field">
            <span>Pista</span>
            <StepNum
              value={st.trackTemp}
              min={15}
              max={60}
              ariaLabel={`Temperatura da pista da etapa ${i + 1}`}
              suffix="°C"
              onCommit={(v) => patch(i, { trackTemp: v })}
            />
          </label>
          <button
            className="btn soft"
            type="button"
            title="Remover etapa"
            disabled={steps.length <= 1}
            onClick={() => removeStep(i)}
          >
            ✕
          </button>
        </div>
      ))}
      <div className="cfg-row">
        <button
          className="btn"
          type="button"
          disabled={!canAdd}
          onClick={addStep}
        >
          + Adicionar etapa
        </button>
        <span className="cfg-note">
          A primeira etapa começa no minuto 0. As temperaturas mudam
          gradualmente até o alvo de cada etapa.
        </span>
      </div>
      {errors.length > 0 && (
        <ul className="cfg-err">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
