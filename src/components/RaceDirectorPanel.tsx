import { useSimTick } from "../hooks/useSimTick";
import { S } from "../simulation/engine";
import {
  endNeutralisation,
  events,
  startSafetyCar,
  startVSC,
} from "../simulation/events";
import { emitSim } from "../simulation/simBus";
import { weather, WEATHER } from "../simulation/weather";
import type { WeatherCond } from "../types";
import { draw } from "../ui/canvas-renderer";

export function RaceDirectorPanel() {
  useSimTick();

  const setWeather = (cond: WeatherCond) => {
    weather.cond = cond;
    weather.timeInCond = 0;
    emitSim();
    draw();
  };

  const setNeutralisation = (flag: "GREEN" | "VSC" | "SC" | "RED") => {
    if (flag === "GREEN") endNeutralisation();
    if (flag === "VSC") startVSC("Virtual Safety Car acionado pela direção", 2);
    if (flag === "SC") startSafetyCar("Safety Car acionado pela direção", 3);
    if (flag === "RED") {
      endNeutralisation();
      S.running = false;
    }
    emitSim();
  };

  const triggerDnf = () => {
    const running = S.cars.filter((c) => !c.retired && !c.fin);
    if (!running.length) return;
    const target = running[Math.floor(running.length * 0.7)] ?? running[0];
    target.retired = true;
    target.dnfLap = Math.floor(target.p);
    emitSim();
    draw();
  };

  const reason = events.reason
    ? events.reason
    : S.running
      ? "Sessão em curso"
      : "Sessão pausada";

  return (
    <aside className="race-director" aria-label="Direção de prova e clima">
      <section className="director-card">
        <div className="director-head">
          <h2>Clima e pista</h2>
          <span>{WEATHER[weather.cond].label}</span>
        </div>
        <div className="weather-grid">
          {(["seco", "nublado", "chuva"] as WeatherCond[]).map((cond) => (
            <button
              type="button"
              key={cond}
              className={`director-btn${weather.cond === cond ? " active" : ""}`}
              onClick={() => setWeather(cond)}
            >
              {WEATHER[cond].icon} {WEATHER[cond].label}
            </button>
          ))}
        </div>
      </section>

      <section className="director-card">
        <div className="director-head">
          <h2>Direção de prova</h2>
          <span>{reason}</span>
        </div>
        <div className="flag-grid">
          <button
            type="button"
            className="flag-btn green"
            onClick={() => setNeutralisation("GREEN")}
          >
            Bandeira verde
          </button>
          <button
            type="button"
            className="flag-btn yellow"
            onClick={() => setNeutralisation("VSC")}
          >
            Virtual SC
          </button>
          <button
            type="button"
            className="flag-btn yellow"
            onClick={() => setNeutralisation("SC")}
          >
            Safety Car
          </button>
          <button
            type="button"
            className="flag-btn red"
            onClick={() => setNeutralisation("RED")}
          >
            Bandeira vermelha
          </button>
        </div>
        <button type="button" className="dnf-btn" onClick={triggerDnf}>
          Simular abandono
        </button>
      </section>

      <section className="director-card event-card">
        <div className="director-head">
          <h2>Eventos da sessão</h2>
          <span>Tempo real</span>
        </div>
        <ul className="event-feed">
          {events.reason ? (
            <li>
              <span>{events.sc ? "SC" : events.vsc ? "VSC" : "CORRIDA"}</span>
              {events.reason}
            </li>
          ) : (
            <li>
              <span>LIVE</span>
              {S.running ? "Sessão em andamento" : "Aguardando início"}
            </li>
          )}
          {S.ended && (
            <li>
              <span>FIM</span>Classificação encerrada
            </li>
          )}
        </ul>
      </section>
    </aside>
  );
}
