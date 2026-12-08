// Agente de pit: decide a janela de parada (desgaste, safety car, fim de prova).
import type { Car } from "../types";

export interface PitContext {
  lap: number;
  laps: number;
  underSC: boolean;
  underVSC: boolean;
}

export function shouldPit(car: Car, ctx: PitContext): boolean {
  if (car.stops >= 2) return false;
  if (ctx.lap > ctx.laps - 4) return false;
  // Com safety car o pit é barato: vale antecipar com desgaste alto.
  if (ctx.underSC && car.wear >= 0.55 && ctx.lap > 2) return true;
  if (car.wear >= 1) return true;
  return false;
}

// Tempo perdido no pit (segundos). Com safety car o pelotão está lento,
// então a parada custa bem menos.
export function pitLossSeconds(underSC: boolean): number {
  return underSC ? 11 + Math.random() * 2 : 19.5 + Math.random() * 3;
}
