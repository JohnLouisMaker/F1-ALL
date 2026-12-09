import { useEffect } from "react";
import { TRACKS } from "../data/tracks";
import { SES } from "../data/sessions";
import { S } from "../simulation/engine";
import { useSimTick } from "../hooks/useSimTick";
import { draw } from "../ui/canvas-renderer";
import { emitSim } from "../simulation/simBus";
import type { SessionName } from "../types";
import { Icon } from "./Icon";

interface ControlsProps {
  onSelectTrack: (i: number) => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onSelectSession: (s: SessionName) => void;
  onTogglePlay: () => void;
  onReset: () => void;
  onSimulateAll: () => void;
  onSpeed: (v: number) => void;
  /** Modo de edição do mapa ativo: a sim está pausada e "Simular tudo"
   *  não pode avançar. */
  mapEdit?: boolean;
  /** No fluxo de fim de semana, a barra de calendário já é a fonte de
   *  verdade da sessão atual; evita repetir o mesmo seletor aqui. */
  weekendActive?: boolean;
}

/** Barra de pista/sessão + botões de play, velocidade e opções de desenho. */
export function Controls(props: ControlsProps) {
  useSimTick();

  useEffect(() => {
    draw();
    emitSim();
  }, []);

  const goLabel = S.ended
    ? "Repetir sessão"
    : S.running
      ? "Pausar"
      : S.clock > 0
        ? "Continuar"
        : "Iniciar";
  const goIcon = S.running ? "pause" : "play";

  return (
    <>
      <div className="tbar">
        <div className="bar-group bar-track">
          <span className="bar-label">Circuito</span>
          <div className="sel">
            <button
              className="navb"
              id="prev"
              title="Pista anterior (←)"
              aria-label="Pista anterior"
              onClick={props.onPrevTrack}
            >
              <Icon name="arrow-left" />
            </button>
            <select
              id="trk"
              aria-label="Escolher pista"
              value={TRACKS.indexOf(S.track)}
              onChange={(e) => props.onSelectTrack(+e.target.value)}
            >
              {TRACKS.map((t, i) => (
                <option key={t.id} value={i}>
                  {`${t.flag} ${t.name} — ${t.city}`}
                </option>
              ))}
            </select>
            <button
              className="navb"
              id="next"
              title="Próxima pista (→)"
              aria-label="Próxima pista"
              onClick={props.onNextTrack}
            >
              <Icon name="arrow-right" />
            </button>
          </div>
        </div>
        {!props.weekendActive && (
          <div className="bar-group bar-session">
            <span className="bar-label">Sessão</span>
            <div className="sess" id="sess" role="tablist" aria-label="Sessão">
              {SES.map((s, i) => (
                <button
                  key={s}
                  data-s={s}
                  role="tab"
                  aria-selected={S.session === s}
                  title={`${s} (tecla ${i + 1})`}
                  className={S.session === s ? "on" : ""}
                  onClick={() => props.onSelectSession(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="ctrl">
        <button
          className={`btn primary play-btn${S.running ? " is-paused" : ""}`}
          id="go"
          onClick={props.onTogglePlay}
        >
          <Icon name={goIcon} />
          {goLabel}
        </button>
        <button className="btn" id="rst" onClick={props.onReset}>
          <Icon name="refresh" /> Reiniciar
        </button>
        <button
          className="btn soft"
          id="ff"
          title={
            props.mapEdit
              ? "Saia do modo de edição do mapa para simular a sessão"
              : "Simular a sessão inteira de uma vez"
          }
          onClick={props.onSimulateAll}
          disabled={props.mapEdit}
        >
          Simular tudo
        </button>
        <span className="spacer"></span>
        <label className="spd">
          Velocidade
          <select id="spd" value={S.speed} onChange={(e) => props.onSpeed(+e.target.value)}>
            <option value={1}>1x</option>
            <option value={5}>5x</option>
            <option value={20}>20x</option>
            <option value={60}>60x</option>
            <option value={200}>200x</option>
          </select>
        </label>
      </div>
    </>
  );
}
