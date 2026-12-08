// Alteração manual de posições (treino livre e corrida).
// As posições são derivadas, não armazenadas — por isso a solução é
// diferente por tipo de sessão:
// - Corrida: a posição vem do progresso na pista (p). Mover um piloto =
//   ajustar p/floor (troca ou inserção com um épsilon de volta). O ritmo
//   (lt), os tempos registrados e o sorteio não são tocados; tráfego, DRS,
//   gaps, canvas, chegada e pontos leem p e continuam coerentes.
// - Treino: a ordem vem da melhor volta, que não pode ser tocada. Mover =
//   guardar uma ordem manual de exibição, aplicada em order(). Os tempos
//   continuam sendo registrados normalmente; limpar volta à ordem natural.
import { S, clamp } from "./engine";
import type { Car } from "../types";

/** Chave de um carro ("ti-di"), usada na ordem manual. */
export const carKey = (c: Car): string => `${c.ti}-${c.di}`;

/** Épsilon de volta para inserir um carro à frente de outro (o mesmo do mergulho de ultrapassagem). */
const EPS = 0.0006;

/** Carros que podem ser movidos manualmente. Em corrida, abandonados e finalizados ficam de fora. */
export function movableCars(): Car[] {
  if (S.type === "race")
    return S.cars.filter((c) => !c.retired && !c.fin);
  return [...S.cars];
}

/** A ordem manual está ativa? (só existe em sessões não-corrida.) */
export function hasManualOrder(): boolean {
  return !!S.manualOrder && S.manualOrder.length > 0;
}

/** Volta à ordem natural (só tem efeito em treino; em corrida as mudanças já são físicas). */
export function clearManualOrder(): void {
  S.manualOrder = null;
}

/** Chaves da ordem exibida agora (manual, se ativa; senão a natural por melhor volta). */
export function currentOrderKeys(): string[] {
  if (S.manualOrder) return [...S.manualOrder];
  return [...S.cars]
    .sort((a, b) => (a.best ?? 1e9) - (b.best ?? 1e9))
    .map(carKey);
}

/** Move um carro para a posição desejada (1-based). */
export function moveCarToPosition(car: Car, targetPos: number): void {
  if (S.type === "race") moveCarToPositionRace(car, targetPos);
  else moveCarToPositionPractice(car, targetPos);
}

/** Troca as posições de dois carros. */
export function swapCars(a: Car, b: Car): void {
  if (a === b) return;
  if (S.type === "race") {
    // Só carros em atividade podem ser movidos em corrida.
    if (a.retired || a.fin || b.retired || b.fin) return;
    // Troca direta de progresso na pista (p e floor andam juntos).
    const pa = a.p;
    const fa = a.floor;
    a.p = b.p;
    a.floor = b.floor;
    b.p = pa;
    b.floor = fa;
  } else {
    const keys = currentOrderKeys();
    const ia = keys.indexOf(carKey(a));
    const ib = keys.indexOf(carKey(b));
    if (ia < 0 || ib < 0) return;
    keys[ia] = carKey(b);
    keys[ib] = carKey(a);
    S.manualOrder = keys;
  }
}

/** Corrida: insere o carro na posição desejada ajustando p/floor. */
function moveCarToPositionRace(car: Car, targetPos: number): void {
  const running = S.cars
    .filter((c) => !c.retired && !c.fin)
    .sort((a, b) => b.p - a.p);
  const idx = running.indexOf(car);
  if (idx < 0) return;
  const n = running.length;
  const pos = clamp(Math.round(targetPos), 1, n);
  if (pos - 1 === idx) return; // já está na posição
  const others = running.filter((c) => c !== car);
  const insertAt = pos - 1;
  let newP: number;
  if (insertAt <= 0) {
    // P1: logo à frente do líder atual.
    newP = others[0].p + EPS;
  } else if (insertAt >= others.length) {
    // Último: logo atrás do último.
    newP = others[others.length - 1].p - EPS;
  } else {
    // No meio: logo à frente do carro que vai ficar atrás dele.
    newP = others[insertAt].p + EPS;
  }
  // Nunca cruzar a linha de chegada por teletransporte: quem está a
  // menos de um épsilon da chegada termina a volta no próximo tick.
  newP = Math.min(newP, S.laps - 0.001);
  car.p = newP;
  // floor acompanha p: nenhuma volta é registrada nem pulada pelo salto —
  // a próxima volta só conta quando o carro cruzar a linha andando.
  car.floor = Math.floor(newP);
}

/** Treino: reordena a lista de exibição (os tempos não são tocados). */
function moveCarToPositionPractice(car: Car, targetPos: number): void {
  const keys = currentOrderKeys();
  const idx = keys.indexOf(carKey(car));
  if (idx < 0) return;
  const pos = clamp(Math.round(targetPos), 1, keys.length);
  if (pos - 1 === idx) return; // já está na posição
  keys.splice(idx, 1);
  keys.splice(pos - 1, 0, carKey(car));
  S.manualOrder = keys;
}
