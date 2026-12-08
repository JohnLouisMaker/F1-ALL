// Tipos compartilhados do F1 Race Control.

export type Tyre = "S" | "M" | "H";

export type SessionName =
  | "TL1"
  | "TL2"
  | "TL3"
  | "Qualy"
  | "Sprint"
  | "Corrida";

export type SessionType = "practice" | "qualy" | "race";

export type WeatherCond = "seco" | "nublado" | "chuva";

export interface Track {
  id: string;
  name: string;
  city: string;
  country: string;
  flag: string;
  length: number;
  pole: number;
  w: number;
  h: number;
  pts: Array<[number, number]>;
}

export interface Driver {
  code: string;
  name: string;
  num: number;
  r: number;
}

export interface TeamLogo {
  /** Imagem (data URL ou URL do asset). */
  src: string;
  /** Deslocamento horizontal normalizado (limite depende do zoom). */
  x: number;
  /** Deslocamento vertical normalizado (limite depende do zoom). */
  y: number;
  /** Zoom aplicado sobre o recorte (0,25 a 5). */
  z: number;
}

export interface Team {
  name: string;
  color: string;
  car: number;
  d: Driver[];
  /** Logo/imagem da equipe, opcional (substitui a bolinha de cor). */
  logo?: TeamLogo | null;
}

export interface SessionMeta {
  label: string;
  short: string;
  type: SessionType;
  dur?: number;
  badge: string;
}

/** Onde o carro está no treino livre. */
export type PitState = "in" | "outlap" | "track" | "inlap";

/** Objetivo do stint no treino livre. */
export type PracticeGoal = "install" | "longrun" | "qualisim";

export interface PracticeStint {
  /** Voltas rápidas do stint (sem contar a volta de saída e a de entrada). */
  laps: number;
  tyre: Tyre;
  goal: PracticeGoal;
}

/** Programa e estado de boxes de um carro no treino livre (só type "practice"). */
export interface PracticeState {
  /** Estado atual: nos boxes, volta de saída, na pista ou volta de entrada. */
  pit: PitState;
  /** Stints planejados para a sessão (3–5). */
  stints: PracticeStint[];
  /** Hora da sessão (s) planejada para a saída de cada stint. */
  exits: number[];
  /** Índice do stint atual. */
  stint: number;
  /** Voltas rápidas restantes no stint atual. */
  lapsLeft: number;
  /** Hora da sessão (s) em que o carro sai dos boxes (pode ser adiada pela IA). */
  nextExitAt: number;
  /** Traço do piloto (0 = calmo, 1 = ansioso): afeta saídas e stints. */
  eagerness: number;
}

export interface Car {
  ti: number;
  di: number;
  code: string;
  name: string;
  num: number;
  col: string;
  team: string;
  /** Logo da equipe (quando houver, substitui a bolinha de cor no HUD). */
  logo?: TeamLogo | null;
  /** Progresso na pista, em voltas (fração). */
  p: number;
  floor: number;
  lapStart: number;
  best: number | null;
  last: number | null;
  laps: number[];
  tyre: Tyre;
  wear: number;
  stops: number;
  pitLoss: number;
  traffic: number;
  drs: number;
  retired: boolean;
  fin: boolean;
  finishTime: number | null;
  dnfLap: number | null;
  form: number;
  perf: number;
  gridPos?: number;
  strategy?: Tyre[];
  startDelay?: number;
  /** Programa de treino livre (só em TL1/TL2/TL3). */
  pr?: PracticeState;
  /** Tempo da volta atual (alvo). */
  lt: number;
}

export interface SessionState {
  track: Track;
  session: SessionName;
  type: SessionType;
  cars: Car[];
  running: boolean;
  ended: boolean;
  clock: number;
  dur: number;
  laps: number;
  speed: number;
  W: number;
  H: number;
  grid: string[];
  fastest: number | null;
  lastLapTimes: number[];
  _endDrawn: boolean;
  wxChanged: boolean;
}
