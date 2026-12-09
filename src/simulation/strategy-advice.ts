// Recomendação da IA de estratégia para um piloto ("o que fazer").
// Lógica única, usada pelo painel flutuante de controle do piloto e
// pelo card de detalhe — um só lugar, para os dois nunca divergirem.
// Baseada só em desgaste do pneu, volta e proximidade simulada.
import { S } from "./engine";
import type { Car } from "../types";

export function strategyAdvice(car: Car): string {
  if (car.retired || car.fin)
    return "Sem recomendação: piloto fora da disputa.";
  const rival = [...S.cars]
    .filter((c) => c !== car && !c.retired && !c.fin)
    .sort((a, b) => Math.abs(a.p - car.p) - Math.abs(b.p - car.p))[0];
  const gap = rival ? Math.abs(rival.p - car.p) : null;
  if (car.wear > 0.75)
    return "GERENCIAR — desgaste elevado; considere preservar o pneu ou planejar parada.";
  if (gap !== null && gap < 0.025)
    return "ATACAR — há um piloto próximo. Oportunidade potencial; confirme posição e condições.";
  if (car.wear > 0.45)
    return "MÉDIO — desgaste moderado. Preserve ritmo e reavalie após a próxima volta.";
  return "FORTE — desgaste baixo. Pode manter pressão, sem garantia de ultrapassagem.";
}
