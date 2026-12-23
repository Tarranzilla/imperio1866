import type { Pose } from "./figuras";
/** Vinte figuras do estudo, dez de cada exército. */
export const ELENCO: Record<string, { f: unknown; pose: () => Pose; yaw?: number }>;
