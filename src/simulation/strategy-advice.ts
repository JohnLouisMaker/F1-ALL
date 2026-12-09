// Recomendação da IA de estratégia para um piloto ("o que fazer").
// Lógica única, usada pelo painel flutuante de controle do piloto e
// pelo card de detalhe — um só lugar, para os dois nunca divergirem.
// Baseada no modo de condução, desgaste, volta e proximidade simulada.
import { S } from "./engine";
import type { Car } from "../types";

export function strategyAdvice(car: Car): string {
  if (car.retired || car.fin)
    return "Sem recomendação: piloto fora da disputa.";
  if (car.skill === "GERENCIANDO_PNEU")
    return "GERENCIANDO PNEU — preserva desgaste e temperatura, com perda de desempenho imediato.";
  if (car.skill === "PUSHING")
    return "PRESSIONANDO — buscando desempenho máximo; monitore desgaste, temperatura e erros.";
  if (car.pace === "EXCELENTE")
    return "Ritmo excelente — desempenho máximo, com desgaste maior dos pneus.";
  if (car.pace === "BOM")
    return "Ritmo bom — desempenho acima da média, com desgaste moderado.";
  if (car.pace === "RUIM" || car.pace === "PESSIMO")
    return "Ritmo baixo — preservando pneus, mas perdendo tempo por volta.";
  const rival = [...S.cars]
    .filter((c) => c !== car && !c.retired && !c.fin)
    .sort((a, b) => Math.abs(a.p - car.p) - Math.abs(b.p - car.p))[0];
  const gap = rival ? Math.abs(rival.p - car.p) : null;
  if (car.wear > 0.75)
    return "Desgaste elevado — a IA recomenda preservar o pneu ou planejar uma parada.";
  if (gap !== null && gap < 0.025)
    return "Piloto próximo — a IA avalia oportunidade, mas não força uma ultrapassagem.";
  if (car.wear > 0.45)
    return "Desgaste moderado — a IA reavalia o ritmo na próxima volta.";
  return "Desgaste baixo — o piloto pode manter o ritmo atual.";
}
