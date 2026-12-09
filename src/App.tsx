import { useEffect, useRef, useState } from "react";
import { Controls } from "./components/Controls";
import { Icon } from "./components/Icon";
import { RaceDirectorPanel } from "./components/RaceDirectorPanel";
import { Results } from "./components/Results";
import { loadTeams, TeamsPanel } from "./components/TeamsPanel";
import { TimingTower } from "./components/TimingTower";
import { TrackCanvas } from "./components/TrackCanvas";
import { WeekendMenu } from "./components/WeekendMenu";
import { SES } from "./data/sessions";
import { SES_META } from "./data/teams";
import { TRACKS } from "./data/tracks";
import { useSimTick } from "./hooks/useSimTick";
import { store } from "./services/storage";
import { countText } from "./simulation/derived";
import { order, S, step } from "./simulation/engine";
import { events } from "./simulation/events";
import { carKey } from "./simulation/positions";
import {
  PRACTICE_CONFIG_KEY,
  sanitizePracticeConfig,
  sanitizePracticeConfigs,
} from "./simulation/practice-config";
import { reset, type ResetOpts } from "./simulation/race";
import { emitSim } from "./simulation/simBus";
import {
  sanitizeWeekendState,
  WEEKEND_KEY,
  weekendCalendar,
} from "./simulation/weekend";
import type {
  PracticeConfig,
  PracticeConfigs,
  PracticeSessionName,
  SessionName,
  WeekendCalendarEntry,
  WeekendConfig,
  WeekendState,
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
  // Fim de semana (calendário + resultados), persistido no store.
  // Abre o menu ao carregar o app: criar um novo ou continuar o salvo.
  const [weekend, setWeekend] = useState<WeekendState | null>(() =>
    sanitizeWeekendState(store.get(WEEKEND_KEY, null)),
  );
  const weekendRef = useRef<WeekendState | null>(null);
  weekendRef.current = weekend;
  // O menu abre sozinho só na primeira visita (ou com ?menu=1). Depois
  // disso o botão Fim de semana no cabeçalho continua abrindo.
  const [weekendMenuOpen, setWeekendMenuOpen] = useState(() => {
    if (new URLSearchParams(window.location.search).has("nomenu")) return false;
    if (new URLSearchParams(window.location.search).get("menu") === "1")
      return true;
    return !store.get("menuSeen", false);
  });
  const weekendMenuOpenRef = useRef(false);
  weekendMenuOpenRef.current = weekendMenuOpen;
  const closeWeekendMenu = () => {
    setWeekendMenuOpen(false);
    store.set("menuSeen", true);
  };
  // Tema ativo (o cabeçalho mostra o ícone certo e o toggle persiste).
  const [theme, setTheme] = useState<"dark" | "light">(() =>
    store.get<string>("theme", "dark") === "light" ? "light" : "dark",
  );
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
            // A referência de ganho/perda começa na ordem real da largada.
            // Isso inclui qualquer edição feita enquanto os carros ainda
            // estavam parados no grid, que não deve contar como movimento
            // durante a corrida.
            setStartOrder(order().map(carKey));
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

  const resetSession = (cfgOverride?: PracticeConfig, opts?: ResetOpts) => {
    exitMapEdit();
    cancelLights();
    reset(cfgOverride ?? practiceCfgFor(S.session), opts);
    setStartOrder(order().map(carKey));
    S.speed = store.get("speed", 20);
    emitSim();
    draw();
  };

  /** Pausa o fim de semana em andamento (sem apagar): trocar de pista
   *  ou de sessão manualmente sai do fluxo guiado; o menu permite
   *  continuar de onde parou. */
  const pauseWeekend = () => {
    const w = weekendRef.current;
    if (w?.active) {
      const next = { ...w, active: false };
      setWeekend(next);
      store.set(WEEKEND_KEY, next);
    }
  };

  /** Inicia um fim de semana novo a partir da configuração do menu:
   *  fixa a pista e começa na primeira sessão do calendário. */
  const startWeekend = (cfg: WeekendConfig) => {
    const state: WeekendState = {
      config: cfg,
      currentIndex: 0,
      results: [],
      active: true,
    };
    setWeekend(state);
    store.set(WEEKEND_KEY, state);
    closeWeekendMenu();
    const cal = weekendCalendar(cfg.format);
    startWeekendSession(cal[0], cfg, state);
  };

  /** Carrega uma sessão do calendário do fim de semana com a
   *  configuração dela aplicada (duração, voltas, clima — incluindo
   *  o modo manual — e grid vindo da classificação anterior). */
  const startWeekendSession = (
    entry: WeekendCalendarEntry,
    cfg: WeekendConfig,
    state?: WeekendState,
  ) => {
    exitMapEdit();
    cancelLights();
    if (S.track !== TRACKS[cfg.trackIndex]) {
      S.track = TRACKS[cfg.trackIndex];
      store.set("track", cfg.trackIndex);
    }
    const w = state ?? weekendRef.current;
    // Recomeçar uma sessão já concluída limpa o resultado dela, para
    // o novo resultado ser guardado quando ela terminar de novo.
    const w2 =
      w && w.results.some((r) => r.id === entry.id)
        ? { ...w, results: w.results.filter((r) => r.id !== entry.id) }
        : w;
    if (w2 && w2 !== w) {
      setWeekend(w2);
      store.set(WEEKEND_KEY, w2);
    }
    const s = entry.session;
    if (s === "TL1" || s === "TL2" || s === "TL3") {
      S.session = s;
      store.set("session", s);
      resetSession(practiceConfigs[s]);
      S.running = true;
      lastTsRef.current = 0;
      emitSim();
      return;
    }
    if (s === "Qualy") {
      const q = entry.id === "SQ" ? cfg.sprintQualy : cfg.qualy;
      S.session = "Qualy";
      store.set("session", "Qualy");
      resetSession(undefined, {
        durationMinOverride: q.durationMin,
        weather: q.weather,
      });
      S.running = true;
      lastTsRef.current = 0;
      emitSim();
      return;
    }
    // Sprint / Corrida: o grid vem do resultado da classificação
    // (sprint quali para a Sprint, classificação para a Corrida).
    // A sessão começa parada: o play dispara o semáforo de largada.
    const r = entry.id === "SPRINT" ? cfg.sprint : cfg.race;
    const gridSourceId = entry.id === "SPRINT" ? "SQ" : "Q";
    const gridResult = w2?.results.find((x) => x.id === gridSourceId);
    S.session = s;
    store.set("session", s);
    resetSession(undefined, {
      lapsOverride: r.laps,
      weather: r.weather,
      gridOrder: gridResult?.order,
    });
  };

  /** Continua o fim de semana salvo na sessão atual do calendário. */
  const continueWeekend = () => {
    const w = weekendRef.current;
    if (!w) return;
    const cal = weekendCalendar(w.config.format);
    const entry = cal[w.currentIndex];
    if (!entry) return;
    const next = { ...w, active: true };
    setWeekend(next);
    store.set(WEEKEND_KEY, next);
    closeWeekendMenu();
    startWeekendSession(entry, w.config, next);
  };

  /** Avança para a próxima sessão do calendário do fim de semana. */
  const nextWeekendSession = () => {
    const w = weekendRef.current;
    if (!w?.active) return;
    const cal = weekendCalendar(w.config.format);
    const nextIndex = w.currentIndex + 1;
    if (nextIndex >= cal.length) return;
    const next = { ...w, currentIndex: nextIndex };
    setWeekend(next);
    store.set(WEEKEND_KEY, next);
    startWeekendSession(cal[nextIndex], w.config, next);
  };

  const updatePracticeConfig = (
    s: PracticeSessionName,
    cfg: PracticeConfig,
  ) => {
    const next = {
      ...practiceConfigs,
      [s]: sanitizePracticeConfig(cfg),
    };
    setPracticeConfigs(next);
    store.set(PRACTICE_CONFIG_KEY, next);
  };

  const selectSession = (s: SessionName) => {
    pauseWeekend();
    S.session = s;
    store.set("session", s);
    resetSession();
  };

  const selectTrack = (i: number) => {
    pauseWeekend();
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
    const nxt = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = nxt;
    setTheme(nxt);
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

  // Fim de semana: quando uma sessão termina, guarda o resultado dela
  // (ordem final) no fim de semana. Na última sessão, o fim de semana
  // é concluído (active = false), mas os resultados ficam salvos.
  useEffect(() => {
    const w = weekendRef.current;
    if (!w?.active || !S.ended) return;
    const cal = weekendCalendar(w.config.format);
    const entry = cal[w.currentIndex];
    if (!entry || w.results.some((r) => r.id === entry.id)) return;
    const isLast = w.currentIndex >= cal.length - 1;
    const next: WeekendState = {
      ...w,
      results: [
        ...w.results,
        {
          id: entry.id,
          session: entry.session,
          order: order().map(carKey),
          ...(S.type === "qualy"
            ? {
                qualifyingStages: S.qualyStages.map((stage) => ({
                  ...stage,
                  order: [...stage.order],
                  times: { ...stage.times },
                  laps: Object.fromEntries(
                    Object.entries(stage.laps).map(([key, laps]) => [
                      key,
                      [...laps],
                    ]),
                  ),
                })),
              }
            : {}),
        },
      ],
      active: !isLast,
    };
    setWeekend(next);
    store.set(WEEKEND_KEY, next);
  });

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
        if (weekendMenuOpenRef.current) setWeekendMenuOpen(false);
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
      ? `${meta.label} · ${S.laps} voltas. Ajuste as forças e dê o play.`
      : S.type === "qualy"
        ? `Q${S.qualyStage} · ${
            S.qualyStage === 1
              ? "eliminados P17–P22"
              : S.qualyStage === 2
                ? "eliminados P11–P16"
                : "disputa das 10 primeiras posições"
          }.`
        : `${meta.label} · todos buscam a melhor volta.`;
  const weekendEntry = weekend
    ? weekendCalendar(weekend.config.format)[weekend.currentIndex]
    : null;
  const flowStep = S.ended ? 3 : S.running || S.clock > 0 ? 2 : 1;
  const flowLabel =
    flowStep === 3
      ? "Sessão encerrada"
      : flowStep === 2
        ? "Sessão em andamento"
        : weekend?.active
          ? `Pronto para ${weekendEntry?.label ?? "iniciar"}`
          : "Pronto para iniciar";

  return (
    <>
      {!clean && (
        <header>
          <div className="brand">
            <div className="mark" aria-hidden="true">
              F1
            </div>
            <h1>
              Race Control
              <small>Painel de pistas · simulador</small>
            </h1>
          </div>
          <div className="head-sp"></div>
          <div className="head-actions">
            <button
              className="nav-page"
              onClick={() => setWeekendMenuOpen(true)}
              title="Criar ou continuar um fim de semana de corrida"
            >
              <Icon name="flag" />
              <span className="nav-txt">Fim de semana</span>
            </button>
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
              <Icon name={page === "teams" ? "arrow-left" : "settings"} />
              <span className="nav-txt">
                {page === "teams" ? "Corrida" : "Equipes"}
              </span>
            </button>
            <span className={`live${liveOn ? " on" : ""}`} id="live">
              <i></i>
              <span id="liveTxt">{liveTxt}</span>
            </span>
            <button
              className="ghost"
              id="theme"
              title={
                theme === "dark"
                  ? "Mudar para tema claro"
                  : "Mudar para tema escuro"
              }
              aria-label={
                theme === "dark"
                  ? "Mudar para tema claro"
                  : "Mudar para tema escuro"
              }
              onClick={toggleTheme}
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} />
            </button>
          </div>
        </header>
      )}

      {page === "teams" ? (
        <main className="teams-page">
          <TeamsPanel />
        </main>
      ) : (
        <main
          className={`pit-wall${clean ? " clean" : ""}${weekend?.active ? " weekend-mode" : ""}`}
        >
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
                  <Icon name="pencil" /> Editar
                </button>
              )}
              <span>{countText()}</span>
            </div>
            <section className="timing-panel">
              <TimingTower
                editMode={editMode}
                onSelect={setSelectedCarKey}
                startOrder={startOrder}
                onPreStartOrderChange={setStartOrder}
                selectedKey={selectedCarKey}
              />
            </section>
          </aside>

          <section className="track-column" id="trackCard">
            {!clean && weekend && (
              <div className="wk-bar">
                <div className="wk-title">
                  <strong>{flowLabel}</strong>
                  <span>
                    {TRACKS[weekend.config.trackIndex]?.flag}{" "}
                    {TRACKS[weekend.config.trackIndex]?.name} ·{" "}
                    {weekend.config.format === "sprint"
                      ? "Com Sprint"
                      : "Tradicional"}
                  </span>
                </div>
                <span className="wk-cal">
                  {weekendCalendar(weekend.config.format).map((e, i) => {
                    const done = weekend.results.some((r) => r.id === e.id);
                    const isCur = weekend.active && i === weekend.currentIndex;
                    return (
                      <span
                        key={e.id}
                        className={`wk-chip${done ? " done" : ""}${isCur ? " cur" : ""}`}
                      >
                        {e.short}
                      </span>
                    );
                  })}
                </span>
                <span className="wk-next">
                  {weekend.active && weekendEntry
                    ? `Etapa ${weekend.currentIndex + 1}/${weekendCalendar(weekend.config.format).length}: ${weekendEntry.label}`
                    : "Resultados salvos"}
                </span>
                {weekend.active && S.ended && (
                  <>
                    {weekend.currentIndex <
                    weekendCalendar(weekend.config.format).length - 1 ? (
                      <button
                        className="btn primary"
                        onClick={nextWeekendSession}
                      >
                        Próxima sessão:{" "}
                        {
                          weekendCalendar(weekend.config.format)[
                            weekend.currentIndex + 1
                          ]?.label
                        }{" "}
                        →
                      </button>
                    ) : (
                      <span>Fim de semana concluído</span>
                    )}
                  </>
                )}
                {!weekend.active && (
                  <button
                    className="btn"
                    onClick={() => setWeekendMenuOpen(true)}
                  >
                    Ver fim de semana
                  </button>
                )}
              </div>
            )}
            {!clean && (
              <div
                className={`track-toolbar${weekend?.active ? " manual-tools" : ""}`}
              >
                {weekend?.active && (
                  <span className="manual-tools-label">Controle manual</span>
                )}
                <Controls
                  onSelectTrack={selectTrack}
                  onPrevTrack={prevTrack}
                  onNextTrack={nextTrack}
                  onSelectSession={selectSession}
                  onTogglePlay={togglePlay}
                  onReset={resetSession}
                  onSimulateAll={simulateAll}
                  onSpeed={changeSpeed}
                  mapEdit={mapEdit}
                  weekendActive={weekend?.active}
                />
              </div>
            )}
            <div className="track-stage">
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
          dados oficiais. Traçados: <b>bacinger/f1-circuits</b> (dados abertos,
          ODbL).
          <br />
          Atalhos: <kbd>espaço</kbd> play/pausa · <kbd>R</kbd> reiniciar ·{" "}
          <kbd>←</kbd> <kbd>→</kbd> trocar pista · <kbd>1</kbd>…<kbd>6</kbd>{" "}
          sessão · <kbd>F</kbd> só pista + HUD
        </footer>
      )}

      {weekendMenuOpen && page === "race" && (
        <WeekendMenu
          weekend={weekend}
          trackIndex={trackIndex()}
          practiceConfigs={practiceConfigs}
          onChangePractice={updatePracticeConfig}
          onStart={startWeekend}
          onContinue={continueWeekend}
          onClose={closeWeekendMenu}
        />
      )}
    </>
  );
}
