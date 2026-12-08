import { useSimTick } from "../hooks/useSimTick";
import { weatherLabel, weatherTemps } from "../simulation/weather";

/** Selo de clima sobre a pista (condição + temperaturas do ar e da pista). */
export function WeatherBadge() {
  useSimTick();
  const t = weatherTemps();
  return (
    <span
      className="badge"
      id="wxBadge"
      title={`Ar ${Math.round(t.air)}°C · Pista ${Math.round(t.track)}°C`}
    >
      {weatherLabel()} · {Math.round(t.air)}°/{Math.round(t.track)}°
    </span>
  );
}
