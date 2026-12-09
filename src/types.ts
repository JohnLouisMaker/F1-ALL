// Tipos compartilhados do F1 Race Control.

export type Tyre = "S" | "M" | "H" | "I" | "W"; // S Macio, M Médio, H Duro, I Intermediário, W Chuva pesada
export type DriverSkill = "GERENCIANDO_PNEU" | "PUSHING" | "NEUTRO";
export type DriverPace = "PESSIMO" | "RUIM" | "MEDIO" | "BOM" | "EXCELENTE";

export type SessionName =
  | "TL1"
  | "TL2"
  | "TL3"
  | "Qualy"
  | "Sprint"
  | "Corrida";

export type SessionType = "practice" | "qualy" | "race";

export type WeatherCond = "seco" | "nublado" | "chuva";
/** Estado manual da pista. Não muda sozinho durante a sessão. */
export type TrackState = "seco" | "intermediario" | "molhado";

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
  /** Objetivo do stint. O composto NÃO fica aqui: a IA escolhe o pneu
   *  a cada saída dos boxes, pelo clima da hora (chooseTyre). */
  goal: PracticeGoal;
}

/** Programa e estado de boxes de um carro em sessões sem largada
 *  (treino livre e classificação): saída, volta rápida e retorno. */
export interface PracticeState {
  /** Estado atual: nos boxes, volta de saída, na pista ou volta de entrada. */
  pit: PitState;
  /** Tipo de programa: treino livre (stints variados) ou classificação
   *  (stints rápidos e saídas mais espaçadas). */
  kind: "practice" | "qualy";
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
  /** Orçamento de voltas rápidas do piloto (quando a sessão tem limite). */
  lapBudget?: number;
  /** Voltas rápidas já completadas nesta sessão. */
  flyingLaps: number;
}

/** Preset de clima configurável para o treino livre. */
export type PracticeWeatherPreset =
  | "ceuLimpo"
  | "parcialNublado"
  | "nublado"
  | "chuvaLeve"
  | "chuvaModerada"
  | "chuvaIntensa"
  | "variavel";

/** Como as voltas do treino são limitadas. */
export type PracticeLapMode = "unlimited" | "perDriver" | "perTeam";

/** Configuração de uma sessão de treino livre (TL1/TL2/TL3). */
export interface PracticeConfig {
  /** Duração da sessão em minutos (1–120). */
  durationMin: number;
  /** Limite de voltas: ilimitadas, por piloto ou por equipe. */
  lapMode: PracticeLapMode;
  /** Voltas rápidas por piloto (só quando lapMode é "perDriver"). */
  lapsPerDriver?: number;
  /** Voltas rápidas por equipe, divididas entre os dois pilotos (só "perTeam"). */
  lapsPerTeam?: number;
  /** Clima da sessão. */
  weather: PracticeWeatherPreset;
  /** Temperatura do ar no início da sessão (°C, 10–40). */
  airTemp: number;
  /** Temperatura da pista no início da sessão (°C, 15–60). */
  trackTemp: number;
  /** Intensidade da chuva 0–100 (vale quando chove). */
  rainIntensity: number;
  /** Probabilidade de chuva 0–100 (só no modo variável). */
  rainProbability: number;
  /** Minuto da sessão em que a chuva começa (só variável, opcional). */
  rainStartMin?: number;
  /** Minuto da sessão em que a chuva termina (só variável, opcional). */
  rainEndMin?: number;
  /** Modo do clima: automático (dinâmico) ou manual (etapas). */
  weatherMode?: SessionWeatherMode;
  /** Etapas climáticas (só quando weatherMode é "manual"). */
  manualSteps?: ManualWeatherStep[];
}

/** Sessões de treino livre (as únicas com configuração). */
export type PracticeSessionName = "TL1" | "TL2" | "TL3";

/** Configuração de cada treino livre, independente por sessão. */
export interface PracticeConfigs {
  TL1: PracticeConfig;
  TL2: PracticeConfig;
  TL3: PracticeConfig;
}

/** Uma etapa da sequência climática manual: a partir do minuto
 *  `atMin` da sessão vale esta condição (com estas temperaturas e
 *  intensidade de chuva). A primeira etapa deve começar no minuto 0. */
export interface ManualWeatherStep {
  /** Minuto da sessão em que a etapa começa (0 = início). */
  atMin: number;
  /** Condição do céu a partir deste minuto. */
  cond: WeatherCond;
  /** Intensidade da chuva 0–100 (só quando cond é "chuva"). */
  rain: number;
  /** Temperatura do ar (°C, 10–40). */
  airTemp: number;
  /** Temperatura da pista (°C, 15–60). */
  trackTemp: number;
}

/** Como o clima de uma sessão é configurado: automático (dinâmico,
 *  o modo variável existente) ou manual (sequência de etapas). */
export type SessionWeatherMode = "auto" | "manual";

/** Clima de uma sessão de qualificação, sprint ou corrida. */
export interface SessionWeather {
  mode: SessionWeatherMode;
  /** Preset usado no modo automático. */
  preset: PracticeWeatherPreset;
  /** Temperatura do ar no início da sessão (°C, 10–40). */
  airTemp: number;
  /** Temperatura da pista no início da sessão (°C, 15–60). */
  trackTemp: number;
  /** Intensidade da chuva 0–100 (vale quando chove). */
  rainIntensity: number;
  /** Probabilidade de chuva 0–100 (só no modo automático variável). */
  rainProbability: number;
  /** Minuto em que a chuva começa (só automático variável, opcional). */
  rainStartMin?: number;
  /** Minuto em que a chuva termina (só automático variável, opcional). */
  rainEndMin?: number;
  /** Etapas climáticas (só no modo manual). */
  steps?: ManualWeatherStep[];
}

/** Configuração de uma sessão de classificação (qualificação ou
 *  classificação sprint): duração e clima próprios. */
export interface QualyConfig {
  /** Duração da sessão em minutos (1–120). */
  durationMin: number;
  weather: SessionWeather;
}

/** Configuração de uma corrida (sprint ou principal): voltas e clima.
 *  `laps = 0` significa "voltas padrão do circuito". */
export interface RaceSessionConfig {
  /** Voltas (0 = padrão da pista, 1–200 = personalizado). */
  laps: number;
  weather: SessionWeather;
}

/** Formato do fim de semana. */
export type WeekendFormat = "traditional" | "sprint";

/** Uma sessão do calendário do fim de semana. `id` identifica a
 *  sessão no fim de semana (a classificação sprint usa a sessão
 *  "Qualy" com id "SQ"); `session` é o tipo que o motor executa. */
export interface WeekendCalendarEntry {
  id: string;
  session: SessionName;
  label: string;
  short: string;
  /** Sessão de sprint (classificação sprint / corrida sprint). */
  sprint?: boolean;
}

/** Configuração do fim de semana. Os treinos livres NÃO são
 *  duplicados aqui: usam as configurações existentes de
 *  `PracticeConfigs` (persistidas em `f1rc:practice-config`). */
export interface WeekendConfig {
  /** Índice da pista em TRACKS. */
  trackIndex: number;
  format: WeekendFormat;
  /** Classificação principal. */
  qualy: QualyConfig;
  /** Classificação sprint (só no formato com Sprint). */
  sprintQualy: QualyConfig;
  /** Corrida sprint (só no formato com Sprint). */
  sprint: RaceSessionConfig;
  /** Corrida principal. */
  race: RaceSessionConfig;
}

/** Resultado guardado de uma sessão do fim de semana: a ordem final
 *  (chaves "ti-di") na classificação da sessão. */
export interface WeekendSessionResult {
  /** id da entrada do calendário ("TL1", "SQ", "SPRINT", "Q", "RACE"). */
  id: string;
  session: SessionName;
  order: string[];
  /** Classificação e tempos de cada etapa (Q1, Q2 e Q3), quando aplicável. */
  qualifyingStages?: QualyStageResult[];
}

/** Snapshot imutável de uma etapa de classificação. */
export interface QualyStageResult {
  stage: 1 | 2 | 3;
  order: string[];
  times: Record<string, number | null>;
  laps: Record<string, number[]>;
}

/** Estado de um fim de semana (persistido em `f1rc:weekend`). */
export interface WeekendState {
  config: WeekendConfig;
  /** Índice da sessão atual no calendário. */
  currentIndex: number;
  results: WeekendSessionResult[];
  /** Em andamento (false = pausado/concluído, mas salvo). */
  active: boolean;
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
  /** Modo de condução Skill escolhido manualmente pelo usuário. */
  skill: DriverSkill;
  /** Ritmo efetivo/manual, separado da Skill. */
  pace?: DriverPace;
  gridPos?: number;
  strategy?: Tyre[];
  startDelay?: number;
  /** Programa de treino livre (só em TL1/TL2/TL3). */
  pr?: PracticeState;
  /** Deslocamento lateral da vaga no grid (em larguras de pista):
   *  -0,35 = lado esquerdo, +0,35 = lado direito. Só vale parado no
   *  grid da corrida (p < 0); ao andar, o carro volta à linha central. */
  gridLat?: number;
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
  /** Ordem manual da classificação em treino (chaves "ti-di"); null = ordem natural. */
  manualOrder?: string[] | null;
  /** Etapa e pilotos ativos da classificação eliminatória. */
  qualyStage: 0 | 1 | 2 | 3;
  qualyDurationMin: number;
  qualyParticipants: string[];
  qualyStages: QualyStageResult[];
  qualyFinalOrder: string[] | null;
  /** Aderência da pista (0–1): 0 no reset, cresce com as voltas
   *  completadas na sessão e cai quando chove (pista lavada). Vale
   *  até ~0,4 s por volta em paceForLap. */
  grip: number;
}
