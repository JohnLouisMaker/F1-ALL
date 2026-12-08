import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { BASE_TEAMS, TEAMS } from "../data/teams";
import { S, clamp, recalcForm, rnd } from "../simulation/engine";
import { store } from "../services/storage";
import { emitSim } from "../simulation/simBus";
import { draw } from "../ui/canvas-renderer";

const cleanName = (s: string, max: number): string =>
  String(s || "")
    .replace(/[<>&"']/g, "")
    .trim()
    .slice(0, max);

const cleanCode = (s: string): string =>
  String(s || "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()
    .slice(0, 3);

type SavedTeam = {
  name?: string;
  car?: number;
  d?: Array<number | { code?: string; r?: number }>;
};

export function saveTeams(): void {
  store.set(
    "teams",
    TEAMS.map((t) => ({ name: t.name, car: t.car, d: t.d.map((x) => ({ code: x.code, r: x.r })) })),
  );
}

export function loadTeams(): void {
  const saved = store.get<SavedTeam[] | null>("teams", null);
  if (saved && saved.length === TEAMS.length) {
    saved.forEach((t, i) => {
      if (typeof t.name === "string" && cleanName(t.name, 20)) TEAMS[i].name = cleanName(t.name, 20);
      if (typeof t.car === "number") TEAMS[i].car = t.car;
      TEAMS[i].d.forEach((d, j) => {
        const sd = t.d && t.d[j];
        if (sd && typeof sd === "object") {
          if (typeof sd.code === "string" && cleanCode(sd.code)) d.code = cleanCode(sd.code);
          if (typeof sd.r === "number") d.r = sd.r;
        } else if (typeof sd === "number") {
          d.r = sd;
        }
      });
    });
  }
}

interface NameInputProps {
  value: string;
  maxLength: number;
  className: string;
  ariaLabel: string;
  /** Recebe o texto digitado e devolve o valor que ficou salvo (ou o antigo, se inválido). */
  onCommit: (raw: string) => string;
}

/** Campo de texto que confirma a edição ao sair do campo ou com Enter. */
function NameInput({ value, maxLength, className, ariaLabel, onCommit }: NameInputProps) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const commit = () => setV(onCommit(v));
  return (
    <input
      className={className}
      value={v}
      maxLength={maxLength}
      aria-label={ariaLabel}
      spellCheck={false}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

/** Painel de equipes e pilotos: força do carro/piloto, presets e nomes editáveis. */
export function TeamsPanel() {
  const [, setVersion] = useState(0);
  const bump = () => setVersion((v) => v + 1);

  const afterNameEdit = () => {
    bump();
    if (S.cars.length) {
      emitSim();
      draw();
    }
  };

  const commitTeamName =
    (ti: number) =>
    (raw: string): string => {
      const v = cleanName(raw, 20);
      if (!v) return TEAMS[ti].name;
      TEAMS[ti].name = v;
      S.cars.forEach((c) => {
        if (c.ti === ti) c.team = v;
      });
      saveTeams();
      afterNameEdit();
      return v;
    };

  const commitDriverCode =
    (ti: number, di: number) =>
    (raw: string): string => {
      const v = cleanCode(raw);
      if (!v) return TEAMS[ti].d[di].code;
      TEAMS[ti].d[di].code = v;
      S.cars.forEach((c) => {
        if (c.ti === ti && c.di === di) c.code = v;
      });
      saveTeams();
      afterNameEdit();
      return v;
    };

  const onCarInput = (ti: number, v: number) => {
    TEAMS[ti].car = v;
    saveTeams();
    if (S.cars.length) {
      S.cars.forEach(recalcForm);
      if (!S.running) emitSim();
    }
    bump();
  };

  const onDriverInput = (ti: number, di: number, v: number) => {
    TEAMS[ti].d[di].r = v;
    saveTeams();
    if (S.cars.length) {
      S.cars.forEach(recalcForm);
      if (!S.running) emitSim();
    }
    bump();
  };

  const applyPreset = (p: string) => {
    if (p === "random") {
      TEAMS.forEach((t) => {
        t.car = clamp(Math.round(rnd(52, 98)), 40, 100);
        t.d.forEach((d) => (d.r = clamp(Math.round(rnd(55, 99)), 40, 100)));
      });
    } else if (p === "even") {
      TEAMS.forEach((t) => {
        t.car = 85;
        t.d.forEach((d) => (d.r = 85));
      });
    } else if (p === "invert") {
      TEAMS.forEach((t, i) => {
        const src = BASE_TEAMS[TEAMS.length - 1 - i];
        t.car = src.car;
        t.d.forEach((d, j) => (d.r = src.d[j].r));
      });
    } else {
      TEAMS.forEach((t, i) => {
        t.car = BASE_TEAMS[i].car;
        t.name = BASE_TEAMS[i].name;
        t.d.forEach((d, j) => {
          d.r = BASE_TEAMS[i].d[j].r;
          d.code = BASE_TEAMS[i].d[j].code;
        });
      });
    }
    S.cars.forEach((c) => {
      c.team = TEAMS[c.ti].name;
      c.code = TEAMS[c.ti].d[c.di].code;
    });
    saveTeams();
    bump();
    if (S.cars.length) {
      S.cars.forEach(recalcForm);
      emitSim();
      draw();
    }
  };

  return (
    <section className="card" id="teamsCard">
      <div className="teams-head">
        <h2>Força das equipes e pilotos</h2>
        <div className="presets">
          <button data-preset="default" onClick={() => applyPreset("default")}>
            Padrão 2026
          </button>
          <button data-preset="even" onClick={() => applyPreset("even")}>
            Equilíbrio
          </button>
          <button data-preset="random" onClick={() => applyPreset("random")}>
            🎲 Aleatório
          </button>
          <button data-preset="invert" onClick={() => applyPreset("invert")}>
            Inverter grid
          </button>
        </div>
      </div>
      <div className="grid-teams" id="tm">
        {TEAMS.map((tm, ti) => (
          <div className="team" key={ti}>
            <div className="team-top">
              <span className="sw" style={{ background: tm.color }}></span>
              <NameInput
                className="tname-in"
                value={tm.name}
                maxLength={20}
                ariaLabel="Nome da equipe"
                onCommit={commitTeamName(ti)}
              />
              <span className="tval">{tm.car}</span>
            </div>
            <div className="carline">
              <span className="carlbl">carro</span>
              <input
                type="range"
                min={40}
                max={100}
                value={tm.car}
                onChange={(e) => onCarInput(ti, +e.target.value)}
                style={{ "--thumb": tm.color } as CSSProperties}
                aria-label={`Carro ${tm.name}`}
              />
            </div>
            {tm.d.map((dr, di) => (
              <div className="drv" key={di}>
                <NameInput
                  className="dcode-in"
                  value={dr.code}
                  maxLength={3}
                  ariaLabel="Código do piloto"
                  onCommit={commitDriverCode(ti, di)}
                />
                <input
                  type="range"
                  min={40}
                  max={100}
                  value={dr.r}
                  onChange={(e) => onDriverInput(ti, di, +e.target.value)}
                  style={{ "--thumb": tm.color } as CSSProperties}
                  aria-label={`Piloto ${dr.code}`}
                />
                <span className="tval">{dr.r}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="hint">
        Clique no nome da equipe ou no código do piloto para editar — fica salvo no navegador. O botão
        “Padrão 2026” restaura os nomes originais.
      </p>
    </section>
  );
}
