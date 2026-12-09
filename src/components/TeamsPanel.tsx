import { useEffect, useState, type CSSProperties } from "react";
import mclarenLogo from "../../assets/logos/logo/mclaren.png";
import ferrariLogo from "../../assets/logos/logo/ferrari.png";
import mercedesLogo from "../../assets/logos/logo/mercedes.png";
import redbullLogo from "../../assets/logos/logo/redbull.png";
import williamsLogo from "../../assets/logos/logo/williams.png";
import astonLogo from "../../assets/logos/logo/aston.png";
import racingBullsLogo from "../../assets/logos/logo/racingbulls.png";
import haasLogo from "../../assets/logos/logo/haas.png";
import audiLogo from "../../assets/logos/logo/audi.png";
import alpineLogo from "../../assets/logos/logo/alpine.png";
import cadillacLogo from "../../assets/logos/logo/cadillac.png";
import { BASE_TEAMS, TEAMS } from "../data/teams";
import { store } from "../services/storage";
import { S, clamp, recalcForm, rnd } from "../simulation/engine";
import { emitSim } from "../simulation/simBus";
import type { TeamLogo } from "../types";
import { draw } from "../ui/canvas-renderer";
import { TeamAvatar, TeamLogoDialog } from "./TeamLogoEditor";

/** Logos empacotados com o app, na mesma ordem de TEAMS. */
const DEFAULT_LOGOS: string[] = [
  mclarenLogo,
  ferrariLogo,
  mercedesLogo,
  redbullLogo,
  williamsLogo,
  astonLogo,
  racingBullsLogo,
  haasLogo,
  audiLogo,
  alpineLogo,
  cadillacLogo,
];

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

type SavedDriver = { code?: string; name?: string; num?: number; r?: number };
type SavedTeam = {
  name?: string;
  car?: number;
  d?: Array<number | SavedDriver>;
  logo?: { src?: string; x?: number; y?: number; z?: number } | null;
};

const LOGO_SRC_OK = /^(data:image\/|https?:\/\/|\/)/;
const MAX_LOGO_CHARS = 3_000_000;

function sanitizeLogo(raw: SavedTeam["logo"]): TeamLogo | null {
  if (!raw || typeof raw.src !== "string") return null;
  if (raw.src.length > MAX_LOGO_CHARS || !LOGO_SRC_OK.test(raw.src)) return null;
  const z = clamp(Number(raw.z) || 1, 0.25, 5);
  const max = Math.abs(z - 1) / (2 * z);
  return {
    src: raw.src,
    z,
    x: clamp(Number(raw.x) || 0, -max, max),
    y: clamp(Number(raw.y) || 0, -max, max),
  };
}

export function saveTeams(): void {
  try {
    store.set(
      "teams",
      TEAMS.map((t) => ({
        name: t.name,
        car: t.car,
        logo: t.logo
          ? { src: t.logo.src, x: t.logo.x, y: t.logo.y, z: t.logo.z }
          : null,
        d: t.d.map((x) => ({ code: x.code, name: x.name, num: x.num, r: x.r })),
      })),
    );
  } catch {
    /* imagem grande demais para o localStorage: mantém as demais edições */
  }
}

export function loadTeams(): void {
  const saved = store.get<SavedTeam[] | null>("teams", null);
  if (saved && saved.length === TEAMS.length) {
    saved.forEach((t, i) => {
      if (typeof t.name === "string" && cleanName(t.name, 20))
        TEAMS[i].name = cleanName(t.name, 20);
      if (typeof t.car === "number") TEAMS[i].car = clamp(t.car, 40, 100);
      const logo = sanitizeLogo(t.logo);
      if (logo) TEAMS[i].logo = logo;
      TEAMS[i].d.forEach((d, j) => {
        const sd = t.d && t.d[j];
        if (typeof sd === "number") d.r = clamp(sd, 40, 100);
        else if (sd) {
          if (typeof sd.code === "string" && cleanCode(sd.code))
            d.code = cleanCode(sd.code);
          if (typeof sd.name === "string" && cleanName(sd.name, 30))
            d.name = cleanName(sd.name, 30);
          if (typeof sd.num === "number")
            d.num = Math.max(1, Math.min(99, Math.round(sd.num)));
          if (typeof sd.r === "number") d.r = clamp(sd.r, 40, 100);
        }
      });
    });
  }
}

interface TextInputProps {
  value: string;
  maxLength: number;
  className: string;
  ariaLabel: string;
  onCommit: (raw: string) => string;
}

function TextInput({
  value,
  maxLength,
  className,
  ariaLabel,
  onCommit,
}: TextInputProps) {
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

interface NumberInputProps {
  value: number;
  min: number;
  max: number;
  className: string;
  ariaLabel: string;
  onCommit: (v: number) => void;
}

/** Campo numérico com commit ao sair/Enter: aceita digitar, valida e trava no intervalo. */
function NumberInput({
  value,
  min,
  max,
  className,
  ariaLabel,
  onCommit,
}: NumberInputProps) {
  const [v, setV] = useState(String(value));
  useEffect(() => setV(String(value)), [value]);
  const commit = () => {
    const n = Number.parseInt(v, 10);
    if (!Number.isFinite(n)) {
      setV(String(value));
      return;
    }
    const c = clamp(n, min, max);
    onCommit(c);
    setV(String(c));
  };
  return (
    <input
      type="number"
      className={className}
      value={v}
      min={min}
      max={max}
      aria-label={ariaLabel}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

export function TeamsPanel() {
  const [, setVersion] = useState(0);
  const [logoTi, setLogoTi] = useState<number | null>(null);
  const bump = () => setVersion((v) => v + 1);

  const applyLogo = (ti: number, logo: TeamLogo | null) => {
    TEAMS[ti].logo = logo;
    // O HUD lê o logo do carro: atualiza os carros da sessão em andamento.
    S.cars.forEach((c) => {
      if (c.ti === ti) c.logo = logo;
    });
    saveTeams();
    setLogoTi(null);
    refreshCars();
  };

  const refreshCars = () => {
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
      refreshCars();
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
      refreshCars();
      return v;
    };

  const commitDriverName =
    (ti: number, di: number) =>
    (raw: string): string => {
      const v = cleanName(raw, 30);
      if (!v) return TEAMS[ti].d[di].name;
      TEAMS[ti].d[di].name = v;
      S.cars.forEach((c) => {
        if (c.ti === ti && c.di === di) c.name = v;
      });
      saveTeams();
      refreshCars();
      return v;
    };

  const commitDriverNumber = (ti: number, di: number, raw: string): void => {
    const n = Number.parseInt(raw, 10);
    if (!Number.isFinite(n)) return;
    const v = Math.max(1, Math.min(99, n));
    TEAMS[ti].d[di].num = v;
    S.cars.forEach((c) => {
      if (c.ti === ti && c.di === di) c.num = v;
    });
    saveTeams();
    refreshCars();
  };

  const onCarInput = (ti: number, v: number) => {
    TEAMS[ti].car = v;
    saveTeams();
    if (S.cars.length) S.cars.forEach(recalcForm);
    bump();
    if (S.cars.length && !S.running) emitSim();
  };

  const onDriverInput = (ti: number, di: number, v: number) => {
    TEAMS[ti].d[di].r = v;
    saveTeams();
    if (S.cars.length) S.cars.forEach(recalcForm);
    bump();
    if (S.cars.length && !S.running) emitSim();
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
          d.name = BASE_TEAMS[i].d[j].name;
          d.num = BASE_TEAMS[i].d[j].num;
        });
      });
    }
    S.cars.forEach((c) => {
      c.team = TEAMS[c.ti].name;
      c.code = TEAMS[c.ti].d[c.di].code;
      c.name = TEAMS[c.ti].d[c.di].name;
      c.num = TEAMS[c.ti].d[c.di].num;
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
        <h2>Equipes e pilotos</h2>
        <div className="presets">
          <button onClick={() => applyPreset("default")}>Padrão 2026</button>
          <button onClick={() => applyPreset("even")}>Equilíbrio</button>
          <button onClick={() => applyPreset("random")}>Aleatório</button>
          <button onClick={() => applyPreset("invert")}>Inverter grid</button>
        </div>
      </div>
      <form className="grid-teams" id="tm" onSubmit={(e) => e.preventDefault()}>
        {TEAMS.map((tm, ti) => (
          <fieldset
            className="team"
            key={ti}
            style={{ "--team": tm.color } as CSSProperties}
          >
            <legend className="team-legend">
              <button
                type="button"
                className="team-logo-btn"
                title={
                  tm.logo
                    ? "Trocar ou ajustar a imagem da equipe"
                    : "Adicionar imagem da equipe"
                }
                aria-label={`Imagem da equipe ${tm.name}`}
                onClick={() => setLogoTi(ti)}
              >
                <TeamAvatar logo={tm.logo} color={tm.color} size={26} />
              </button>
              Equipe
            </legend>
            <div className="team-top">
              <TextInput
                className="tname-in"
                value={tm.name}
                maxLength={20}
                ariaLabel="Nome da equipe"
                onCommit={commitTeamName(ti)}
              />
            </div>
            <label className="carline">
              <span className="carlbl">força</span>
              <NumberInput
                className="car-num-in"
                value={tm.car}
                min={40}
                max={100}
                ariaLabel={`Força da equipe ${tm.name}`}
                onCommit={(v) => onCarInput(ti, v)}
              />
            </label>
            {tm.d.map((dr, di) => (
              <div className="driver-form" key={di}>
                <div className="driver-name-row">
                  <TextInput
                    className="dname-in"
                    value={dr.name}
                    maxLength={30}
                    ariaLabel="Nome completo do piloto"
                    onCommit={commitDriverName(ti, di)}
                  />
                  <label className="driver-num">
                    <span>Nº</span>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={dr.num}
                      onChange={(e) =>
                        commitDriverNumber(ti, di, e.target.value)
                      }
                      aria-label="Número do piloto"
                    />
                  </label>
                </div>
                <div className="drv">
                  <TextInput
                    className="dcode-in"
                    value={dr.code}
                    maxLength={3}
                    ariaLabel="Código do piloto"
                    onCommit={commitDriverCode(ti, di)}
                  />
                  <NumberInput
                    className="drv-num-in"
                    value={dr.r}
                    min={40}
                    max={100}
                    ariaLabel={`Skill do piloto ${dr.name}`}
                    onCommit={(v) => onDriverInput(ti, di, v)}
                  />
                </div>
              </div>
            ))}
          </fieldset>
        ))}
      </form>
      {logoTi !== null ? (
        <TeamLogoDialog
          teamName={TEAMS[logoTi].name}
          color={TEAMS[logoTi].color}
          logo={TEAMS[logoTi].logo ?? null}
          defaultSrc={DEFAULT_LOGOS[logoTi]}
          onApply={(logo) => applyLogo(logoTi, logo)}
          onClose={() => setLogoTi(null)}
        />
      ) : null}
      <p className="hint">
        Clique no ícone da equipe para subir, enquadrar e aplicar uma imagem.
        Edite nome, código, número e forças. Tudo fica salvo no navegador.
      </p>
    </section>
  );
}
