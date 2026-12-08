import { useEffect, useRef, useState } from "react";
import { SES_META } from "../data/teams";
import { useSimTick } from "../hooks/useSimTick";
import { fastestLapText } from "../simulation/derived";
import { S, mins } from "../simulation/engine";
import {
  bindCanvas,
  draw,
  panBy,
  resizeCanvas,
  resetView,
  setZoom,
  subscribeView,
  uiFlags,
  zoomBy,
} from "../ui/canvas-renderer";
import { WeatherBadge } from "./WeatherBadge";

interface TrackCanvasProps {
  cleanMode: boolean;
  onToggleClean: () => void;
}

/** Pista em canvas + selos (pista, sessão, clima, relógio). O desenho é
 * imperativo (canvas-renderer); os selos são React e atualizam a cada tick.
 * A pista aceita roda do mouse para zoom e arrastar para mover. */
export function TrackCanvas({ cleanMode, onToggleClean }: TrackCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [zoomPct, setZoomPct] = useState(100);
  const [moved, setMoved] = useState(false);
  useSimTick();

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

  // Zoom pela roda do mouse, arrastar para mover, pinch no toque.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const local = (e: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e);
      zoomBy(Math.exp(-e.deltaY * 0.0016), p);
    };

    const pointers = new Map<number, { x: number; y: number }>();
    let prevDist = 0;
    let prevMid = { x: 0, y: 0 };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, local(e));
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        prevDist = Math.hypot(a.x - b.x, a.y - b.y);
        prevMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      }
      el.classList.add("dragging");
    };

    const onMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      const p = local(e);
      const prev = pointers.get(e.pointerId)!;
      pointers.set(e.pointerId, p);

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
      pointers.delete(e.pointerId);
      if (pointers.size < 2) prevDist = 0;
      if (pointers.size === 0) el.classList.remove("dragging");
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
    <div className="cwrap">
      <canvas
        id="cv"
        ref={ref}
        onDoubleClick={() => resetView()}
        title="Roda do mouse: zoom · Arraste: mover · Duplo clique: ajustar"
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
            onClick={() => zoomBy(1 / 1.25)}
          >
            −
          </button>
          <input
            aria-label="Zoom da pista"
            type="range"
            min="25"
            max="800"
            value={zoomPct}
            onChange={(e) => setZoom(+e.target.value / 100)}
          />
          <button
            type="button"
            aria-label="Aumentar zoom"
            title="Aumentar zoom"
            onClick={() => zoomBy(1.25)}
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
        <span>🖱 arraste para mover · roda para zoom · F: só pista</span>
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

