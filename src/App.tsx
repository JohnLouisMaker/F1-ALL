import { useEffect, useRef, useState } from "react";
import { Controls } from "./components/Controls";
import { PracticeConfigPanel } from "./components/PracticeConfigPanel";
import { RaceDirectorPanel } from "./components/RaceDirectorPanel";
import { Results } from "./components/Results";
import { loadTeams, TeamsPanel } from "./components/TeamsPanel";
import { TimingTower } from "./components/TimingTower";
import { TrackCanvas } from "./components/TrackCanvas";
import { SES } from "./data/sessions";
import { SES_META } from "./data/teams";
import { TRACKS } from "./data/tracks";
import { useSimTick } from "./hooks/useSimTick";
import { store } from "./services/storage";
import { clockText, countText } from "./simulation/derived";
import { order, S, step } from "./simulation/engine";
import { events } from "./simulation/events";
import {
  PRACTICE_CONFIG_KEY,
  sanitizePracticeConfig,
  sanitizePracticeConfigs,
} from "./simulation/practice-config";
import { reset } from "./simulation/race";
import { emitSim } from "./simulation/simBus";
import { carKey } from "./simulation/positions";
import type {
  PracticeConfig,
  PracticeConfigs,
  PracticeSessionName,
  SessionName,
} from "./types";
import { draw } from "./ui/canvas-renderer";

interface Actions {
  togglePlay?: () => void;
  resetSession?: () => void;
  toggleMapEdit?: () => void;
  cancelLights?: () => void;
  nextTrack?: () => void;
  prevTrack?: () => void;
  selectSession?: (s: SessionName) => void;
}

export default function App() {
  useSimTick();
  const lastTsRef = useRef(0);
  const actionsRef = useRef<Actions>({});
  const [page, setPage] = useState<"race" | "teams">(
    window.location.hash === "#teams" ? "teams" : "race",
  );
  // Modo "só pista + HUD": esconde todo o resto da tela.
  const [clean, setClean] = useState(false);
  // Configuração dos treinos livres (TL1/TL2/TL3), persistida no store.
  const [practiceConfigs, setPracticeConfigs] = useState<PracticeConfigs>(() =>
    sanitizePracticeConfigs(store.get(PRACTICE_CONFIG_KEY, null)),
  );
  const [configOpen, setConfigOpen] = useState(false);
  const configOpenRef = useRef(false);
  configOpenRef.current = configOpen;
  // Modo de edição da torre: arrastar as linhas para mudar a posição
  // dos pilotos (treino livre e corrida).
  const [editMode, setEditMode] = useState(false);
  // Modo de edição do mapa: pausa a simulação e permite selecionar um
  // carro na pista e digitar a posição. Guarda se a sessão rodava ao
  // entrar, para restaurar ao sair.
  const [mapEdit, setMapEdit] = useState(false);
  // Piloto selecionado (chave "ti-di") para o detalhe do piloto: o
  // clique na torre ou numa bolinha da pista seleciona; o X do card
  // limpa. Sobrevive aos ticks e vale na torre, no mapa e no card.
  const [selectedCarKey, setSelectedCarKey] = useState<string | null>(null);
  const selectedCar =
    selectedCarKey != null
      ? (S.cars.find((c) => carKey(c) === selectedCarKey) ?? null)
      : null;
  const mapEditWasRunningRef = useRef(false);
  const mapEditRef = useRef(false);
  mapEditRef.current = mapEdit;

  // Saída simples do modo de edição do mapa (reset/troca de
  // pista/sessão: a edição não sobrevive à mudança de contexto).
  const exitMapEdit = () => setMapEdit(false);

  /** Liga/desliga o modo de edição do mapa. Ao entrar, guarda se a
   *  sessão estava rodando e pausa. Ao sair, restaura o estado
   *  anterior (rodava → retoma; já pausada → continua pausada). */
  const toggleMapEdit = () => {
    if (mapEdit) {
      setMapEdit(false);
      if (mapEditWasRunningRef.current) {
        S.running = true;
        emitSim();
      }
      return;
    }
    // Entrar na edição do mapa cancela as luzes: a largada não pode
    // acontecer com a sessão pausada para edição.
    cancelLights();
    mapEditWasRunningRef.current = S.running;
    S.running = false;
    setMapEdit(true);
    emitSim();
  };

  // Semáforo de largada (só Corrida/Sprint): 0 = apagado, 1–5 = luzes
  // acesas. Vive no App para o play (botão/Espaço) e o Esc cancelarem.
  const [lights, setLights] = useState(0);
  const lightsTimerRef = useRef<number | null>(null);
  const lightsActiveRef = useRef(false);

  /** Cancela as luzes e volta ao grid parado (sem largar). */
  const cancelLights = () => {
    if (lightsTimerRef.current != null) {
      window.clearTimeout(lightsTimerRef.current);
      lightsTimerRef.current = null;
    }
    lightsActiveRef.current = false;
    setLights(0);
  };

  /** Largada fresca de corrida: grid parado, clock zerado, sem ter
   *  encerrado — é a única situação com semáforo. No meio da corrida
   *  (clock > 0) o play só pausa/retoma, sem luzes. */
  const isFreshRaceStart = () =>
    S.type === "race" && !S.ended && !S.running && S.clock === 0;

  /** Acende as 5 luzes (uma a cada ~350 ms), espera um instante
   *  aleatório e apaga tudo largando a corrida. */
  const startLights = () => {
    lightsActiveRef.current = true;
    setLights(1);
    emitSim();
    let n = 1;
    const stepLights = () => {
      n += 1;
      if (n <= 5) {
        setLights(n);
        lightsTimerRef.current = window.setTimeout(stepLights, 350);
      } else {
        lightsTimerRef.current = window.setTimeout(
          () => {
            lightsActiveRef.current = false;
            lightsTimerRef.current = null;
            setLights(0);
            S.running = true;
            lastTsRef.current = 0;
            emitSim();
          },
          200 + Math.random() * 500,
        );
      }
    };
    lightsTimerRef.current = window.setTimeout(stepLights, 350);
  };

  const practiceCfgFor = (s: SessionName): PracticeConfig | undefined =>
    s === "TL1" || s === "TL2" || s === "TL3" ? practiceConfigs[s] : undefined;

  // Snapshot da ordem no início da sessão (chaves "ti-di"): referência
  // das setas de ganho/perda da torre. Fixado aqui, em cada reset —
  // nunca por edição manual — então a seta reflete a edição e o
  // snapshot sobrevive a idas à página de equipes.
  const [startOrder, setStartOrder] = useState<string[]>([]);

  const resetSession = (cfgOverride?: PracticeConfig) => {
    exitMapEdit();
    cancelLights();
    reset(cfgOverride ?? practiceCfgFor(S.session));
    setStartOrder(order().map(carKey));
    S.speed = store.get("speed", 20);
    emitSim();
    draw();
  };

  const updatePracticeConfig = (s: PracticeSessionName, cfg: PracticeConfig) => {
    const next = {
      ...practiceConfigs,
      [s]: sanitizePracticeConfig(cfg),
    };
    setPracticeConfigs(next);
    store.set(PRACTICE_CONFIG_KEY, next);
  };

  // Aplica a configuração, reseta a sessão e já começa a rodar.
  const startPracticeSession = (s: PracticeSessionName, cfg: PracticeConfig) => {
    updatePracticeConfig(s, cfg);
    setConfigOpen(false);
    setClean(false);
    if (S.session !== s) {
      S.session = s;
      store.set("session", s);
    }
    resetSession(cfg);
    S.running = true;
    lastTsRef.current = 0;
    emitSim();
  };

  const selectSession = (s: SessionName) => {
    S.session = s;
    store.set("session", s);
    resetSession();
  };

  const selectTrack = (i: number) => {
    S.track = TRACKS[i];
    store.set("track", i);
    resetSession();
  };

  const trackIndex = () => TRACKS.indexOf(S.track);

  const nextTrack = () => {
    const i = (trackIndex() + 1) % TRACKS.length;
    selectTrack(i);
  };

  const prevTrack = () => {
    const i = (trackIndex() - 1 + TRACKS.length) % TRACKS.length;
    selectTrack(i);
  };

  const togglePlay = () => {
    // No modo de edição do mapa, o play apenas sai do modo (e restaura
    // o estado anterior, via toggleMapEdit) — a sim não roda aqui.
    if (mapEdit) {
      toggleMapEdit();
      return;
    }
    if (S.ended) {
      resetSession();
      return;
    }
    // Durante as luzes, o play cancela e volta ao grid parado.
    if (lightsActiveRef.current) {
      cancelLights();
      emitSim();
      return;
    }
    // Largada fresca de corrida: semáforo em vez de sair andando.
    if (!S.running && isFreshRaceStart()) {
      startLights();
      return;
    }
    S.running = !S.running;
    lastTsRef.current = 0;
    emitSim();
  };

  const simulateAll = () => {
    // Com o modo de edição do mapa ativo a sim fica pausada.
    if (mapEdit) return;
    // "Simular tudo" pula as luzes: vai direto, como antes.
    cancelLights();
    if (S.ended) resetSession();
    let guard = 0;
    while (!S.ended && guard++ < 400000) step(0.25);
    S.running = false;
    if (S.ended) S._endDrawn = true;
    draw();
    emitSim();
  };

  const changeSpeed = (v: number) => {
    S.speed = v;
    store.set("speed", v);
    emitSim();
  };

  const toggleTheme = () => {
    const cur = document.documentElement.dataset.theme;
    const nxt = cur === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = nxt;
    store.set("theme", nxt);
    draw();
  };

  actionsRef.current = {
    togglePlay,
    resetSession,
    nextTrack,
    prevTrack,
    selectSession,
    toggleMapEdit,
    cancelLights,
  };

  // Init + loop de simulação (igual ao controller da versão anterior).
  useEffect(() => {
    loadTeams();
    const savedTheme = store.get("theme", "dark");
    document.documentElement.dataset.theme = savedTheme;
    const prevT = store.get("track", 0) % TRACKS.length;
    S.track = TRACKS[prevT];
    const savedSession = store.get("session", "Corrida");
    S.session = (SES as string[]).includes(savedSession)
      ? (savedSession as SessionName)
      : "Corrida";
    resetSession();

    let raf = 0;
    let lastTower = 0;
    const loop = (ts: number) => {
      const dtReal = lastTsRef.current
        ? Math.min((ts - lastTsRef.current) / 1000, 0.12)
        : 0;
      lastTsRef.current = ts;
      if (S.running && !S.ended) {
        const dt = dtReal * S.speed;
        // subdivide para manter a física estável
        let rest = dt;
        while (rest > 0) {
          const d = Math.min(rest, 0.25);
          step(d);
          rest -= d;
          if (S.ended) break;
        }
        draw();
        if (S.wxChanged) S.wxChanged = false;
        if (ts - lastTower > 180) {
          emitSim();
          lastTower = ts;
        }
      } else if (S.ended && !S._endDrawn) {
        emitSim();
        draw();
        S._endDrawn = true;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      if (lightsTimerRef.current != null)
        window.clearTimeout(lightsTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Atalhos de teclado (iguais aos da versão anterior).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && t.matches("input,select,textarea")) return;
      const api = actionsRef.current;
      if (e.code === "Space") {
        e.preventDefault();
        api.togglePlay?.();
      } else if (e.key === "r" || e.key === "R") api.resetSession?.();
      else if (e.key === "f" || e.key === "F") setClean((c) => !c);
      else if (e.key === "Escape") {
        if (configOpenRef.current) setConfigOpen(false);
        else if (mapEditRef.current) api.toggleMapEdit?.();
        else if (lightsActiveRef.current) api.cancelLights?.();
        else setClean(false);
      } else if (e.key === "ArrowRight") api.nextTrack?.();
      else if (e.key === "ArrowLeft") api.prevTrack?.();
      else if (/^[1-6]$/.test(e.key)) api.selectSession?.(SES[+e.key - 1]);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const teams = window.location.hash === "#teams";
      setPage(teams ? "teams" : "race");
      // O modo limpo só existe na página da corrida.
      if (teams) setClean(false);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const meta = SES_META[S.session];
  const liveOn = S.running && !S.ended;
  const cfgSession: PracticeSessionName =
    S.session === "TL1" || S.session === "TL2" || S.session === "TL3"
      ? S.session
      : "TL1";
  const liveTxt =
    lights > 0
      ? "Largada"
      : events.sc
        ? "Safety Car"
        : events.vsc
          ? "VSC"
          : S.ended
            ? "Encerrado"
            : S.running
              ? "Ao vivo"
              : "Parado";
  const hint =
    S.type === "race"
      ? `${meta.label} em ${S.track.name}: ${S.laps} voltas. Ajuste as forças e dê o play.`
      : `${meta.label} em ${S.track.name}: todos buscam a melhor volta.`;

  return (
    <>
      {!clean && (
        <header>
          <div className="brand">
            <div className="mark">F1</div>
            <h1>
              Race Control<small>Simulador de pista</small>
            </h1>
          </div>
          <div className="head-sp"></div>
          <div className="head-actions">
            <button
              className="nav-page"
              onClick={() => {
                window.location.hash = page === "teams" ? "" : "teams";
              }}
              title={
                page === "teams"
                  ? "Voltar ao simulador"
                  : "Configurar equipes e pilotos"
              }
            >
              {page === "teams" ? "← Corrida" : "⚙ Equipes"}
            </button>
            <span className={`live${liveOn ? " on" : ""}`} id="live">
              <i></i>
              <span id="liveTxt">{liveTxt}</span>
            </span>
            <button
              className="ghost"
              id="theme"
              title="Alternar tema"
              onClick={toggleTheme}
            >
              ◐
            </button>
          </div>
        </header>
      )}

      {page === "teams" ? (
        <main className="teams-page">
          <TeamsPanel />
        </main>
      ) : (
        <main className={`pit-wall${clean ? " clean" : ""}`}>
          <aside className="timing-column">
            <div className="column-head">
              <h2>Torre de tempos</h2>
              {(S.type === "practice" || S.type === "race") && (
                <button
                  type="button"
                  className={`edit-toggle${editMode ? " on" : ""}`}
                  title={
                    editMode
                      ? "Sair do modo de edição — as linhas voltam a ficar fixas"
                      : "Editar posições: arraste as linhas da torre para reordenar os pilotos"
                  }
                  onClick={() => setEditMode((v) => !v)}
                >
                  ✎ Editar
                </button>
              )}
              <span>{countText()}</span>
            </div>
            <section className="timing-panel">
              <TimingTower
                editMode={editMode}
                onSelect={setSelectedCarKey}
                startOrder={startOrder}
              />
            </section>
          </aside>

          <section className="track-column" id="trackCard">
            {!clean && (
              <div className="track-toolbar">
                <Controls
                  onSelectTrack={selectTrack}
                  onPrevTrack={prevTrack}
                  onNextTrack={nextTrack}
                  onSelectSession={selectSession}
                  onTogglePlay={togglePlay}
                  onReset={resetSession}
                  onSimulateAll={simulateAll}
                  onSpeed={changeSpeed}
                  onOpenPracticeConfig={() => setConfigOpen(true)}
                  mapEdit={mapEdit}
                />
              </div>
            )}
            <div className="track-stage">
              {!clean && (
                <div className="track-hud">
                  <div>
                    <strong>{S.track.name}</strong>
                    <span>
                      {S.track.city} · {S.track.country} •{" "}
                      {(S.track.length / 1000).toFixed(3)} km
                    </span>
                  </div>
                  <div className="lap-counter">
                    <span>Volta</span>
                    <strong>{clockText()}</strong>
                  </div>
                </div>
              )}
              <TrackCanvas
                cleanMode={clean}
                onToggleClean={() => setClean((c) => !c)}
                mapEdit={mapEdit}
                onToggleMapEdit={toggleMapEdit}
                selectedKey={selectedCarKey}
                onSelect={setSelectedCarKey}
                lights={lights}
              />
            </div>
            {!clean && (
              <div className="hint" id="hint">
                {hint}
              </div>
            )}
          </section>

          {!clean && (
            <RaceDirectorPanel
              selectedCar={selectedCar}
              onClearSelection={() => setSelectedCarKey(null)}
            />
          )}
          {!clean && <Results />}
        </main>
      )}

      {!clean && (
        <footer>
          Simulação simplificada — tempos e resultados são estimativas, não
          dados oficiais. Traçados: <b>bacinger/f1-circuits</b> (dados
          abertos, ODbL).
          <br />
          Atalhos: <kbd>espaço</kbd> play/pausa · <kbd>R</kbd> reiniciar ·{" "}
          <kbd>←</kbd> <kbd>→</kbd> trocar pista · <kbd>1</kbd>…<kbd>6</kbd>{" "}
          sessão · <kbd>F</kbd> só pista + HUD
        </footer>
      )}

      {configOpen && page === "race" && (
        <PracticeConfigPanel
          session={cfgSession}
          configs={practiceConfigs}
          onChange={updatePracticeConfig}
          onStart={startPracticeSession}
          onClose={() => setConfigOpen(false)}
        />
      )}
    </>
  );
}
