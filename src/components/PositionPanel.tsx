// Painel de gerenciamento de posições (treino livre e corrida): mover um
// piloto para outra posição ou trocar dois pilotos, sem reiniciar a sessão.
// - Corrida: mover muda o progresso do carro na pista (p/floor); o ritmo,
//   os tempos registrados e o sorteio não são tocados.
// - Treino: mover muda só a ordem exibida na torre (ordem manual); os
//   tempos de volta continuam sendo registrados normalmente.
import { useEffect, useRef, useState } from "react";
import { useSimTick } from "../hooks/useSimTick";
import { S, fmtTime, order } from "../simulation/engine";
import {
  carKey,
  clearManualOrder,
  hasManualOrder,
  movableCars,
  moveCarToPosition,
  swapCars,
} from "../simulation/positions";
import { emitSim } from "../simulation/simBus";
import type { Car } from "../types";
import { TeamAvatar } from "./TeamLogoEditor";

const clamp = (v: number, a: number, b: number): number =>
  Math.max(a, Math.min(b, v));

interface PosRowProps {
  car: Car;
  pos: number;
  total: number;
  movable: boolean;
  others: Car[];
}

/** Uma linha do painel: piloto, posição atual, nova posição e troca. */
function PosRow({ car, pos, total, movable, others }: PosRowProps) {
  const [target, setTarget] = useState(String(pos));
  const [swapWith, setSwapWith] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  // Acompanha a posição atual, mas nunca enquanto o usuário digita.
  useEffect(() => {
    if (document.activeElement !== inputRef.current) setTarget(String(pos));
  }, [pos]);

  const move = () => {
    const n = Number.parseInt(target, 10);
    if (!Number.isFinite(n)) {
      setTarget(String(pos));
      return;
    }
    moveCarToPosition(car, clamp(n, 1, total));
    emitSim();
  };

  const swap = () => {
    if (!swapWith) return;
    const other = S.cars.find((c) => carKey(c) === swapWith);
    if (!other) return;
    swapCars(car, other);
    setSwapWith("");
    emitSim();
  };

  const status =
    car.retired
      ? "DNF"
      : car.fin
        ? "Fim"
        : S.type === "practice" && car.pr?.pit === "in"
          ? "BOXES"
          : null;

  return (
    <div className={`pos-row${movable ? "" : " disabled"}`}>
      <span className="pos-num">{pos}</span>
      {car.logo ? (
        <TeamAvatar
          logo={car.logo}
          color={car.col}
          size={24}
          className="pos-logo"
        />
      ) : (
        <span className="tbar2" style={{ background: car.col }}></span>
      )}
      <span className="pos-id">
        <b>{car.code}</b>
        <i>{car.team}</i>
      </span>
      <span className="pos-best">
        {car.best != null ? fmtTime(car.best) : "—"}
      </span>
      {status && <span className="pos-tag">{status}</span>}
      <span className="pos-ctl">
        <input
          ref={inputRef}
          type="number"
          className="cfg-in pos-in"
          value={target}
          min={1}
          max={total}
          aria-label={`Nova posição de ${car.code}`}
          disabled={!movable}
          onChange={(e) => setTarget(e.target.value)}
          onBlur={() => {
            const n = Number.parseInt(target, 10);
            setTarget(
              String(Number.isFinite(n) ? clamp(n, 1, total) : pos),
            );
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter")
              (e.target as HTMLInputElement).blur();
          }}
        />
        <button
          className="pos-btn"
          disabled={!movable}
          title="Mover para a posição digitada"
          onClick={move}
        >
          Mover
        </button>
      </span>
      <span className="pos-ctl">
        <select
          className="pos-sel"
          value={swapWith}
          aria-label={`Trocar ${car.code} com`}
          disabled={!movable}
          onChange={(e) => setSwapWith(e.target.value)}
        >
          <option value="">Trocar com…</option>
          {others.map((o) => (
            <option key={carKey(o)} value={carKey(o)}>
              {o.code} · {o.team}
            </option>
          ))}
        </select>
        <button
          className="pos-btn"
          disabled={!movable || !swapWith}
          title="Trocar as posições dos dois pilotos"
          onClick={swap}
        >
          Trocar
        </button>
      </span>
    </div>
  );
}

interface PositionPanelProps {
  onClose: () => void;
}

export function PositionPanel(props: PositionPanelProps) {
  useSimTick();

  const o = order();
  const isRace = S.type === "race";
  const movable = movableCars();
  const movableKeys = new Set(movable.map(carKey));
  const manualActive = hasManualOrder();

  return (
    <div
      className="cfg-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Gerenciar posições"
      onClick={props.onClose}
    >
      <div className="cfg-dialog" onClick={(e) => e.stopPropagation()}>
        <header>
          <h3>
            Gerenciar posições
            <span>
              {isRace
                ? "Na corrida, mover muda o progresso do piloto na pista — ritmo e tempos não mudam."
                : "No treino, mover muda só a ordem exibida — os tempos de volta não mudam."}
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

        {manualActive && (
          <p className="cfg-note">
            Ordem manual ativa: a torre mostra a tua ordem até restaurar o
            natural ou reiniciar a sessão.
          </p>
        )}

        <div className="pos-list">
          {o.map((c, i) => (
            <PosRow
              key={carKey(c)}
              car={c}
              pos={i + 1}
              total={o.length}
              movable={movableKeys.has(carKey(c))}
              others={movable.filter((m) => m !== c)}
            />
          ))}
        </div>

        <div className="cfg-actions">
          {!isRace && (
            <button
              className="btn soft"
              disabled={!manualActive}
              title="Voltar à classificação por melhor volta"
              onClick={() => {
                clearManualOrder();
                emitSim();
              }}
            >
              Restaurar ordem natural
            </button>
          )}
          <span className="spacer"></span>
          <button className="btn" onClick={props.onClose}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
