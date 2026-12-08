// Eventos de corrida: abandonos, safety car e VSC. O estado vive aqui;
// quem decide quando neutralizar é o diretor de prova (ai/race-director.js).
import { TEAMS } from "../data/teams.js";

export const events = { sc: false, vsc: false, lapsLeft: 0, reason: "" };

export function resetEvents(){
  events.sc = false; events.vsc = false; events.lapsLeft = 0; events.reason = "";
}
export function startSafetyCar(reason, laps = 3){
  events.sc = true; events.vsc = false; events.lapsLeft = laps; events.reason = reason;
}
export function startVSC(reason, laps = 2){
  events.sc = false; events.vsc = true; events.lapsLeft = laps; events.reason = reason;
}
export function endNeutralisation(){
  events.sc = false; events.vsc = false; events.lapsLeft = 0; events.reason = "";
}
// Chamado a cada volta do líder enquanto houver neutralização ativa.
export function tickNeutralisation(){
  if(!events.sc && !events.vsc) return;
  events.lapsLeft -= 1;
  if(events.lapsLeft <= 0) endNeutralisation();
}

const DNF_REASONS = ["Falha mecânica", "Problema hidráulico", "Falha no motor", "Problema elétrico"];

// Sorteia um abandono por volta (mesma fórmula do original: carros mais fracos
// quebram mais). Devolve { reason } ou null.
export function maybeRetire(car, lap){
  const rel = 0.00032 + Math.pow(Math.max(0, 92 - TEAMS[car.ti].car), 2) * 4.5e-7;
  if(Math.random() < rel){
    return { reason: DNF_REASONS[Math.floor(Math.random() * DNF_REASONS.length)] };
  }
  return null;
}
