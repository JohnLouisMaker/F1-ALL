import { S, fmtTime } from "../simulation/engine";
import { SES_META } from "../data/teams";
import { useSimTick } from "../hooks/useSimTick";

/** Card "Dados da pista": extensão, voltas, distância e pole de referência. */
export function TrackFacts() {
  useSimTick();

  const t = S.track;
  const meta = SES_META[S.session];
  const laps = S.type === "race" ? S.laps : "—";

  return (
    <section className="card facts-card">
      <div className="th">
        <h2>Dados da pista</h2>
        <span className="cnt" id="sessName">
          {meta.short}
        </span>
      </div>
      <div className="facts">
        <div className="fact">
          <span>Extensão</span>
          <b id="fLen">{(t.length / 1000).toFixed(3).replace(".", ",") + " km"}</b>
        </div>
        <div className="fact">
          <span>Voltas</span>
          <b id="fLaps">{laps}</b>
        </div>
        <div className="fact">
          <span>Distância</span>
          <b id="fDist">{S.type === "race" ? (t.length * S.laps / 1000).toFixed(0) + " km" : "—"}</b>
        </div>
        <div className="fact">
          <span>Pole de referência</span>
          <b id="fPole">{fmtTime(t.pole)}</b>
        </div>
      </div>
      <div className="legend">
        <span>S = macio</span>
        <span>M = médio</span>
        <span>H = duro</span>
        <span>▮ setores</span>
        <span>▦ largada</span>
      </div>
    </section>
  );
}
