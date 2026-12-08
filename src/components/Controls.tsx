import { TRACKS } from "../data/tracks";
import { SES } from "../data/sessions";
import { S } from "../simulation/engine";
import { useSimTick } from "../hooks/useSimTick";
import { draw, uiFlags } from "../ui/canvas-renderer";
import { emitSim } from "../simulation/simBus";
import type { SessionName } from "../types";

interface ControlsProps {
  onSelectTrack: (i: number) => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onSelectSession: (s: SessionName) => void;
  onTogglePlay: () => void;
  onReset: () => void;
  onSimulateAll: () => void;
  onSpeed: (v: number) => void;
  onOpenPracticeConfig: () => void;
  onOpenPositions: () => void;
}

/** Barra de pista/sessão + botões de play, velocidade e opções de desenho. */
export function Controls(props: ControlsProps) {
  useSimTick();

  const goLabel = S.ended
    ? "▶ Reiniciar"
    : S.running
      ? "⏸ Pausar"
      : S.clock > 0
        ? "▶ Continuar"
        : "▶ Iniciar";

  return (
    <>
      <div className="tbar">
        <div className="sel">
          <button className="navb" id="prev" title="Pista anterior" onClick={props.onPrevTrack}>
            ‹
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
          <button className="navb" id="next" title="Próxima pista" onClick={props.onNextTrack}>
            ›
          </button>
        </div>
        <div className="sess" id="sess" role="tablist" aria-label="Sessão">
          {SES.map((s) => (
            <button
              key={s}
              data-s={s}
              role="tab"
              className={S.session === s ? "on" : ""}
              onClick={() => props.onSelectSession(s)}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="ctrl">
        <button className="btn primary" id="go" onClick={props.onTogglePlay}>
          {goLabel}
        </button>
        <button className="btn" id="rst" onClick={props.onReset}>
          ↺ Reiniciar
        </button>
        <button
          className="btn soft"
          id="ff"
          title="Simular a sessão inteira de uma vez"
          onClick={props.onSimulateAll}
        >
          ⏭ Simular tudo
        </button>
        {S.type === "practice" && (
          <button
            className="btn"
            id="cfgPractice"
            title="Configurar duração, voltas, clima e temperaturas do treino"
            onClick={props.onOpenPracticeConfig}
          >
            ⚙ Configurar treino
          </button>
        )}
        {(S.type === "practice" || S.type === "race") && (
          <button
            className="btn"
            id="posPanel"
            title="Mover pilotos de posição sem reiniciar a sessão"
            onClick={props.onOpenPositions}
          >
            ⇅ Posições
          </button>
        )}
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
        <label className="chk">
          <input
            type="checkbox"
            id="lbl"
            checked={uiFlags.showNames}
            onChange={(e) => {
              uiFlags.showNames = e.target.checked;
              draw();
              emitSim();
            }}
          />
          nomes
        </label>
        <label className="chk">
          <input
            type="checkbox"
            id="sec"
            checked={uiFlags.showSectors}
            onChange={(e) => {
              uiFlags.showSectors = e.target.checked;
              draw();
              emitSim();
            }}
          />
          setores
        </label>
      </div>
    </>
  );
}
