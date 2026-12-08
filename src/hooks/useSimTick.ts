import { useSyncExternalStore } from "react";
import { getSimVersion, subscribeSim } from "../simulation/simBus";

/** Re-renderiza o componente toda vez que a simulação emite uma atualização. */
export function useSimTick(): number {
  return useSyncExternalStore(subscribeSim, getSimVersion);
}
