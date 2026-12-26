// Deitar-se e levantar-se levam tempo. Quem se atira ao chão sob fogo fica ali um pouco; quem se levanta corre um lanço antes de poder deitar de novo.
import type { Soldier } from "./types.ts";

export const DEITA = { /** Segundos no chão antes de poder levantar-se. */ fica: 2.6, /** Segundos de pé antes de poder deitar-se de novo. */ lanco: 3, /** Duração de cada movimento: enquanto dura, não anda, não atira nem carrega. */ desce: 0.75, sobe: 0.95 };
const proprio = (s: Soldier) => 0.75 + 0.5 * ((s.seed * 53) % 1); // cada um no seu tempo
/** Ainda não descansou no chão o bastante (o medroso fica mais). */ const colado = (s: Soldier, t: number) => t - s.poseT < DEITA.fica * proprio(s) * (1.35 - 0.7 * s.brave);
const correu = (s: Soldier, t: number) => t - s.poseT < DEITA.lanco * proprio(s) * (0.65 + 0.7 * s.brave);
/** Acabou de se levantar: corre o seu lanço, mesmo sob fogo. */ export const emLanco = (s: Soldier, t: number) => s.pose !== 2 && correu(s, t);
/** Está no meio de se levantar. Com o inimigo em cima, é mais ligeiro. */
export const levanta = (s: Soldier, t: number) => s.pose !== 2 && t - s.poseT < DEITA.sobe * (s.foe ? 0.55 : 1);

/** Depois de decidir: `era` é a pose de antes. Segura a mudança que veio cedo demais e marca a hora da que valeu. */
export function assenta(s: Soldier, era: 0 | 1 | 2, t: number) {
  if ((era === 2) === (s.pose === 2)) return; const livre = s.st === "ok" && !s.foe && !s.up && !s.help && s.burn <= 0 && s.c.order.k !== "charge";
  if (era === 2) { if (livre && colado(s, t)) { s.pose = 2; s.low = false; s.gx = s.x; s.gz = s.z; if (s.act !== "load") s.act = "idle"; return; } }
  else if (livre && correu(s, t)) { s.pose = 1; return; }
  else if (s.v > 0.8) { const d = Math.min(0.7, s.v * 0.22); s.gx = s.x + Math.sin(s.face) * d; s.gz = s.z + Math.cos(s.face) * d; } // atira-se para a frente, com o embalo que trazia
  s.poseT = t;
}
