import { useEffect, useRef } from "react";
import { S } from "../simulation/engine";
import { SES_META } from "../data/teams";
import { bindCanvas, resizeCanvas } from "../ui/canvas-renderer";
import { useSimTick } from "../hooks/useSimTick";
import { clockLabel, clockText, fastestLapText } from "../simulation/derived";
import { WeatherBadge } from "./WeatherBadge";

/** Pista em canvas + selos (pista, sessão, clima, relógio). O desenho é
 * imperativo (canvas-renderer); os selos são React e atualizam a cada tick. */
export function TrackCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useSimTick();

  useEffect(() => {
    bindCanvas(ref.current);
    resizeCanvas();
    const onResize = () => resizeCanvas();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      bindCanvas(null);
    };
  }, []);

  const meta = SES_META[S.session];
  return (
    <div className="cwrap">
      <canvas id="cv" ref={ref}></canvas>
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
          <b id="clock">{clockText()}</b>
          <span id="clockLbl">{clockLabel()}</span>
        </div>
      </div>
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
