import { PTS } from "../data/teams";
import { useSimTick } from "../hooks/useSimTick";
import { resultsTitle } from "../simulation/derived";
import { S, fmtTime, order } from "../simulation/engine";
import { TeamAvatar } from "./TeamLogoEditor";

/** Classificação final com pontos (só aparece quando a sessão termina). */
export function Results() {
  useSimTick();

  if (!S.ended) return null;

  const o = order();
  const carByKey = new Map(S.cars.map((c) => [`${c.ti}-${c.di}`, c]));
  const isRace = S.type === "race";
  const ptsTable =
    S.session === "Sprint"
      ? PTS.sprint
      : S.session === "Corrida"
        ? PTS.race
        : null;

  return (
    <section className="card results" id="resCard">
      <h2 id="resTitle">{resultsTitle()}</h2>
      <div className="res-grid" id="resList">
        {o.slice(0, 22).map((c, i) => {
          const p =
            ptsTable && i < ptsTable.length && !c.retired && isRace
              ? ptsTable[i]
              : 0;
          return (
            <div
              className={`res-row${i === 0 ? " win" : ""}`}
              key={`${c.ti}-${c.di}`}
            >
              <span className="p">{i + 1}</span>
              {c.logo ? (
                <TeamAvatar
                  logo={c.logo}
                  color={c.col}
                  size={30}
                  className="res-logo"
                />
              ) : (
                <span
                  className="dot"
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: "50%",
                    background: c.col,
                    flex: "none",
                  }}
                ></span>
              )}
              <span className="c">{c.code}</span>
              <span className="n">{c.team}</span>
              <span className="pts">
                {c.retired ? "DNF" : p ? `+${p} pts` : ""}
              </span>
            </div>
          );
        })}
      </div>
      {S.type === "qualy" &&
        S.qualyStages.map((stage) => (
          <details className="qualy-stage" key={stage.stage}>
            <summary>Q{stage.stage} — tempos e classificação</summary>
            <div className="qualy-stage-grid">
              {stage.order.map((key, i) => {
                const car = carByKey.get(key);
                if (!car) return null;
                return (
                  <div className="qualy-stage-row" key={key}>
                    <span>{i + 1}</span>
                    <strong>{car.code}</strong>
                    <span>{fmtTime(stage.times[key])}</span>
                  </div>
                );
              })}
            </div>
          </details>
        ))}
    </section>
  );
}
