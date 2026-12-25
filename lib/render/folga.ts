// Qualidade automática: observa o ritmo dos quadros e, quando o computador não acompanha, descobre quem atrasa.
// Se é a placa de vídeo, a imagem do campo encolhe um pouco; se é o processador, os soldados distantes são desenhados com menos trabalho. Volta ao normal quando sobra folga.
// Aqui só há contas: quem muda o desenho é o `Game`. A batalha não sabe que isto existe.

/** Lado da imagem do campo em cada passo, em parte do normal. */
export const PASSOS = [1, 0.88, 0.77, 0.67, 0.58];
/** Último nível de alívio do processador (o que cada um muda está em `ALIVIO`, em detail.ts). */
export const ULTIMO = 2;
type Quem = "placa" | "processador"; const outro = (q: Quem): Quem => (q === "placa" ? "processador" : "placa");
/** Quantas vezes o quadro da tela: acima disto a janela é lenta (menos de 52 FPS numa tela de 60 Hz ou mais); abaixo do outro, é boa. */
const LENTO = 1.15, BOM = 1.066, QUADRO = 16.7, /** Ms por quadro: abaixo de 36 FPS, já com tudo reduzido, o jogo sugere outro nível gráfico. */ PESADO = 28;
/** Folga pedida antes de devolver qualidade: ms por quadro previstos na placa e gastos no processador. */
const CABE = { placa: 13, processador: 11 };

export class Folga {
  /** Passo da imagem (0 é inteira) e nível de alívio do processador. */
  nivel: Record<Quem, number> = { placa: 0, processador: 0 };
  /** O computador não acompanha nem com tudo reduzido. */ pesado = false;
  private T: number[] = []; private C: number[] = []; private G: number[] = []; private soma = 0; private pausa = 2000; private ruins = 0; private boas = 0; private sofre = 0; private rel = 0; private longos = 0; /** Ms entre dois quadros que a tela mostra. Só passa de 1/60 s quando se prova que é ela, ou o navegador poupando bateria, que segura o jogo. */ private tela = QUADRO;
  /** Redução em prova: se o ritmo não melhora, ela não era a culpada e volta atrás. */ private prova: { q: Quem; de: number; antes: number; janelas: number } | null = null;
  private preso: Record<Quem, number> = { placa: 0, processador: 0 }; private pena: Record<Quem, number> = { placa: 60, processador: 60 }; private calma: Record<Quem, number> = { placa: 0, processador: 0 }; private subiu: Record<Quem, number> = { placa: -1e9, processador: -1e9 };
  get escala() { return PASSOS[this.nivel.placa]; }
  get reduzido() { return this.nivel.placa > 0 || this.nivel.processador > 0; }
  /** Não julga os próximos `ms`: a partida acaba de abrir, o nível mudou, a janela mudou de tamanho. */
  espera(ms = 2000) { this.pausa = Math.max(this.pausa, ms); this.limpa(); }
  /** Volta à qualidade inteira e esquece o que aprendeu. */
  recomeca() { Object.assign(this, new Folga()); this.T = []; this.C = []; this.G = []; }
  private limpa() { this.T.length = this.C.length = this.G.length = 0; this.soma = 0; }
  /** Um quadro que passou: ms desde o anterior, ms que o processador trabalhou e, quando o navegador mede, ms da placa. Verdadeiro: a qualidade mudou. */
  quadro(ms: number, cpu: number, gpu: number | null): boolean {
    if (ms <= 400) this.longos = 0; else if (++this.longos < 3) return false; else ms = Math.min(ms, 2000); // outra aba, ou uma parada só, não é ritmo; três seguidas são
    if (this.pausa > 0) { this.pausa -= ms; return false; }
    this.T.push(ms); this.C.push(cpu); if (gpu !== null) this.G.push(gpu); this.soma += ms; if (this.soma < 1000 || this.T.length < 8) return false;
    const m = media(this.T), firme = regular(this.T), c = media(this.C), g = this.G.length ? media(this.G) : null; this.rel += this.soma / 1000; this.limpa(); return this.julga(m, c, g, firme);
  }
  private muda(q: Quem, n: number) { this.nivel[q] = n; this.ruins = this.boas = 0; this.pausa = 250; return true; }
  private cheio(q: Quem) { return this.nivel[q] >= (q === "placa" ? PASSOS.length - 1 : ULTIMO); }
  private julga(m: number, c: number, g: number | null, firme: boolean): boolean {
    const maior = Math.max(c, g ?? 0); if (m < this.tela * 0.95) this.tela = Math.max(QUADRO, m); else if (firme && g !== null && maior < 14 && m > QUADRO * BOM) this.tela = m; // quadros iguaizinhos e todos com folga: é o passo da tela
    const p = this.prova, culpa = c + (g ?? 0) > m * 0.6, bom = this.tela * BOM;
    if (p) {
      if (m < p.antes * 0.95 || m <= bom) { this.prova = null; this.pena[p.q] = 60; } // ajudou: fica
      else if (++p.janelas < 2) return false;
      else if (this.nivel[p.q] === p.de + 1 && !this.cheio(p.q)) { p.janelas = 0; return this.muda(p.q, p.de + 2); } // em tela de 60 Hz um passo só pode não aparecer
      else { this.prova = null; if (firme && maior < m * 0.75 && Math.abs(m - p.antes) < p.antes * 0.03) this.tela = m; this.preso[p.q] = this.rel + this.pena[p.q]; this.pena[p.q] = Math.min(600, this.pena[p.q] * 2); return this.muda(p.q, p.de); }
    }
    this.sofre = m > Math.max(PESADO, this.tela * 1.5) && (maior > m * 0.8 || c + (g ?? 0) > m * 0.9 || (g === null && this.cheio("placa"))) ? this.sofre + 1 : 0; if (!this.sofre) this.pesado = false;
    if (m > this.tela * LENTO) {
      this.boas = 0; if (++this.ruins < 2 && m < this.tela * 2) return false;
      // o maior dos dois tempos aponta quem atrasa (o da placa inclui a espera pelo processador, e só vale se passar dele); sem a medida da placa, um processador folgado a denuncia. Se os dois juntos trabalham pouco, é a tela que é lenta
      if (g !== null && !culpa) return false; let q: Quem = g !== null ? (g > c * 1.15 ? "placa" : "processador") : c > m * 0.7 ? "processador" : "placa";
      const pode = (k: Quem) => !this.cheio(k) && this.rel >= this.preso[k] && (k === "processador" ? c > m * 0.5 : g === null || g > m * 0.4); if (!pode(q)) q = outro(q);
      if (!pode(q)) { this.pesado = this.sofre >= 8; return false; }
      if (this.rel - this.subiu[q] < 25) this.calma[q] = Math.min(320, Math.max(20, this.calma[q] * 2)); // devolveu cedo demais: da próxima vez espera mais
      this.subiu[q] = -1e9; this.prova = { q, de: this.nivel[q], antes: m, janelas: 0 }; return this.muda(q, this.nivel[q] + 1);
    }
    this.ruins = 0; this.pesado = false; if (m > bom || !this.reduzido) { this.boas = 0; return false; }
    this.boas++; const n = this.nivel, sobe = (q: Quem) => { this.subiu[q] = this.rel; return this.muda(q, n[q] - 1); };
    if (n.placa && this.boas >= Math.max(g !== null && g * (PASSOS[n.placa - 1] / PASSOS[n.placa]) ** 2 < CABE.placa ? 4 : 20, this.calma.placa)) return sobe("placa"); // sem certeza de que cabe, tenta depois de 20 s de folga
    if (n.processador && this.boas >= Math.max(6, this.calma.processador) && c < CABE.processador) return sobe("processador");
    return false;
  }
}
/** Quase todos os quadros duram o mesmo. */
function regular(L: number[]) { const a = [...L].sort((x, y) => x - y), p = (k: number) => a[Math.floor(a.length * k)]; return p(0.9) - p(0.1) < p(0.5) * 0.08; }
/** Média sem os 5% mais lentos: um tranco isolado não é o ritmo do jogo. */
function media(L: number[]) { const a = [...L].sort((x, y) => x - y), n = Math.max(1, Math.floor(a.length * 0.95)); let s = 0; for (let i = 0; i < n; i++) s += a[i]; return s / n; }

/** Tempo da placa de vídeo, quando o navegador deixa medir: um quadro a cada seis, lido depois, sem fazer ninguém esperar. */
export class Cronometro {
  private gl: WebGL2RenderingContext; private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null; private fila: WebGLQuery[] = []; private aberta: WebGLQuery | null = null; private n = 0;
  constructor(gl: WebGL2RenderingContext) { this.gl = gl; this.ext = gl.getExtension("EXT_disjoint_timer_query_webgl2"); }
  /** Existe medida neste navegador. */ get mede() { return !!this.ext; }
  comeca() { if (!this.ext || this.aberta || ++this.n % 6 || this.fila.length > 3) return; const q = this.gl.createQuery(); if (!q) return; this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q); this.aberta = q; }
  acaba() { if (!this.aberta) return; this.gl.endQuery(this.ext!.TIME_ELAPSED_EXT); this.fila.push(this.aberta); this.aberta = null; }
  /** A medida mais antiga que ficou pronta, em ms; nulo se não há. */
  le(): number | null {
    const q = this.fila[0], gl = this.gl; if (!q || !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return null; this.fila.shift(); const ruim = gl.getParameter(this.ext!.GPU_DISJOINT_EXT), v = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); return ruim || !(v > 0) ? null : v;
  }
  solta() { this.acaba(); for (const q of this.fila) this.gl.deleteQuery(q); this.fila.length = 0; }
}
