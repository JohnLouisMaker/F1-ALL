import type { CSSProperties } from "react";
import { useSimTick } from "../hooks/useSimTick";
import { changeTyre as applyTyre, fmtGap, fmtTime, mins, order, S } from "../simulation/engine";
import { emitSim } from "../simulation/simBus";
import { setTyreWear } from "../simulation/tyres";
import { setTrackState, trackState, TRACK_STATES } from "../simulation/weather";
import { setDnf } from "../simulation/dnf";
import type { Car, DriverPace, DriverSkill, Tyre, TrackState } from "../types";
import { draw } from "../ui/canvas-renderer";
import { TeamAvatar } from "./TeamLogoEditor";

const PIT_LABEL: Record<NonNullable<Car["pr"]>["pit"], string> = {
  in: "Boxes",
  outlap: "Volta de saída",
  track: "Na pista",
  inlap: "Volta de entrada",
};

const SKILLS: DriverSkill[] = ["GERENCIANDO_PNEU", "PUSHING", "NEUTRO"];
const SKILL_LABELS: Record<DriverSkill, string> = { GERENCIANDO_PNEU: "GERENCIANDO PNEU", PUSHING: "PRESSIONANDO (PUSHING)", NEUTRO: "NEUTRO" };
const PACES: DriverPace[] = ["PESSIMO", "RUIM", "MEDIO", "BOM", "EXCELENTE"];
const PACE_LABELS: Record<DriverPace, string> = {
  PESSIMO: "Péssimo",
  RUIM: "Ruim",
  MEDIO: "Médio",
  BOM: "Bom",
  EXCELENTE: "Excelente",
};

const GOAL_LABEL: Record<string, string> = {
  install: "Instalação",
  longrun: "Long run",
  qualisim: "Sim. classificação",
};

interface RaceDirectorPanelProps {
  /** Piloto selecionado na torre ou na pista (null = nenhum). */
  selectedCar: Car | null;
  onClearSelection: () => void;
}

export function RaceDirectorPanel({
  selectedCar,
  onClearSelection,
}: RaceDirectorPanelProps) {
  useSimTick();

  const setSurface = (state: TrackState) => {
    setTrackState(state);
    emitSim();
    draw();
  };

  // --- Detalhe do piloto selecionado (só dados reais do Car) ---
  const o = order();
  const pos = selectedCar ? o.indexOf(selectedCar) + 1 : 0;
  const leader = o[0] ?? null;
  const isRace = S.type === "race";
  // Controles manuais por piloto (pneu, ritmo, volta, desgaste e DNF)
  // só valem na corrida principal (Corrida e Sprint). No treino e na
  // classificação a IA controla tudo sozinha: os campos viram só
  // leitura. O estado manual da pista (seco/intermediário/molhado) não
  // é controle por piloto e continua disponível em qualquer sessão.
  const manualAllowed = isRace;
  const car = selectedCar;

  /** Chip de status: líder / na pista / boxes / volta de saída /
   *  abandonou (volta X) / finalizou / vencedor. */
  const status = ((): { label: string; cls: string } => {
    if (!car) return { label: "", cls: "" };
    if (car.retired)
      return {
        label: `Abandonou · volta ${car.dnfLap ?? "—"}`,
        cls: "out",
      };
    if (car.fin)
      return {
        label: pos === 1 ? "Vencedor" : "Finalizou",
        cls: pos === 1 ? "win" : "fin",
      };
    if (!isRace && car.pr)
      return {
        label: PIT_LABEL[car.pr.pit],
        cls: car.pr.pit === "in" ? "pit" : "track",
      };
    if (pos === 1)
      return {
        label: S.session === "Qualy" ? "Pole" : "Líder",
        cls: "lead",
      };
    return { label: "Na pista", cls: "track" };
  })();

  /** Diferença para o líder: corrida por progresso na pista (ou tempo
   *  de chegada, se finalizado); treino por melhor volta. */
  const leaderGap = ((): string => {
    if (!car || !leader) return "—";
    if (car.retired) return "—";
    if (pos === 1) return "Líder";
    if (isRace) {
      if (car.fin && leader.fin)
        return fmtGap((car.finishTime ?? 0) - (leader.finishTime ?? 0));
      if (leader.retired) return "—";
      const diff = leader.p - car.p;
      if (diff >= 1) return `+${Math.floor(diff)}v`;
      return `+${(diff * car.lt).toFixed(1)}s`;
    }
    if (car.best == null || leader.best == null) return "—";
    return `+${(car.best - leader.best).toFixed(3)}`;
  })();

  /** Edição do piloto no card: pneu, ritmo e volta atual mudam o mesmo
   *  estado do carro que o painel flutuante lê — os dois ficam
   *  sincronizados sozinhos. Fora da corrida S.laps é 0 (race.ts), então
   *  a volta só tem mínimo 1, sem teto. */
  const changeTyre = (v: string) => {
    if (!car) return;
    if (v === car.tyre) return;
    applyTyre(car, v as Tyre);
    emitSim();
  };
  /** Desgaste do pneu em uso (0–100%): vale no ritmo das próximas
   *  voltas pela lógica de pneus existente; os tempos registrados não
   *  são tocados. */
  const changeWear = (v: string) => {
    if (!car) return;
    setTyreWear(car, Number(v) || 0);
    emitSim();
  };
  const changePace = (v: string) => {
    if (!car) return;
    car.skill = v as DriverSkill;
    emitSim();
  };
  const changeRhythm = (v: string) => {
    if (!car) return;
    car.pace = v as DriverPace;
    emitSim();
  };
  const toggleDnf = () => {
    if (!car || car.fin) return;
    setDnf(car, !car.retired);
    draw();
  };
  const changeLap = (v: string) => {
    if (!car) return;
    const n = isRace
      ? Math.max(1, Math.min(S.laps, Number(v) || 1))
      : Math.max(1, Number(v) || 1);
    car.p = n - 1 + (car.p % 1);
    emitSim();
    draw();
  };
  const lapNow = car ? Math.max(1, Math.floor(car.p) + 1) : 0;
  const lapFrozen = car ? car.retired || car.fin : false;
  const lapInput = isRace ? Math.min(lapNow, S.laps) : lapNow;

  const lapPct = car
    ? car.fin
      ? 100
      : car.p < 0
        ? 0 // ainda no grid: volta nem começou
        : Math.max(
            0,
            Math.min(100, Math.round(((car.p - Math.floor(car.p)) % 1) * 100)),
          )
    : 0;

  return (
    <aside className="race-director" aria-label="Direção de prova e estado da pista">
      <section className="director-card">
        <div className="director-head">
          <h2>Estado da pista</h2>
          <span>Manual</span>
        </div>
        <div className="weather-grid">
          {(["seco", "intermediario", "molhado"] as TrackState[]).map((state) => (
            <button
              type="button"
              key={state}
              className={`director-btn${trackState === state ? " active" : ""}`}
              onClick={() => setSurface(state)}
            >
              {TRACK_STATES[state].label}
            </button>
          ))}
        </div>
      </section>

      <section className="director-card driver-card">
        <div className="director-head">
          <h2>Detalhe do piloto</h2>
          {car ? (
            <button
              type="button"
              className="driver-close"
              onClick={onClearSelection}
              title="Fechar detalhe do piloto"
              aria-label="Fechar detalhe do piloto"
            >
              ✕
            </button>
          ) : (
            <span>Clique num piloto</span>
          )}
        </div>
        {car ? (
          <div
            className="driver-detail"
            style={{ "--team": car.col } as CSSProperties}
          >
            <div className="driver-head">
              <span className="driver-pos">
                {car.retired ? "DNF" : `P${pos}`}
              </span>
              {car.logo ? (
                <TeamAvatar
                  logo={car.logo}
                  color={car.col}
                  size={36}
                  className="driver-logo"
                />
              ) : (
                <span
                  className="driver-bar"
                  style={{ background: car.col }}
                />
              )}
              <div className="driver-id">
                <strong>
                  {car.code} <span>#{car.num}</span>
                </strong>
                <span>{car.name}</span>
                <span>{car.team}</span>
              </div>
              <span className={`driver-status ${status.cls}`}>
                {status.label}
              </span>
            </div>
            <dl className="driver-stats">
              <div>
                <dt>Melhor volta</dt>
                <dd>{fmtTime(car.best)}</dd>
              </div>
              <div>
                <dt>Última volta</dt>
                <dd>{fmtTime(car.last)}</dd>
              </div>
              <div>
                <dt>Volta atual</dt>
                <dd>
                  <input
                    type="number"
                    min={1}
                    {...(isRace ? { max: S.laps } : {})}
                    value={lapInput}
                    disabled={lapFrozen || !manualAllowed}
                    onChange={(e) => changeLap(e.target.value)}
                    aria-label="Volta atual"
                    title={
                      !manualAllowed
                        ? "Só na corrida: no treino e na classificação a IA controla a volta"
                        : lapFrozen
                          ? "Volta congelada: piloto fora da disputa"
                          : "Mudar a volta atual do piloto"
                    }
                  />
                  <span className="driver-field-note">
                    {isRace
                      ? ` de ${S.laps}`
                      : ` · ${mins(Math.max(0, S.dur - S.clock))} restantes`}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Pneu · desgaste</dt>
                <dd>
                  <select
                    value={car.tyre}
                    disabled={!manualAllowed || car.retired || car.fin}
                    onChange={(e) => changeTyre(e.target.value)}
                    aria-label="Pneu"
                    title={
                      !manualAllowed
                        ? "Só na corrida: no treino e na classificação a IA escolhe o pneu"
                        : "Trocar o pneu do piloto"
                    }
                  >
                    <option value="S">Macio (S)</option>
                    <option value="M">Médio (M)</option>
                    <option value="H">Duro (H)</option>
                    <option value="I">Intermediário (I)</option>
                    <option value="W">Chuva pesada (W)</option>
                  </select>
                  <span className="driver-field-note">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={Math.round(car.wear * 100)}
                      disabled={!manualAllowed || car.retired || car.fin}
                      onChange={(e) => changeWear(e.target.value)}
                      aria-label="Desgaste do pneu em porcentagem"
                      title={
                        !manualAllowed
                          ? "Só na corrida: no treino e na classificação a IA controla o desgaste"
                          : car.retired || car.fin
                            ? "Desgaste congelado: piloto fora da disputa"
                            : "Editar o desgaste do pneu (0–100%)"
                      }
                    />{" "}
                    % de desgaste
                  </span>
                  <span className="driver-wear">
                    <i style={{ width: `${Math.round(car.wear * 100)}%` }} />
                  </span>
                </dd>
              </div>
              <div>
                <dt>Paradas</dt>
                <dd>{car.stops}</dd>
              </div>
              <div>
                <dt>DRS</dt>
                <dd>{car.drs > 0 ? "Ativo" : "—"}</dd>
              </div>
              <div>
                <dt>Dif. para o líder</dt>
                <dd>{leaderGap}</dd>
              </div>
              <div>
                <dt>Skill · modo de condução</dt>
                <dd>
                  <select
                    value={car.skill ?? "NEUTRO"}
                    disabled={!manualAllowed}
                    onChange={(e) => changePace(e.target.value)}
                    aria-label="Skill: modo de condução"
                    title={
                      !manualAllowed
                        ? "Só na corrida: no treino e na classificação a IA controla o modo de condução"
                        : "Trocar o modo de condução do piloto"
                    }
                  >
                    {SKILLS.map((p) => (
                      <option key={p} value={p}>
                        {SKILL_LABELS[p]}
                      </option>
                    ))}
                  </select>
                </dd>
              </div>
              <div>
                <dt>Ritmo atual</dt>
                <dd>
                  <select
                    value={car.pace ?? "MEDIO"}
                    disabled={!manualAllowed}
                    onChange={(e) => changeRhythm(e.target.value)}
                    aria-label="Ritmo efetivo do piloto"
                    title={
                      !manualAllowed
                        ? "Só na corrida: no treino e na classificação a IA controla o ritmo"
                        : "Alterar o ritmo do piloto"
                    }
                  >
                    {PACES.map((p) => <option key={p} value={p}>{PACE_LABELS[p]}</option>)}
                  </select>
                </dd>
              </div>
            </dl>
            {!isRace && (
              <p className="driver-extra">
                IA automática nesta sessão — pneu, ritmo, volta, desgaste
                e DNF só podem ser mudados na corrida.
              </p>
            )}
            {!car.retired && (
              <div className="driver-lap">
                <div className="driver-lapbar">
                  <i style={{ width: `${lapPct}%` }} />
                </div>
                <span>Volta {lapNow} · {lapPct}%</span>
              </div>
            )}
            <button
              type="button"
              className={`btn ${car.retired ? "soft" : "danger"}`}
              onClick={toggleDnf}
              disabled={car.fin || !manualAllowed}
              title={
                !manualAllowed
                  ? "DNF manual só na corrida"
                  : car.retired
                    ? "Reintegrar piloto à sessão"
                    : "Dar DNF ao piloto"
              }
            >
              {car.retired ? "Reintegrar à sessão" : "Dar DNF"}
            </button>
            {isRace && car.fin && car.finishTime != null && (
              <p className="driver-extra">
                Chegada: {fmtTime(car.finishTime)}
              </p>
            )}
            {!isRace && car.pr && (
              <p className="driver-extra">
                {car.retired ? (
                  "Abandonou · tempos registrados preservados"
                ) : (
                  <>
                    {car.pr.pit === "in" ? "Nos boxes" : PIT_LABEL[car.pr.pit]} ·
                    stint {car.pr.stint + 1} de {car.pr.stints.length}
                    {car.pr.stints[car.pr.stint]
                      ? ` · ${GOAL_LABEL[car.pr.stints[car.pr.stint].goal] ?? car.pr.stints[car.pr.stint].goal}`
                      : ""}
                    {" · "}
                    {car.pr.flyingLaps} volta{car.pr.flyingLaps === 1 ? "" : "s"}{" "}
                    rápida{car.pr.flyingLaps === 1 ? "" : "s"} ·{" "}
                    {car.pr.lapsLeft} restante{car.pr.lapsLeft === 1 ? "" : "s"}{" "}
                    no stint
                  </>
                )}
              </p>
            )}
          </div>
        ) : (
          <div className="driver-empty">
            <span className="driver-empty-pos">P–</span>
            <p>
              Clique num piloto na torre de tempos ou numa bolinha na pista
              para ver os detalhes dele aqui.
            </p>
          </div>
        )}
      </section>
    </aside>
  );
}
