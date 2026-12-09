import { useSimTick } from "../hooks/useSimTick";
import { weatherLabel } from "../simulation/weather";

/** Selo do estado manual da pista. */
export function WeatherBadge() {
  useSimTick();
  return (
    <span
      className="badge"
      id="wxBadge"
      title="Estado definido manualmente pelo controle"
    >
      {weatherLabel()}
    </span>
  );
}
