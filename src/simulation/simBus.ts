// Barramento simples de atualização da simulação para o React.
// A simulação muta o estado (S) fora do React; o loop e as ações chamam
// emitSim() e os componentes que usam useSimTick() renderizam de novo.
let version = 0;
const listeners = new Set<() => void>();

export function getSimVersion(): number {
  return version;
}

export function subscribeSim(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitSim(): void {
  version += 1;
  listeners.forEach((l) => l());
}
