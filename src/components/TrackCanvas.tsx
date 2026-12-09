import { useEffect, useRef, useState } from "react";
import { SES_META } from "../data/teams";
import { useSimTick } from "../hooks/useSimTick";
import { fastestLapText } from "../simulation/derived";
import { S, clamp, mins, order } from "../simulation/engine";
import {
  carKey,
  dragCarToTrackFraction,
  isCarOnTrack,
  moveCarToPosition,
  moveCarToTrackRank,
  trackRank,
} from "../simulation/positions";
import { emitSim } from "../simulation/simBus";
import type { Car } from "../types";
import {
  bindCanvas,
  draw,
  hitCar,
  nearestFraction,
  panBy,
  resizeCanvas,
  resetView,
  setZoomSmooth,
  subscribeView,
  uiFlags,
  zoomBy,
  zoomBySmooth,
} from "../ui/canvas-renderer";
import { WeatherBadge } from "./WeatherBadge";
import { DriverControlPanel } from "./DriverControlPanel";

interface TrackCanvasProps {
  cleanMode: boolean;
  onToggleClean: () => void;
  /** Modo de edição do mapa (pausa a simulação): selecionar carro e
   *  informar a posição digitada. */
  mapEdit: boolean;
  onToggleMapEdit: () => void;
  /** Piloto selecionado (chave "ti-di"), compartilhado com a torre e
   *  com o card de detalhe — vem do App, não é estado local. */
  selectedKey: string | null;
  onSelect: (key: string | null) => void;
  /** Semáforo de largada (0 = apagado, 1–5 = luzes acesas), do App. */
  lights: number;
}

/** Pista em canvas + selos (pista, sessão, clima, relógio). O desenho é
 * imperativo (canvas-renderer); os selos são React e atualizam a cada tick.
 * A pista aceita roda do mouse para zoom (suave) e arrastar para mover. */
export function TrackCanvas({
  cleanMode,
  onToggleClean,
  mapEdit,
  onToggleMapEdit,
  selectedKey,
  onSelect,
  lights,
}: TrackCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [zoomPct, setZoomPct] = useState(100);
  const [moved, setMoved] = useState(false);
  // Instante do fim do último arrastar de carro: dois arrastes rápidos
  // não podem ser confundidos com duplo clique (que reseta a vista).
  const carDragEndedAtRef = useRef(0);
  // Espelho do modo de edição para os handlers de gesto (efeito sem deps).
  const mapEditRef = useRef(mapEdit);
  mapEditRef.current = mapEdit;
  // Posições digitadas na faixa de edição (sincronizadas ao selecionar).
  const [trackPos, setTrackPos] = useState("");
  const [classPos, setClassPos] = useState("");
  const [driverConfigKey, setDriverConfigKey] = useState<string | null>(null);
  const driverConfigCar = driverConfigKey ? (S.cars.find(c => carKey(c) === driverConfigKey) ?? null) : null;
  useSimTick();

  const selectedCar = selectedKey
    ? (S.cars.find((c) => `${c.ti}-${c.di}` === selectedKey) ?? null)
    : null;
  const selectable = selectedCar != null && isCarOnTrack(selectedCar);

  // Anel de destaque do carro selecionado (desenho imperativo).
  useEffect(() => {
    uiFlags.selectedKey = selectedKey;
    draw();
  }, [selectedKey]);

  // Ao selecionar, os campos já vêm com os ranks atuais do carro.
  useEffect(() => {
    const car = selectedKey
      ? (S.cars.find((c) => `${c.ti}-${c.di}` === selectedKey) ?? null)
      : null;
    if (car && isCarOnTrack(car)) {
      setTrackPos(String(trackRank(car)));
      setClassPos(
        String(order().findIndex((c) => c === car) + 1),
      );
    } else {
      setTrackPos("");
      setClassPos("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKey]);

  /** Aplica as posições digitadas (Enter ou botão Aplicar). Campo vazio
   *  ou inválido é ignorado; o outro campo continua valendo. */
  const applyPositions = () => {
    if (!selectedCar || !selectable) return;
    const n = S.cars.length;
    const tp = parseInt(trackPos, 10);
    if (!Number.isNaN(tp)) {
      // Posição física na pista: na corrida é a própria classificação;
      // no treino move só o p (a classificação não muda).
      moveCarToTrackRank(selectedCar, clamp(tp, 1, n));
    }
    if (S.type === "practice") {
      const cp = parseInt(classPos, 10);
      if (!Number.isNaN(cp)) {
        // Posição na classificação: só a ordem exibida (o p não muda).
        moveCarToPosition(selectedCar, clamp(cp, 1, n));
      }
    }
    draw();
    emitSim();
    setTrackPos(String(trackRank(selectedCar)));
    if (S.type === "practice") {
      setClassPos(
        String(order().findIndex((c) => c === selectedCar) + 1),
      );
    }
  };

  useEffect(() => {
    const el = ref.current;
    bindCanvas(el);
    resizeCanvas();
    const onResize = () => resizeCanvas();
    window.addEventListener("resize", onResize);

    subscribeView((v) => {
      setZoomPct(Math.round(v.zoom * 100));
      setMoved(v.panned);
    });
    setZoomPct(Math.round(uiFlags.zoom * 100));

    return () => {
      window.removeEventListener("resize", onResize);
      subscribeView(null);
      bindCanvas(null);
    };
  }, []);

  // Volta ao enquadramento ao trocar de pista.
  useEffect(() => {
    resetView();
  }, [S.track.name]);

  // Ao entrar/sair do modo limpo o tamanho do canvas muda: reenquadrar.
  useEffect(() => {
    const raf = requestAnimationFrame(() => resizeCanvas());
    return () => cancelAnimationFrame(raf);
  }, [cleanMode]);

  // Zoom pela roda do mouse, arrastar para mover, pinch no toque, e
  // arrastar a bolinha de um carro para mudar sua posição na pista
  // (treino livre e corrida). O gesto de carro nunca dispara o pan.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const local = (e: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    // Arrastar carros só vale em treino livre e corrida.
    const carDraggable = () =>
      S.type === "practice" || S.type === "race";

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // Durante o arrastar de um carro, a roda não muda o zoom.
      if (dragCar) return;
      const p = local(e);
      zoomBySmooth(Math.exp(-e.deltaY * 0.0016), p);
    };

    const pointers = new Map<number, { x: number; y: number }>();
    let prevDist = 0;
    let prevMid = { x: 0, y: 0 };
    let dragCar: Car | null = null;
    let downPos: { x: number; y: number } | null = null;

    const endCarDrag = () => {
      if (!dragCar) return;
      dragCar = null;
      carDragEndedAtRef.current = Date.now();
      el.classList.remove("dragging-car");
      el.style.cursor = "";
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, local(e));
      if (pointers.size === 1) {
        downPos = pointers.get(e.pointerId)!;
        if (carDraggable()) {
          const p = pointers.get(e.pointerId)!;
          const hit = hitCar(p.x, p.y);
          if (hit) {
            dragCar = hit;
            setDriverConfigKey(carKey(hit));
            // No modo de edição do mapa, clicar na bolinha seleciona
            // o carro (além de começar o arrastar).
            if (mapEditRef.current) onSelect(carKey(hit));
            el.classList.add("dragging-car");
            el.classList.add("dragging");
            el.style.cursor = "grabbing";
            return;
          }
        }
      }
      if (pointers.size === 2) {
        // Pinch cancela o arrastar de carro e vira zoom.
        downPos = null;
        endCarDrag();
        const [a, b] = [...pointers.values()];
        prevDist = Math.hypot(a.x - b.x, a.y - b.y);
        prevMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      }
      el.classList.add("dragging");
    };

    const onMove = (e: PointerEvent) => {
      const p = local(e);
      if (!pointers.has(e.pointerId)) {
        // Hover sem botão: cursor de "pegar" sobre um carro arrastável.
        if (carDraggable()) {
          el.style.cursor = hitCar(p.x, p.y) ? "grab" : "";
        }
        return;
      }
      const prev = pointers.get(e.pointerId)!;
      pointers.set(e.pointerId, p);

      if (dragCar && pointers.size === 1) {
        // A bolinha acompanha o dedo, grudada no traçado; a torre
        // reordena em tempo real via emitSim().
        dragCarToTrackFraction(dragCar, nearestFraction(p.x, p.y));
        draw();
        emitSim();
        return;
      }
      if (pointers.size === 1) {
        panBy(p.x - prev.x, p.y - prev.y);
        return;
      }
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (prevDist > 0) zoomBy(dist / prevDist, mid);
        panBy(mid.x - prevMid.x, mid.y - prevMid.y);
        prevDist = dist;
        prevMid = mid;
      }
    };

    const onUp = (e: PointerEvent) => {
      const p = local(e);
      pointers.delete(e.pointerId);
      if (pointers.size < 2) prevDist = 0;
      if (pointers.size === 0) {
        // Toque sem arrastar (< 5 px): clique, não pan nem arraste.
        // Numa bolinha, seleciona o carro (dentro e fora do modo de
        // edição do mapa); numa área vazia, no modo de edição,
        // desseleciona. Fora do modo, o vazio é só pan e não limpa
        // a seleção — para fechar, usa o X do card de detalhe.
        if (downPos && Math.hypot(p.x - downPos.x, p.y - downPos.y) < 5) {
          const hit = hitCar(p.x, p.y);
          if (hit) onSelect(carKey(hit));
          else if (mapEditRef.current) onSelect(null);
        }
        downPos = null;
        endCarDrag();
        el.classList.remove("dragging");
      }
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
    };
  }, []);

  const meta = SES_META[S.session];
  return (
    <div className="cwrap" style={{position:"relative"}}>
      {driverConfigCar && <DriverControlPanel car={driverConfigCar} onClose={() => setDriverConfigKey(null)} />}
      {lights > 0 && (
        <div className="start-lights" aria-label="Semáforo de largada">
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className={`sl-light${i < lights ? " on" : ""}`}
            />
          ))}
        </div>
      )}
      <canvas
        id="cv"
        ref={ref}
        onDoubleClick={() => {
          // Dois arrastes rápidos de carro não podem resetar a vista.
          if (Date.now() - carDragEndedAtRef.current < 600) return;
          resetView();
        }}
        title="Clique numa bolinha para configurar o piloto · Arraste para mover · Roda para zoom · Duplo clique: ajustar"
      ></canvas>
      <div className="ov ovtl">
        <span className="badge">
          <span className="f" id="flag">
            {S.track.flag}
          </span>
          <span id="tn">{S.track.name}</span>
        </span>
        <span className="badge" id="sessBadge">
          {meta.badge}
        </span>
        <WeatherBadge />
      </div>
      <div className="ov ovtr">
        <div className="clock">
          <b id="clock">{mins(Math.max(0, S.clock))}</b>
          <span id="clockLbl">decorrido</span>
        </div>
      </div>
      {mapEdit && (
        <div className="map-edit-strip">
          <span className="mes-car">
            {selectedCar && selectable
              ? `${selectedCar.code} · ${selectedCar.team}`
              : "Selecione um carro na pista"}
          </span>
          <label title="Posição na pista">
            Pista
            <input
              type="number"
              min={1}
              max={22}
              value={trackPos}
              disabled={!selectable}
              onChange={(e) => setTrackPos(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") applyPositions();
              }}
              aria-label="Posição na pista"
            />
          </label>
          {S.type === "practice" && (
            <label title="Posição na classificação">
              Classif.
              <input
                type="number"
                min={1}
                max={22}
                value={classPos}
                disabled={!selectable}
                onChange={(e) => setClassPos(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") applyPositions();
                }}
                aria-label="Posição na classificação"
              />
            </label>
          )}
          <button
            type="button"
            onClick={applyPositions}
            disabled={!selectable}
            title="Aplicar as posições digitadas"
          >
            Aplicar
          </button>
          <button
            type="button"
            className="mes-done"
            onClick={onToggleMapEdit}
            title="Sair do modo de edição do mapa"
          >
            ✓ Concluir
          </button>
        </div>
      )}
      <div className="track-options">
        <div className="opt-group">
          <button
            type="button"
            className={uiFlags.showNames ? "active" : ""}
            onClick={() => {
              uiFlags.showNames = !uiFlags.showNames;
              draw();
            }}
          >
            Nomes
          </button>
          <button
            type="button"
            className={uiFlags.showSectors ? "active" : ""}
            onClick={() => {
              uiFlags.showSectors = !uiFlags.showSectors;
              draw();
            }}
          >
            Setores
          </button>
        </div>
        <div className="opt-group opt-zoom">
          <button
            type="button"
            aria-label="Diminuir zoom"
            title="Diminuir zoom"
            onClick={() => zoomBySmooth(1 / 1.25)}
          >
            −
          </button>
          <input
            aria-label="Zoom da pista"
            type="range"
            min="25"
            max="800"
            value={zoomPct}
            onChange={(e) => setZoomSmooth(+e.target.value / 100)}
          />
          <button
            type="button"
            aria-label="Aumentar zoom"
            title="Aumentar zoom"
            onClick={() => zoomBySmooth(1.25)}
          >
            ＋
          </button>
          <span className="zoom-pct">{zoomPct}%</span>
          <button
            type="button"
            className={`reset-view${moved || zoomPct !== 100 ? " on" : ""}`}
            aria-label="Ajustar pista à tela"
            title="Ajustar pista à tela (duplo clique)"
            onClick={() => resetView()}
          >
            ⟲
          </button>
        </div>
        {(S.type === "practice" || S.type === "race") && (
          <div className="opt-group">
            <button
              type="button"
              className={mapEdit ? "active" : ""}
              title={
                mapEdit
                  ? "Sair do modo de edição do mapa (a sessão retoma se estava rodando)"
                  : "Editar no mapa: pausa a sessão para mover os carros"
              }
              onClick={onToggleMapEdit}
            >
              ✎ Editar
            </button>
          </div>
        )}
        <div className="opt-group">
          <button
            type="button"
            className={cleanMode ? "active" : ""}
            title="Só pista + HUD (tecla F)"
            onClick={onToggleClean}
          >
            ⛶ Só pista
          </button>
        </div>
      </div>
      <div className="view-hint">
        {mapEdit ? (
          <span>
            ✎ edição no mapa: simulação pausada · clique numa bolinha para
            selecionar · arraste para mover
          </span>
        ) : (
          <span>
            🖱 arraste para mover · roda para zoom · arraste uma bolinha para
            mover o carro · F: só pista
          </span>
        )}
      </div>
      {cleanMode && (
        <button
          type="button"
          className="clean-exit"
          title="Voltar à tela completa (F ou Esc)"
          onClick={onToggleClean}
        >
          ✕ Sair da tela limpa
        </button>
      )}
      <div className="ov ovbl">
        <span className="mini" id="miniL">
          {S.track.city} · {S.track.country}
        </span>
        <span className="mini" id="miniR">
          {fastestLapText()}
        </span>
      </div>
    </div>
  );
}
