// Agente de ultrapassagem: DRS e "mergulhos" que influenciam os gaps.

// DRS: a menos de 1s do carro da frente, o perseguidor ganha ritmo.
// Devolve 0..1 (1 = colado no carro da frente).
export function drsFactor(gapSeconds){
  if(gapSeconds == null || gapSeconds <= 0 || gapSeconds >= 1) return 0;
  return Math.max(0, Math.min(1, 1 - gapSeconds));
}

// Chance de uma ultrapassagem de fato por sub-passo da simulação.
// Só acontece a menos de 0,35s do carro da frente e com ritmo mais rápido.
// dt é o passo de simulação em segundos de corrida.
export function overtakeLunge(car, ahead, gapSeconds, dt){
  if(!ahead || gapSeconds == null || gapSeconds > 0.35) return false;
  const speedEdge = Math.max(0, ahead.lt - car.lt);
  const rate = 0.003 + Math.min(0.008, speedEdge * 0.015);
  return Math.random() < rate * dt * 4;
}
