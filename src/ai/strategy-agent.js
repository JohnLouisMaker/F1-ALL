// Agente de estratégia: escolhe os stints e os compostos de cada carro.

// Plano de paradas a partir do composto de largada e do total de voltas.
export function planStrategy(startTyre, totalLaps){
  if(totalLaps <= 20) return startTyre === "S" ? ["M"] : ["S"];
  if(startTyre === "S") return ["M", "H"];
  if(startTyre === "M") return ["H", "S"];
  return ["S", "M"];
}

// Próximo composto do plano, conforme as paradas já feitas.
export function nextCompound(car){
  return car.strategy[Math.min(car.stops, car.strategy.length - 1)];
}
