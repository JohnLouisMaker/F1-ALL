// Diretor de prova: decide bandeiras, safety car e VSC.
import { events, startSafetyCar, startVSC } from "../simulation/events";
import type { Car, SessionState } from "../types";

// Chamado quando um carro abandona: nem todo acidente neutraliza a prova.
export function directorOnRetirement(car: Car, _lap: number, reason: string): void {
  const r = Math.random();
  if (r < 0.45) startSafetyCar(`${reason} · ${car.code}`, 2 + Math.floor(Math.random() * 2));
  else if (r < 0.7) startVSC(`${reason} · ${car.code}`, 1 + Math.floor(Math.random() * 2));
}

// Checagem contínua: chance pequena de safety car por detritos na pista.
export function directorRandomCheck(S: SessionState, dt: number): void {
  if (S.type !== "race" || S.ended) return;
  if (events.sc || events.vsc) return;
  if (Math.random() < dt * 0.000012) {
    if (Math.random() < 0.6) startSafetyCar("Detritos na pista", 2);
    else startVSC("Detritos na pista", 1);
  }
}
