import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as RPointerEvent,
} from "react";
import { useSimTick } from "../hooks/useSimTick";
import { countText } from "../simulation/derived";
import { S, fmtGap, fmtTime, order } from "../simulation/engine";
import { carKey, movableCars, moveCarToPosition } from "../simulation/positions";
import { emitSim } from "../simulation/simBus";
import type { Car } from "../types";
import { TeamAvatar } from "./TeamLogoEditor";

type DifMode = "leader" | "ahead";

interface TimingTowerProps {
  editMode: boolean;
  onSelect: (key: string) => void;
  /** Ordem no início da sessão (chaves "ti-di"), vinda do App: é a
   *  referência das setas de ganho/perda. O App a fixa em cada reset,
   *  então sobrevive a idas à página de equipes e a edições manuais. */
  startOrder: string[];
  /** Atualiza a referência quando a ordem é editada antes da largada. */
  onPreStartOrderChange?: (keys: string[]) => void;
  /** Piloto selecionado (chave "ti-di")): destaca a linha na torre. */
  selectedKey?: string | null;
}

/** Torre de tempos ao vivo: posição, piloto, pneu, diferença e melhor volta.
 *  Com o modo de edição ligado, as linhas podem ser arrastadas para cima
 *  ou para baixo para mudar a posição do piloto (treino livre e corrida).
 *  O cabeçalho "Dif." alterna entre diferença para o líder e diferença
 *  para o piloto imediatamente à frente. */
export function TimingTower({
  editMode,
  onSelect,
  startOrder,
  onPreStartOrderChange,
  selectedKey,
}: TimingTowerProps) {
  useSimTick();
  const [difMode, setDifMode] = useState<DifMode>("leader");
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [dragDy, setDragDy] = useState(0);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const towerRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef(new Map<string, HTMLDivElement>());
  const previousRowTops = useRef(new Map<string, number>());
  const rowAnimations = useRef(new Map<string, Animation>());
  const dragRef = useRef<{
    key: string;
    car: Car;
    startY: number;
    moved: boolean;
  } | null>(null);
  // Clique depois de um arraste não pode selecionar outro piloto: o
  // clique dispara na linha sob o ponteiro ao soltar, não na arrastada.
  const suppressClickRef = useRef(false);

  const o = order();
  // Posição no início da sessão (grid na corrida, ordem do reset no
  // treino/qualy), a partir do snapshot que o App fixa em cada reset.
  const startPosOf = (key: string): number => {
    const idx = startOrder.indexOf(key);
    return idx < 0 ? 0 : idx + 1;
  };
  const isRace = S.type === "race";
  const editable = editMode && (S.type === "practice" || S.type === "race");
  const movableKeys = new Set(movableCars().map(carKey));
  const bestAll = S.cars.reduce<number | null>(
    (m, c) => (c.best != null && (m == null || c.best < m) ? c.best : m),
    null,
  );
  const leader = o[0];

  // FLIP: conserva a posição anterior de cada piloto e anima a diferença
  // quando a ordem muda, fazendo o nome subir/descer com a linha inteira.
  useLayoutEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const nextTops = new Map<string, number>();

    for (const [key, row] of rowRefs.current) {
      const top = row.getBoundingClientRect().top;
      nextTops.set(key, top);
      const previousTop = previousRowTops.current.get(key);
      const deltaY = previousTop == null ? 0 : previousTop - top;

      rowAnimations.current.get(key)?.cancel();
      if (!reducedMotion && Math.abs(deltaY) > 1 && !row.classList.contains("dragging")) {
        rowAnimations.current.set(
          key,
          row.animate(
            [
              { transform: `translateY(${deltaY}px)` },
              { transform: "translateY(0)" },
            ],
            {
              duration: 420,
              easing: "cubic-bezier(.22, .8, .25, 1)",
              fill: "none",
            },
          ),
        );
      }
    }

    previousRowTops.current = nextTops;
  });

  // Linhas que podem receber a linha de inserção: móveis, sem a arrastada.
  const remainingKeys = o
    .filter((c) => movableKeys.has(carKey(c)) && carKey(c) !== dragKey)
    .map(carKey);

  /** Índice de inserção (0..n) entre as linhas móveis restantes, a partir
   *  da posição Y do ponteiro. */
  const dropIndexAt = (clientY: number, key: string): number => {
    const rows = [
      ...(towerRef.current?.querySelectorAll<HTMLElement>(".trow") ?? []),
    ];
    const rest = rows.filter(
      (el) => el.dataset.key !== key && el.dataset.movable === "1",
    );
    let k = rest.length;
    for (let i = 0; i < rest.length; i++) {
      const r = rest[i].getBoundingClientRect();
      if (clientY < r.top + r.height / 2) {
        k = i;
        break;
      }
    }
    return k;
  };

  const startDrag = (e: RPointerEvent<HTMLDivElement>, car: Car) => {
    if (!editable) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (!movableKeys.has(carKey(car))) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      key: carKey(car),
      car,
      startY: e.clientY,
      moved: false,
    };
    setDragKey(carKey(car));
    setDragDy(0);
    setDropIndex(null);
  };

  const moveDrag = (e: RPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    if (Math.abs(e.clientY - d.startY) > 4) d.moved = true;
    setDragDy(e.clientY - d.startY);
    setDropIndex(dropIndexAt(e.clientY, d.key));
  };

  const endDrag = (e: RPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    setDragKey(null);
    setDragDy(0);
    setDropIndex(null);
    // Clique sem arrastar não reordena: a seleção vai pelo onClick.
    if (!d.moved) return;
    suppressClickRef.current = true;
    const k = dropIndexAt(e.clientY, d.key);
    moveCarToPosition(d.car, k + 1);
    // A edição no grid faz parte da largada, não é um ganho/perda de corrida.
    if (S.type === "race" && !S.running && S.clock === 0) {
      onPreStartOrderChange?.(order().map(carKey));
    }
    emitSim();
  };

  const cancelDrag = () => {
    dragRef.current = null;
    setDragKey(null);
    setDragDy(0);
    setDropIndex(null);
  };

  /** Diferença em voltas/segundos entre dois carros na corrida. */
  const raceGap = (ahead: Car, behind: Car): string => {
    const diff = ahead.p - behind.p;
    if (diff >= 1) return "+" + Math.floor(diff) + "v";
    return "+" + (diff * behind.lt).toFixed(1) + "s";
  };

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
        <span>
          <button
            type="button"
            className={`dif-toggle${difMode === "ahead" ? " on" : ""}`}
            title={
              difMode === "leader"
                ? "Diferença para o líder — clique para ver a diferença para o piloto imediatamente à frente"
                : "Diferença para o piloto imediatamente à frente — clique para ver a diferença para o líder"
            }
            onClick={() =>
              setDifMode((m) => (m === "leader" ? "ahead" : "leader"))
            }
          >
            Dif.{difMode === "ahead" ? " ↑" : ""}
          </button>
        </span>
        <span>Melhor</span>
        <span className="thead-delta" title="Ganhou/perdeu desde a largada">
          Δ
        </span>
      </div>
      <div
        className={`tower${editable ? " editing" : ""}`}
        id="tower"
        ref={towerRef}
      >
        {o.map((c, i) => {
          const pos = i + 1;
          const key = carKey(c);
          const movable = movableKeys.has(key);
          const isDragged = dragKey === key;
          const isDropBefore =
            dropIndex != null && remainingKeys[dropIndex] === key;
          const isDropAfter =
            dropIndex != null &&
            dropIndex >= remainingKeys.length &&
            remainingKeys.length > 0 &&
            remainingKeys[remainingKeys.length - 1] === key;
          let gapTxt = "";
          let cls = "";
          if (isRace) {
            const above = i > 0 ? o[i - 1] : null;
            if (c.retired) {
              gapTxt = "DNF";
              cls = "out";
            } else if (c.fin) {
              if (pos === 1) gapTxt = "Vencedor";
              else if (difMode === "ahead" && above?.fin)
                gapTxt = fmtGap(
                  (c.finishTime ?? 0) - (above.finishTime ?? 0),
                );
              else
                gapTxt = fmtGap(
                  (c.finishTime ?? 0) -
                    (leader.fin ? (leader.finishTime ?? 0) : 0),
                );
            } else if (leader && !leader.retired) {
              if (pos === 1) gapTxt = "Líder";
              else if (difMode === "ahead" && above && !above.retired)
                gapTxt = raceGap(above, c);
              else {
                const diff = leader.p - c.p;
                if (diff >= 1) gapTxt = "+" + Math.floor(diff) + "v";
                else gapTxt = "+" + (diff * c.lt).toFixed(1) + "s";
              }
            }
          } else {
            const above = i > 0 ? o[i - 1] : null;
            if (c.retired) {
              // Abandono (DNF manual): fora da classificação ativa.
              gapTxt = "DNF";
              cls = "out";
            } else if (c.best == null) {
              gapTxt = "—";
              cls = "out";
            } else if (pos === 1)
              gapTxt = S.session === "Qualy" ? "Pole" : "Líder";
            else if (difMode === "ahead") {
              // Contra o carro acima: se ele for mais lento, a diferença
              // aparece com sinal (piloto mais rápido que o da frente).
              if (above?.best == null) gapTxt = "—";
              else {
                const d = c.best - above.best;
                gapTxt = (d >= 0 ? "+" : "") + d.toFixed(3);
              }
            } else {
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
          // Ganho/perda desde o início da sessão (positivo = ganhou).
          // Antes da largada (corrida fresca, sem o semáforo apagado) a
          // classificação ainda é o grid: mexer no alinhamento não é
          // ganhar nem perder posição, então o delta fica zerado até o
          // start de verdade.
          const raceNotStarted =
            isRace && !S.running && S.clock === 0 && !S.ended;
          const startPos = startPosOf(key);
          const delta =
            raceNotStarted || startPos <= 0 ? 0 : startPos - pos;
          const rowStyle: CSSProperties | undefined = isDragged
            ? { transform: `translateY(${dragDy}px)` }
            : undefined;
          return (
            <div
              className={`trow${i === 0 ? " lead" : ""}${editable && movable ? " editable" : ""}${isDragged ? " dragging" : ""}${isDropBefore ? " drop-before" : ""}${isDropAfter ? " drop-after" : ""}${selectedKey === key ? " selected" : ""}${c.retired ? " retired" : ""}`}
              key={key}
              ref={(row) => {
                if (row) rowRefs.current.set(key, row);
                else rowRefs.current.delete(key);
              }}
              data-key={key}
              data-movable={movable ? "1" : "0"}
              style={rowStyle}
              title={`Clique para ver os detalhes de ${c.name}`}
              onPointerDown={(e) => startDrag(e, c)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={cancelDrag}
              onClick={() => {
                if (suppressClickRef.current) {
                  suppressClickRef.current = false;
                  return;
                }
                onSelect(key);
              }}
            >
              <span className="tpos">{pos}</span>
              {c.logo ? (
                <TeamAvatar
                  logo={c.logo}
                  color={c.col}
                  size={20}
                  className="tlogo"
                />
              ) : (
                <span className="tbar2" style={{ background: c.col }}></span>
              )}
              <span className="tdrv">
                <span className="tdrv-line">
                  <b>{c.code}</b>
                  {!isRace && !c.retired && c.pr?.pit === "in" && (
                    <span className="pit-tag">BOXES</span>
                  )}
                </span>
                <span className="tdrv-name">
                  {c.name} <em>· {c.team}</em>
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
              <span
                key={`${key}-${delta}`}
                className={`tdelta${delta > 0 ? " up" : delta < 0 ? " down" : ""}`}
                title={
                  delta > 0
                    ? `Ganhou ${delta} posição(ões) desde a largada`
                    : delta < 0
                      ? `Perdeu ${-delta} posição(ões) desde a largada`
                      : "Mesma posição da largada"
                }
              >
                {delta > 0 ? `↑${delta}` : delta < 0 ? `↓${-delta}` : "—"}
              </span>
              <span className="tsmall"></span>
            </div>
          );
        })}
      </div>
    </>
  );
}
