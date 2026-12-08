import { useSimTick } from "../hooks/useSimTick";
import { countText } from "../simulation/derived";
import { S, fmtGap, fmtTime, order } from "../simulation/engine";
import { TeamAvatar } from "./TeamLogoEditor";

/** Torre de tempos ao vivo: posição, piloto, pneu, diferença e melhor volta. */
export function TimingTower() {
  useSimTick();

  const o = order();
  const isRace = S.type === "race";
  const bestAll = S.cars.reduce<number | null>(
    (m, c) => (c.best != null && (m == null || c.best < m) ? c.best : m),
    null,
  );
  const leader = o[0];

  return (
    <>
      <div className="th">
        <h2>Torre de tempos</h2>
        <span className="cnt" id="cnt">
          {countText()}
        </span>
      </div>
      <div className="tower-head">
        <span>P</span>
        <span></span>
        <span>Piloto</span>
        <span>Pneu</span>
        <span>Dif.</span>
        <span>Melhor</span>
      </div>
      <div className="tower" id="tower">
        {o.map((c, i) => {
          const pos = i + 1;
          let gapTxt = "";
          let cls = "";
          if (isRace) {
            if (c.retired) {
              gapTxt = "DNF";
              cls = "out";
            } else if (c.fin) {
              if (pos === 1) gapTxt = "Vencedor";
              else
                gapTxt = fmtGap(
                  (c.finishTime ?? 0) -
                    (leader.fin ? (leader.finishTime ?? 0) : 0),
                );
            } else if (leader && !leader.retired) {
              if (pos === 1) gapTxt = "Líder";
              else {
                const diff = leader.p - c.p;
                if (diff >= 1) gapTxt = "+" + Math.floor(diff) + "v";
                else gapTxt = "+" + (diff * c.lt).toFixed(1) + "s";
              }
            }
          } else {
            if (c.best == null) {
              gapTxt = "—";
              cls = "out";
            } else if (pos === 1)
              gapTxt = S.session === "Qualy" ? "Pole" : "Líder";
            else {
              // Com ordem manual ativa, o líder exibido pode não ser o
              // mais rápido: o gap é contra a melhor volta da sessão,
              // nunca negativo.
              const ref = S.manualOrder
                ? bestAll
                : (leader.best ?? c.best);
              gapTxt = "+" + (c.best - (ref ?? c.best)).toFixed(3);
            }
          }
          const bestCls = c.best != null && c.best === bestAll ? "purple" : "";
          return (
            <div
              className={`trow${i === 0 ? " lead" : ""}`}
              key={`${c.ti}-${c.di}`}
            >
              <span className="tpos">{pos}</span>
              {c.logo ? (
                <TeamAvatar
                  logo={c.logo}
                  color={c.col}
                  size={24}
                  className="tlogo"
                />
              ) : (
                <span className="tbar2" style={{ background: c.col }}></span>
              )}
              <span className="tdrv">
                <span className="tdrv-line">
                  <b>{c.code}</b>
                  {S.type === "practice" && c.pr?.pit === "in" && (
                    <span className="pit-tag">BOXES</span>
                  )}
                </span>
              </span>
              {isRace ? (
                <span className={`ttyre ${c.tyre}`} title="Composto">
                  {c.tyre}
                </span>
              ) : (
                <span></span>
              )}
              <span className={`tgap ${cls}`}>{gapTxt}</span>
              <span className={`tbest ${bestCls}`}>
                {c.best != null ? fmtTime(c.best) : "—"}
              </span>
              <span className="tsmall"></span>
            </div>
          );
        })}
      </div>
    </>
  );
}
