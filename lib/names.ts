import { playsOf } from "./sim/band";
import type { Company, Soldier } from "./sim/types";

const FIRST = [["José", "João", "Antônio", "Manoel", "Francisco", "Joaquim", "Pedro", "Luiz", "Raimundo", "Benedito", "Vicente", "Felipe", "Inácio", "Domingos", "Severino", "Cipriano", "Bernardo", "Tomé", "Lourenço", "Firmino"], ["José", "Juan", "Pedro", "Francisco", "Ramón", "Blas", "Vicente", "Cayetano", "Dolores", "Bernardino", "Policarpo", "Eusebio", "Marcos", "Tomás", "Ignacio", "Basilio", "Gaspar", "Fermín", "Anselmo", "Roque"]];
const LAST = [["da Silva", "dos Santos", "Pereira", "de Souza", "do Nascimento", "Ferreira", "da Conceição", "Alves", "Ribeiro", "de Oliveira", "Barbosa", "Gomes", "de Jesus", "Teixeira", "Moreira", "Cardoso", "das Neves", "Rocha", "Bezerra", "Nogueira", "Machado", "Correia", "Pinto"], ["Benítez", "Giménez", "Ayala", "Cabral", "Ortiz", "Villalba", "Duarte", "Rojas", "Ojeda", "Cáceres", "Báez", "Insfrán", "Acosta", "Yegros", "Aquino", "Franco", "Melgarejo", "Vera", "Romero", "Candia", "Escobar", "Fretes", "Ibarra"]];
/** Nome inventado, sempre o mesmo para o mesmo homem. */
export const nameOf = (s: Soldier) => { const n = s.name >>> 0, F = FIRST[s.side], L = LAST[s.side]; return `${F[(n * 13 + (n >> 5)) % F.length]} ${L[(n * 7 + (n >> 3)) % L.length]}`; };
const PART: [number, string][] = [[1, "na cabeça"], [2, "no braço esquerdo"], [4, "no braço direito"], [8, "na perna esquerda"], [16, "na perna direita"]];
/** O que ele já passou, numa frase. */
export function story(s: Soldier): string {
  const L = PART.filter(([b]) => s.scar & b).map((p) => p[1]), out: string[] = [];
  if (s.tours) out.push(`Ferido ${L.join(" e ")}, voltou do hospital ${s.tours === 1 ? "uma vez" : `${s.tours} vezes`}`); else out.push("Nunca foi ao hospital");
  out.push(s.kills ? `${s.kills} ${s.kills === 1 ? "adversário posto" : "adversários postos"} fora de combate` : "nenhum adversário abatido"); return out.join("; ") + ".";
}
export const stateOf = (s: Soldier) => (s.st === "down" ? "Caído, à espera de socorro" : s.st === "evac" ? "No hospital" : s.st === "dead" ? "Morto" : s.st === "rout" ? "Fugindo" : s.st === "sur" ? (s.v > 0.1 ? "Rendido, levado sem armas ao cercado inimigo" : "Prisioneiro") : s.off?.st === "on" && s.off.k === "dormir" ? "Dormindo" : s.off?.k === "dormir" ? "Indo dormir" : s.off ? (s.off.st === "on" ? "Comendo" : "Indo buscar comida") : s.gun ? "Servindo num canhão" : s.up ? "A cavalo" : s.c.band ? `Músico, ${playsOf(s)}` : s.rank === 1 ? "Capitão" : s.rank === 2 ? "Porta-bandeira" : "Em combate");

/** Situação da companhia para os rótulos: se a maior parte dorme, é isso que importa. */
export const statusOf = (c: Company) => (c.asleep > c.active / 2 ? "Dormindo" : c.status);
