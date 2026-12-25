// O único que `Soldiers` conhece das reações: junta quem lê os golpes, quem está em pé, quem está no chão e quem carrega. Sem regra própria, além dos tetos por quadro.
import { Amparo } from "./amparo.ts"; import { Apoio, Sacos, chaoDeDeitar } from "./apoio.ts"; import { Carga } from "./carga.ts"; import { Chao } from "./chao.ts"; import { EmPe } from "./empe.ts"; import { Golpes } from "./golpes.ts"; import { deitado } from "./levantar.ts";
import type { Cargas, DePe, Ev, Leitura, Meios, NoChao, Rag, Sim } from "./reacoes-tipos.ts";

const nada = () => {}, nao = () => false, nulo = () => null, zero = () => 0, vazio = () => undefined;
/** Desligado, o desenho é o de antes das reações. */
const PE: DePe = { comeca: nada, grau: () => 2, mira: (s) => s.act === "aim", alca: (_s, dy) => dy, alvo: nada, depois: nada, marca: nada, ativo: nao, soma: nulo, pousa: zero, susto: nao, assusta: zero, esquece: nada };
const CHAO: NoChao = { comeca: nada, pede: nao, ocupa: nao, cede: vazio, recebe: nao, cai: nao, alvo: nada, volta: nada, deita: nada, morre: vazio, esquece: nada, corpos: 0 };
const CARGA: Cargas = { comeca: nada, lugar: nulo, alvo: nada, depois: nada, pes: nulo, puxa: nao, padiola: nulo, mexe: nao, marca: nada, morre: vazio, esquece: nada, corpos: 0 };
/** Quem volta de pé ao hospital, o que `Soldiers` usa. */ type Amparos = Pick<Amparo, "comeca" | "lugar" | "mexe" | "leva" | "semArma" | "veste" | "morre" | "estado" | "esquece">;
const AMPARO: Amparos = { comeca: nada, lugar: nulo, mexe: nao, leva: nao, semArma: nao, veste: nada, morre: vazio, estado: nulo, esquece: nada };
const CALADA: Leitura = { golpes: [], estouros: [], salvas: [] };
const CORPOS = 20, CONTAS = 48; // por quadro

export class Reacoes {
  /** Quem está deitado, assentado no terreno. */ readonly apoio: Apoio; readonly golpes: Golpes; pe: DePe; chao: NoChao; carga: Cargas; /** Feridos de pé e os amigos que os levam. */ amparo: Amparos; /** Fração do passo da simulação já desenhada. */ alfa = 1; private todos: { pe: DePe; chao: NoChao; carga: Cargas; amparo: Amparos }; private m: Meios; private homens: number;
  /** Quem tem algo a perguntar neste quadro: 1 a `pe`, 2 a `carga`, 4 o susto que vence. */ readonly quem: Uint8Array;
  /** Quanto dos tetos vale: cai à metade quando o jogo não dá conta. */ private folga = 1; private ms = 16; private lento = 0;
  constructor(S: Sim, m: Meios, homens: number) { this.m = m; this.homens = homens; this.quem = new Uint8Array(homens); this.golpes = new Golpes(S); this.apoio = new Apoio(m, chaoDeDeitar((x, z) => m.chao(x, z), m.pile, new Sacos(S.ter))); const chao = new Chao(m); chao.apoio = this.apoio; this.pe = new EmPe(m, chao); this.chao = chao; const carga = new Carga(m, chao); this.carga = carga; this.amparo = new Amparo(m, { ocupa: (i) => chao.ocupa(i) || carga.mexe(i) }); carga.assentado = (i) => this.apoio.jaz(i); carga.caindo = (i) => this.apoio.mexe(i) && !this.apoio.jaz(i); carga.aPe = (i) => this.amparo.mexe(i); this.todos = { pe: this.pe, chao, carga, amparo: this.amparo }; }
  get ligado() { return this.pe === this.todos.pe; }
  set ligado(v: boolean) {
    this.liso = v; if (v === this.ligado) return; if (!v) for (let i = 0; i < this.homens; i++) this.esquece(i); else this.golpes.le([]); this.golpes.limpa(); this.quem.fill(0); // religado, não conta o que perdeu
    if (v) Object.assign(this, this.todos); else { this.pe = PE; this.chao = CHAO; this.carga = CARGA; this.amparo = AMPARO; }
  }
  /** O jogo diz a duração verdadeira de cada quadro: devagar por 2 s, os tetos caem à metade; folgado por 6 s, voltam. */
  ritmo(dt: number) { this.ms += (dt * 1000 - this.ms) * Math.min(1, dt * 2); const alvo = this.ms > 28 ? 0.5 : this.ms < 24 ? 1 : this.folga; if (alvo === this.folga) this.lento = 0; else if ((this.lento += dt) > (alvo < 1 ? 2 : 6)) { this.folga = alvo; this.lento = 0; } }
  /** Antes de os eventos serem apagados. Sem relógio: pode chegar em pausa. */
  sente(E: readonly Ev[]) { if (this.ligado) this.golpes.le(E); }
  /** Uma vez por quadro, antes de qualquer homem, quando as peças ainda são as do último desenho. */
  comeca(dt: number, parado: boolean, olho: { x: number; y: number; z: number } | null) {
    const q = this.m.quadro; q.alfa = this.alfa; q.dt = parado ? 0 : dt; q.parado = parado; q.n++; q.olho = olho; q.passos = Math.ceil(q.dt * 60 - 1e-6);
    const n = this.chao.corpos + this.carga.corpos, cabe = q.passos > 20 ? 0 : Math.floor(Math.min(CORPOS, CONTAS / Math.max(1, q.passos)) * this.folga); q.vagas = parado || q.passos > 10 ? 0 : Math.max(0, cabe - n); q.sobra = parado ? 0 : Math.max(0, n - cabe);
    this.pe.comeca(q, parado ? CALADA : this.golpes); this.chao.comeca(q); this.carga.comeca(q); this.amparo.comeca(q); if (this.ligado) this.apoio.comeca(q); if (!parado) this.golpes.limpa();
    this.quem.fill(0); this.pe.marca(this.quem); this.carga.marca(this.quem);
  }
  /** As peças dele, agora, não são só a pose: a arma se lê da malha. */
  mexeu(i: number) { return this.pe.ativo(i) || this.chao.ocupa(i) || this.carga.mexe(i) || this.amparo.mexe(i) || this.apoio.mexe(i); }
  /** Quanto a pose está deitada. */
  deitado(py: number, l: number) { return this.liso ? deitado(py, l) : py < 0.35 && Math.abs(l) > 0.75 ? 1 : 0; }
  /** Falso, a pose passa de deitada a em pé de um quadro para o outro, como antes. */ liso = true;
  /** Morreu: o corpo que já estava solto, se havia um. */
  morre(i: number): Rag | undefined { return this.chao.morre(i) ?? this.carga.morre(i) ?? this.amparo.morre(i); }
  /** A vaga mudou de dono, ou o homem saiu do campo. */
  esquece(i: number) { this.golpes.esquece(i); this.pe.esquece(i); this.chao.esquece(i); this.carga.esquece(i); this.amparo.esquece(i); this.apoio.esquece(i); }
}
