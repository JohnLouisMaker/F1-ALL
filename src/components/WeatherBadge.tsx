import { useSimTick } from "../hooks/useSimTick";
import { weatherLabel } from "../simulation/weather";

/** Selo de clima sobre a pista (seco / nublado / chuva). */
export function WeatherBadge() {
  useSimTick();
  return <span className="badge" id="wxBadge">{weatherLabel()}</span>;
}
