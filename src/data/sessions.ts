// Sessões do fim de semana: nomes, tipos, durações e selos.
import type { SessionMeta, SessionName } from "../types";

export const SES: SessionName[] = ["TL1", "TL2", "TL3", "Qualy", "Sprint", "Corrida"];

export const SES_META: Record<SessionName, SessionMeta> = {
  TL1: { label: "Treino Livre 1", short: "TL1", type: "practice", dur: 60 * 60, badge: "TL1" },
  TL2: { label: "Treino Livre 2", short: "TL2", type: "practice", dur: 60 * 60, badge: "TL2" },
  TL3: { label: "Treino Livre 3", short: "TL3", type: "practice", dur: 60 * 60, badge: "TL3" },
  Qualy: { label: "Classificação", short: "QUALY", type: "qualy", dur: 18 * 60, badge: "QUALY" },
  Sprint: { label: "Sprint", short: "SPRINT", type: "race", badge: "SPRINT" },
  Corrida: { label: "Corrida", short: "RACE", type: "race", badge: "RACE" },
};
