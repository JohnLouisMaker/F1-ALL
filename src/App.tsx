import { useEffect, useRef } from "react";
import { TRACKS } from "./data/tracks";
import { SES } from "./data/sessions";
import { SES_META } from "./data/teams";
import { store } from "./services/storage";
import { S, step } from "./simulation/engine";
import { reset } from "./simulation/race";
import { events } from "./simulation/events";
import { emitSim } from "./simulation/simBus";
import { useSimTick } from "./hooks/useSimTick";
import { draw } from "./ui/canvas-renderer";
import { loadTeams, TeamsPanel } from "./components/TeamsPanel";
import { Controls } from "./components/Controls";
import { TrackCanvas } from "./components/TrackCanvas";
import { TimingTower } from "./components/TimingTower";
import { Results } from "./components/Results";
import { TrackFacts } from "./components/TrackFacts";
import type { SessionName } from "./types";

interface Actions {
  togglePlay?: () => void;
  resetSession?: () => void;
  nextTrack?: () => void;
  prevTrack?: () => void;
  selectSession?: (s: SessionName) => void;
}

export default function App() {
  useSimTick();
  const lastTsRef = useRef(0);
  const actionsRef = useRef<Actions>({});

  const resetSession = () => {
    reset();
    S.speed = store.get("speed", 20);
    emitSim();
    draw();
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
    if (S.ended) {
      resetSession();
      return;
    }
    S.running = !S.running;
    lastTsRef.current = 0;
    emitSim();
  };

  const simulateAll = () => {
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

  actionsRef.current = { togglePlay, resetSession, nextTrack, prevTrack, selectSession };

  // Init + loop de simulação (igual ao controller da versão anterior).
  useEffect(() => {
    loadTeams();
    const savedTheme = store.get("theme", "dark");
    document.documentElement.dataset.theme = savedTheme;
    const prevT = store.get("track", 0) % TRACKS.length;
    S.track = TRACKS[prevT];
    const savedSession = store.get("session", "Corrida");
    S.session = (SES as string[]).includes(savedSession) ? (savedSession as SessionName) : "Corrida";
    resetSession();

    let raf = 0;
    let lastTower = 0;
    const loop = (ts: number) => {
      const dtReal = lastTsRef.current ? Math.min((ts - lastTsRef.current) / 1000, 0.12) : 0;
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
    return () => cancelAnimationFrame(raf);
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
      else if (e.key === "ArrowRight") api.nextTrack?.();
      else if (e.key === "ArrowLeft") api.prevTrack?.();
      else if (/^[1-6]$/.test(e.key)) api.selectSession?.(SES[+e.key - 1]);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const meta = SES_META[S.session];
  const liveOn = S.running && !S.ended;
  const liveTxt = events.sc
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
      <header>
        <div className="brand">
          <div className="mark">F1</div>
          <h1>
            Race Control<small>Simulador de pista</small>
          </h1>
        </div>
        <div className="head-sp"></div>
        <div className="head-actions">
          <span className={`live${liveOn ? " on" : ""}`} id="live">
            <i></i>
            <span id="liveTxt">{liveTxt}</span>
          </span>
          <button className="ghost" id="theme" title="Alternar tema" onClick={toggleTheme}>
            ◐
          </button>
        </div>
      </header>

      <main className="layout">
        <div className="col">
          <section className="card" id="trackCard">
            <Controls
              onSelectTrack={selectTrack}
              onPrevTrack={prevTrack}
              onNextTrack={nextTrack}
              onSelectSession={selectSession}
              onTogglePlay={togglePlay}
              onReset={resetSession}
              onSimulateAll={simulateAll}
              onSpeed={changeSpeed}
            />
            <TrackCanvas />
            <div className="hint" id="hint">
              {hint}
            </div>
          </section>

          <Results />
          <TeamsPanel />
        </div>

        <aside className="col">
          <section className="card side-card">
            <TimingTower />
          </section>
          <TrackFacts />
        </aside>
      </main>

      <footer>
        Simulação simplificada — tempos e resultados são estimativas, não dados oficiais. Traçados:{" "}
        <b>bacinger/f1-circuits</b> (dados abertos, ODbL).
        <br />
        Atalhos: <kbd>espaço</kbd> play/pausa · <kbd>R</kbd> reiniciar · <kbd>←</kbd> <kbd>→</kbd> trocar
        pista · <kbd>1</kbd>…<kbd>6</kbd> sessão
      </footer>
    </>
  );
}
