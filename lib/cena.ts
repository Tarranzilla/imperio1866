// A cena ao vivo da página inicial: a batalha de verdade, com poucas companhias, repetindo os mesmos papéis diante de uma câmera que passeia devagar.
// O canhão atira para fora do quadro; atrás dele, colunas marcham e uma companhia cava. Quem sai do quadro volta ao começo.
import type { Sim } from "./sim/sim";
import type { Company } from "./sim/types";
import type { Gun } from "./sim/artillery";

/** O enquadramento da foto de capa: ponto olhado, distância, rumo e inclinação. Mudou aqui, refaça `public/inicio/capa.webp`. */
export const PLANO = { x: 238, z: 290, d: 14, yaw: -2.2, pitch: 0.15, hora: 16.2 } as const;
/** Onde a companhia cava, uma obra depois da outra (metros à frente da câmera e à direita do centro): uns 40 s cada. */
const OBRAS: [number, number][] = [[27, 8], [31, 16], [30, -13], [51, 5], [51, -16], [53, 27]];
const AX = -Math.sin(PLANO.yaw), AZ = -Math.cos(PLANO.yaw), CX = PLANO.x - AX * PLANO.d, CZ = PLANO.z - AZ * PLANO.d;
/** Ponto do chão a `f` metros da câmera e `r` metros à direita do centro do quadro. */
const no = (f: number, r: number): [number, number] => [CX + AX * f - AZ * r, CZ + AZ * f + AX * r];

/** Põe a companhia inteira, de armas prontas, num ponto fora do quadro. */
function poe(S: Sim, c: Company, x: number, z: number, h: number) {
  const s = Math.sin(h), k = Math.cos(h); c.trench = null; c.queue = []; c.works = []; c.noTrench = 1e9; c.mor = 90; c.sup = 0; c.watch = "vigilia";
  c.men.forEach((m, i) => { const a = ((i % 4) - 1.5) * 0.95, b = -Math.floor(i / 4) * 1.3, X = x + k * a + s * b, Z = z - s * a + k * b; S.discharge(m); Object.assign(m, { x: X, z: Z, px: X, pz: Z, gx: X, gz: Z, face: h, pface: h, hp: 1, load: 1, fat: 0, mor: 90, scar: 0, hurt: 0, tours: 0, away: false, sleep: 1, food: 1 }); });
  c.active = c.men.length; c.cx = c.gx = x; c.cz = c.gz = z; c.h = h;
}

interface Coluna { c: Company; de: [number, number]; ate: [number, number]; t: number }
export class Filme {
  private S: Sim; private colunas: Coluna[] = []; private cava: Company; private obra = 0; private peca: Gun; private t = 0; private lento = 0; private bomba = 7;
  constructor(S: Sim) {
    this.S = S; S.mode = "treino"; S.commanders.length = 0; S.dayOn = false; S.living = false; S.hour = PLANO.hora;
    for (const s of S.men) if (s.side === 1) s.st = "gone"; // o inimigo está fora do quadro: não precisa existir
    for (const g of S.art.guns) { S.art.cease(g); if (g.side) g.crew.forEach((s) => (s.gun = null)); else S.art.bombard(g, g.x - 6, 150); }
    this.peca = S.art.guns[0]; this.peca.t = 4;
    const [quatro, seis, onze] = S.bats; for (const c of quatro.co) for (const s of c.men) s.st = "gone";
    this.cava = seis.co[1];
    // atrás da vala passa uma fila de colunas; mais longe, outra, no sentido contrário
    for (const [c, f, q, volta] of [[seis.co[0], 40, 0.2], [seis.co[2], 40, 0.5], [seis.co[3], 40, 0.82], [onze.co[0], 64, 0.3, 1], [onze.co[1], 64, 0.62, 1]] as [Company, number, number, number?][]) {
      const r = f * 1.3 + 8, a = no(f, r), b = no(f, -r); this.solta({ c, de: volta ? b : a, ate: volta ? a : b, t: 0 }, q);
    }
    poe(S, this.cava, ...no(30, 9), Math.PI); this.manda();
  }
  /** Começa a marcha; `q` adianta a coluna no caminho, para o quadro já abrir cheio. */
  private solta(k: Coluna, q = 0) {
    const { c, de, ate } = k, h = Math.atan2(ate[0] - de[0], ate[1] - de[1]); poe(this.S, c, de[0] + (ate[0] - de[0]) * q, de[1] + (ate[1] - de[1]) * q, h);
    c.cur = "coluna"; this.S.order(c, "move", ate[0], ate[1], { face: h, form: "coluna" }); k.t = 0; if (!this.colunas.includes(k)) this.colunas.push(k);
  }
  /** A próxima vala. */
  private manda() { const c = this.cava; const [x, z] = no(...OBRAS[this.obra]); this.S.order(c, "entrench", x, z, { face: Math.PI, width: 24 }); this.obra++; }
  /** Um passo de `dt` segundos de batalha. */
  tick(dt: number) {
    const S = this.S; this.t += dt;
    if ((this.lento -= dt) > 0) return; this.lento = 0.5;
    for (const k of this.colunas) { k.t += 0.5; if (Math.hypot(k.c.cx - k.ate[0], k.c.cz - k.ate[1]) < 5 || k.t > 150) this.solta(k); }
    const T = this.cava.trench; if (T && this.obra < OBRAS.length && S.ter.done(T) >= 0.98) this.manda();
    if (this.t > this.bomba) { this.bomba = this.t + 9 + S.rng.next() * 9; const [x, z] = no(70 + S.rng.next() * 45, -20 + S.rng.next() * 50); S.events.push({ k: "boom", x, y: S.ter.at(x, z), z, on: "terra" }); } // só o clarão e a terra no ar: cratera a cada estouro desmancharia o campo
  }
  /** Câmera lenta em volta da peça: parte do quadro da foto e nunca se repete igual. */
  olha() {
    const t = this.t, a = Math.sin(t * 0.075), b = Math.sin(t * 0.047), v = Math.sin(t * 0.9) * 0.0016 + Math.sin(t * 1.7 + 1) * 0.0009;
    return { x: PLANO.x + b * 0.7, z: PLANO.z + b * 0.9, d: PLANO.d - 1.6 * (1 - Math.cos(t * 0.055)) / 2, yaw: PLANO.yaw + a * 0.13 + v, pitch: PLANO.pitch + 0.03 * (1 - Math.cos(t * 0.06)) / 2 + v * 0.6 };
  }
}
