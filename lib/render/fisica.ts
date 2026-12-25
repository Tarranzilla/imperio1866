// Física de corpos articulados, sem motor externo: pontos ligados por distâncias (Verlet), para qualquer esqueleto.
// Quem descreve o corpo é o `Esqueleto`: pontos, ligações, juntas com limite, cápsulas que não se atravessam. O homem está em `ragdoll.ts` e o cavalo em `tombo.ts`.
// As juntas são ângulos, não batentes: perto do limite um freio cresce aos poucos, como músculo e tendão esticando, e uma tensão leve puxa para a postura neutra.
// Ao cair, os músculos ainda seguram a pose por um instante e cedem (`grip`). Com `mira`, essa pose pode mudar a cada quadro: é assim que a física se mistura a uma animação.
// Só gasta conta enquanto cai: parado, o corpo congela e vira relevo (`Pile`), sobre o qual os próximos caem e se empilham.
// Não depende de three nem da simulação: recebe pontos no mundo e devolve pontos no mundo.

export const PASSO = 1 / 60;
const H = PASSO, MU = 0.75, ITER = 6, hyp = Math.hypot;

export type V = [number, number, number];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V): V => { const l = hyp(a[0], a[1], a[2]) || 1e-6; return [a[0] / l, a[1] / l, a[2] / l]; };
export const RADS = Math.PI / 180;

/** a, b, distância e tipo: 0 fixa, 1 mínima, 2 máxima. */
export type Link = [number, number, number, 0 | 1 | 2];
/** Eixos de uma parte do tronco, tirados de quatro pontos. `y` e `x`: de um ponto a outro; `manda` diz qual dos dois fica exato quando não são perpendiculares. */
export interface Base { y: [number, number]; x: [number, number]; manda: "y" | "x" }
/** Junta que gira para todo lado (ombro, quadril, pescoço): um cone em volta de uma direção da base. `mid`: centro do cone; `rest`: postura neutra; `max` e `soft` em radianos. `tom`: quanto a tensão neutra puxa. */
export interface Ball { m: number; b: number; base: number; mid: V; rest: V; max: number; soft: number; len: number; tom?: number }
/** Dobradiça (joelho, cotovelo): dobra num sentido só, para a frente da base (`s` = 1) ou para trás (-1); `side` é quanto o plano dela gira para os lados. `livre`: o osso de cima gira em torno de si, e a junta dobra no plano em que já está. */
export interface Hinge { a: number; m: number; b: number; base: number; s: 1 | -1; lo: number; hi: number; soft: number; rest: number; side: number; len: number; livre?: boolean }
/** Cápsula. Ponta 0 (pontos a, b, peso de b), ponta 1 (pontos c, d, peso de d) e os dois raios. */
export type Cap = [number, number, number, number, number, number, number, number];
/** Contato com o chão num lugar do corpo que não é um ponto do esqueleto, como as costelas: a mistura de pontos (pesos de soma 1) e o raio. */
export interface Toco { q: [number, number][]; r: number }
export interface Esqueleto {
  n: number; /** Raio de contato de cada ponto com o chão. */ raio: number[]; /** Quanto cada ponto cede numa ligação: o tronco, pesado, cede menos. */ cede: number[]; elos: Link[]; bases: Base[]; bolas: Ball[]; dobras: Hinge[]; capas: Cap[]; /** Pares de cápsulas que podem se tocar. */ pares: [number, number][];
  /** Parte do giro de uma junta que cabe ao osso de baixo; o resto vai para o de cima, e o conjunto não ganha impulso. */ giro: (m: number, b: number) => number;
  /** O ar segura estes mais que os outros. */ leves?: number[]; /** Pontos que as pernas sustentam enquanto têm força, e os pés que as apoiam. */ apoiados: boolean[]; pes: number[]; /** Tocou o chão com um destes: caiu. */ quedas: number[];
  /** Freio do limite e o amortecimento dele, tensão neutra, amortecimento de toda junta e força de quem segura a pose. */ limite: number; freio: number; neutra: number; amorte: number; segura: number;
  /** O corpo parado visto como relevo: entre os pontos a e b, na fração u, com raio r. */ relevo: [number, number, number, number][];
  /** Tempo máximo de queda, em segundos. */ prazo?: number; /** Contas por passo de 1/60 s, e voltas da solução em cada uma: corpo pesado e rígido, que rola, pede mais contas com menos voltas. */ partes?: number; voltas?: number;
  /** Contatos a mais com o chão. */ tocos?: Toco[]; /** Atrito com o chão. */ atrito?: number; /** O máximo que um ponto anda por conta, em metros. */ teto?: number; /** Dorme quando nada anda mais que isto por passo, em metros. */ sono?: number; /** Quem está cravado em outra parte do corpo sai no máximo isto por conta, em metros. */ sai?: number;
}
/** Corpo em movimento que não é do mundo parado, como o cavalo por baixo do cavaleiro: uma cápsula e a velocidade dela. */
export interface Estorvo { a: V; b: V; r: number; v: V }

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
let near = new Int32Array(64), gap = new Float64Array(64);
/** Módulo de um vetor. `Math.hypot` arredonda diferente e custa bem mais; as quedas dos homens foram afinadas com ele. */
let raiz = false; const norma = (x: number, y: number, z: number) => (raiz ? Math.sqrt(x * x + y * y + z * z) : hyp(x, y, z));
/** Resultado do último `closest`: posição em cada cápsula, direção de b para a, distância e soma dos raios. */
let cs = 0, ct = 0, nx = 0, ny = 0, nz = 0, cd = 0, cr = 0;
function closest(CAPS: Cap[], p: Float32Array, i: number, l: number) {
  const I = CAPS[i], K = CAPS[l], a0 = I[0] * 3, a1 = I[1] * 3, a2 = I[3] * 3, a3 = I[4] * 3, iu = I[2], iv = I[5], b0 = K[0] * 3, b1 = K[1] * 3, b2 = K[3] * 3, b3 = K[4] * 3, ku = K[2], kv = K[5];
  const ax = p[a0] * (1 - iu) + p[a1] * iu, ay = p[a0 + 1] * (1 - iu) + p[a1 + 1] * iu, az = p[a0 + 2] * (1 - iu) + p[a1 + 2] * iu, bx = p[b0] * (1 - ku) + p[b1] * ku, by = p[b0 + 1] * (1 - ku) + p[b1 + 1] * ku, bz = p[b0 + 2] * (1 - ku) + p[b1 + 2] * ku;
  const ux = p[a2] * (1 - iv) + p[a3] * iv - ax, uy = p[a2 + 1] * (1 - iv) + p[a3 + 1] * iv - ay, uz = p[a2 + 2] * (1 - iv) + p[a3 + 2] * iv - az, vx = p[b2] * (1 - kv) + p[b3] * kv - bx, vy = p[b2 + 1] * (1 - kv) + p[b3 + 1] * kv - by, vz = p[b2 + 2] * (1 - kv) + p[b3 + 2] * kv - bz, rx = ax - bx, ry = ay - by, rz = az - bz;
  const a = ux * ux + uy * uy + uz * uz, e = vx * vx + vy * vy + vz * vz, f = vx * rx + vy * ry + vz * rz, c = ux * rx + uy * ry + uz * rz, b = ux * vx + uy * vy + uz * vz, den = a * e - b * b; cs = den > 1e-9 ? clamp((b * f - c * e) / den) : 0.5; ct = (b * cs + f) / (e || 1e-9);
  if (ct < 0) { ct = 0; cs = clamp(-c / (a || 1e-9)); } else if (ct > 1) { ct = 1; cs = clamp((b - c) / (a || 1e-9)); }
  nx = rx + ux * cs - vx * ct; ny = ry + uy * cs - vy * ct; nz = rz + uz * cs - vz * ct; cd = norma(nx, ny, nz); if (cd > 1e-5) { nx /= cd; ny /= cd; nz /= cd; } else { nx = 0; ny = 1; nz = 0; }
  cr = I[6] * (1 - cs) + I[7] * cs + K[6] * (1 - ct) + K[7] * ct;
}
/** As ligações e os tocos de um esqueleto em fila, para a conta correr sem saltar de lista em lista. */
interface Fila { a: Int32Array; b: Int32Array; l: Float64Array; t: Int32Array; ti: Int32Array; tj: Int32Array; tw: Float64Array; ts: Float64Array }
const filas = new WeakMap<Esqueleto, Fila>();
function fila(S: Esqueleto): Fila {
  let f = filas.get(S); if (f) return f; const T = S.tocos ?? [], q = T.flatMap((t) => t.q), ti = new Int32Array(T.length + 1); T.forEach((t, i) => (ti[i + 1] = ti[i] + t.q.length));
  f = { a: Int32Array.from(S.elos, (e) => e[0]), b: Int32Array.from(S.elos, (e) => e[1]), l: Float64Array.from(S.elos, (e) => e[2]), t: Int32Array.from(S.elos, (e) => e[3]), ti, tj: Int32Array.from(q, (e) => e[0]), tw: Float64Array.from(q, (e) => e[1]), ts: Float64Array.from(T, (t) => t.q.reduce((s, [j, w]) => s + w * w * S.cede[j], 0)) }; filas.set(S, f); return f;
}

/** Relevo dos corpos parados, em células de 25 cm. Consultar custa quatro buscas numa tabela, seja qual for o tamanho da pilha. */
export class Pile {
  private cell = new Map<number, { y: number; L: [number, number][] }>(); private own = new Map<number, number[]>();
  private key(i: number, k: number) { return k * 4096 + i; }
  /** Quantas células ocupadas tocam cada quadrado de 1 m: quase sempre zero, e então nem se procura. */ private bloco = new Uint16Array(1024 * 1024);
  private conta9(q: number, d: number) { const i = q & 4095, k = (q - i) / 4096; for (let c = k - 1; c <= k; c++) for (let a = i - 1; a <= i; a++) if (a >= 0 && c >= 0) this.bloco[(c >> 2) * 1024 + (a >> 2)] += d; }
  get size() { return this.own.size; }
  has(id: number) { return this.own.has(id); }
  add(id: number, p: Float32Array, k: number, relevo: Esqueleto["relevo"]) {
    this.remove(id); const keys: number[] = [], put = (x: number, y: number, z: number, r: number) => {
      const R = r + 0.08, top = y + r * 0.8; for (let c = Math.floor((z - R) * 4); c <= (z + R) * 4; c++) for (let a = Math.floor((x - R) * 4); a <= (x + R) * 4; a++) {
        if (a < 0 || c < 0 || hyp((a + 0.5) / 4 - x, (c + 0.5) / 4 - z) > R) continue; const q = this.key(a, c), o = this.cell.get(q); if (!o) { this.cell.set(q, { y: top, L: [[id, top]] }); this.conta9(q, 1); } else { o.L.push([id, top]); if (top > o.y) o.y = top; } keys.push(q); }
    };
    for (const [i, l, u, r] of relevo) { const a = i * 3, b = l * 3; put(p[a] + (p[b] - p[a]) * u, p[a + 1] + (p[b + 1] - p[a + 1]) * u, p[a + 2] + (p[b + 2] - p[a + 2]) * u, r * k); }
    this.own.set(id, keys);
  }
  remove(id: number) {
    const L = this.own.get(id); if (!L) return; this.own.delete(id);
    for (const q of L) { const o = this.cell.get(q); if (!o) continue; o.L = o.L.filter((e) => e[0] !== id); if (!o.L.length) { this.cell.delete(q); this.conta9(q, -1); } else o.y = Math.max(...o.L.map((e) => e[1])); }
  }
  /** Quanto os corpos se erguem acima do chão `g` neste ponto. */
  over(x: number, z: number, g: number) {
    if (!this.cell.size) return 0; const X = x * 4 - 0.5, Z = z * 4 - 0.5, a = Math.floor(X), c = Math.floor(Z), u = X - a, v = Z - c; if (a >= 0 && c >= 0 && a < 4095 && c < 4095 && !this.bloco[(c >> 2) * 1024 + (a >> 2)]) return 0; const q = (i: number, k: number) => { const o = this.cell.get(this.key(i, k)); return o ? Math.max(0, o.y - g) : 0; };
    return (q(a, c) * (1 - u) + q(a + 1, c) * u) * (1 - v) + (q(a, c + 1) * (1 - u) + q(a + 1, c + 1) * u) * v;
  }
}

type Chao = (x: number, z: number) => number;
let tags = 1;
/** Um corpo articulado: os pontos do esqueleto no mundo e a conta que os move. */
export class Articulado {
  readonly S: Esqueleto; p: Float32Array; o: Float32Array; tag = tags++; age = 0; still = false; drawn = false; k: number; private acc = 0; /** Colide consigo mesmo. */ solid = true; gravity = 1; /** Duração de uma conta, em segundos. */ readonly h: number;
  /** Corpos em movimento por perto, atualizados por quem os conhece. */ estorvos: Estorvo[] = [];
  /** Por quanto tempo os músculos ainda seguram a pose, em segundos. */ span = 0.4; /** Quanto cada dobradiça reage a dobrar além da postura neutra, em rad/s² por radiano: evita canela dobrada no ar de quem cai de bruços. */ estica: number[] | null = null; private born = 0; private nasceu = false; private touch = 0; protected calm = 0; protected was: Float32Array; private keep: V[] = []; private bent: number[] = []; /** Contato de cada ponto, e depois de cada toco: altura e normal do chão, quanto foi empurrado, e onde o chão foi lido. */ protected c: Float32Array; private leve: Float32Array; /** Força dos músculos imposta de fora, de 0 a 1; negativa: cedem sozinhos com o tempo. */ forca = -1;
  /** Parte do peso que cada ponto sente; nulo: segue as pernas do esqueleto. */ protected peso: Float32Array | null = null; /** Atrito de cada ponto, no lugar do comum. */ protected agarra: Float32Array | null = null; /** Quanto cada ligação está longe da medida certa; quem herda a pose de uma animação a desfaz aos poucos. */ protected sobra: Float32Array | null = null;
  /** Corpo de um vivo: não congela e não vira relevo. */ vivo = false; /** Quantos pontos estão presos. */ protected presos = 0; /** Quem prende pontos os repõe aqui, a cada volta da solução. */ protected segura() {}
  constructor(S: Esqueleto, k: number) {
    this.S = S; this.k = k; this.p = new Float32Array(S.n * 3); this.o = new Float32Array(S.n * 3); this.h = H / (S.partes ?? 1); this.c = new Float32Array((S.n + (S.tocos?.length ?? 0)) * 7); this.was = new Float32Array(S.bolas.length + S.dobras.length); this.leve = new Float32Array(S.n); for (const j of S.leves ?? []) this.leve[j] = 1;
    if (near.length < S.pares.length) { near = new Int32Array(S.pares.length); gap = new Float64Array(S.pares.length); }
  }
  set(j: number, x: number, y: number, z: number) { j *= 3; this.p[j] = this.o[j] = x; this.p[j + 1] = this.o[j + 1] = y; this.p[j + 2] = this.o[j + 2] = z; }
  /** Soma velocidade (m/s) a um ponto. */
  push(j: number, x: number, y: number, z: number) { const h = this.h; j *= 3; this.o[j] -= x * h; this.o[j + 1] -= y * h; this.o[j + 2] -= z * h; }
  all(x: number, y: number, z: number) { for (let j = 0; j < this.S.n; j++) this.push(j, x, y, z); }
  wake() { this.still = this.drawn = false; this.calm = 0; this.age = Math.min(this.age, 2); }
  /** Quanto os músculos ainda seguram, de 1 a 0. Com outra animação de base, é este peso que mistura física e movimento. */
  get grip() { if (this.forca >= 0) return this.forca; const u = 1 - (this.age - this.born) / this.span; return u <= 0 ? 0 : u * u * (3 - 2 * Math.min(1, u)); }
  /** Muda a pose que os músculos procuram: `q` são os pontos dela, em qualquer lugar do mundo, porque só os ângulos contam. */
  mira(q: Float32Array) { if (!this.nasceu) this.nasce(); const p = this.p, w = this.was.slice(); this.p = q; this.joints(0); this.p = p; this.was.set(w); }
  /** As juntas foram postas por fora: os limites partem outra vez de como elas estão. */ renasce() { this.nasceu = false; }
  private nasce() { this.nasceu = true; this.born = this.age; this.joints(0); }
  /** Chamado antes de cada conta, para quem tem músculos ou mais o que decidir; `n`: qual delas, no passo. */ protected ritmo(_n: number) {}
  /** Amortecimento a mais por passo; `caiu`: o tronco já tocou o chão. */ protected arrasto(caiu: boolean) { return caiu ? Math.min(0.07, Math.max(0, this.age - 1) * 0.03) : 0; }

  update(dt: number, at: Chao, pile: Pile) {
    this.acc = Math.min(this.acc + dt, H * 10); while (this.acc >= H && !this.still) { this.acc -= H; this.step(at, pile); }
    if (this.still && !pile.has(this.tag)) pile.add(this.tag, this.p, this.k, this.S.relevo);
  }
  /** Quantas contas `dt` vai pedir agora. */ passos(dt: number) { return Math.floor(Math.min(this.acc + dt, H * 10) / H); }
  /** Devolve os comprimentos a uma pose misturada de duas, parada onde está. */
  arruma(n = 6) { const { p, k, S } = this, W = S.cede; for (let e = 0; e < n; e++) for (const [a, b, len, kind] of S.elos) { if (kind) continue; const i = a * 3, q = b * 3, x = p[q] - p[i], y = p[q + 1] - p[i + 1], z = p[q + 2] - p[i + 2], d = hyp(x, y, z) || 1e-4, f = (d - len * k) / d / (W[a] + W[b]), u = f * W[a], v = f * W[b]; p[i] += x * u; p[i + 1] += y * u; p[i + 2] += z * u; p[q] -= x * v; p[q + 1] -= y * v; p[q + 2] -= z * v; } this.o.set(p); }
  /** Numa pose misturada: traz de volta as juntas que passaram do limite e tira cada parte de dentro das outras, aos poucos. Depois, `arruma`. */
  separa(n = 2) { this.o.set(this.p); this.joints(2); this.sweep(0); for (let i = 0; i < n; i++) this.apart(); }
  /** Resolve a queda de uma vez, quando não há tempo ou motivo para mostrá-la. */
  settle(at: Chao, pile: Pile) { for (let n = 0; n < 240 && !this.still; n++) this.step(at, pile); this.still = true; if (!pile.has(this.tag)) pile.add(this.tag, this.p, this.k, this.S.relevo); }

  /** Quanto do movimento de cada passo vale, de 1 a 0: para quem não acha repouso ir parando sem tranco. Só para quem faz mais de uma conta por passo. */ protected solta() { return 1; }
  private antes?: Float32Array;
  private step(at: Chao, pile: Pile) { const n = this.S.partes ?? 1; let mv = 0; if (n > 1) { const a = (this.antes ??= new Float32Array(this.p.length)), p = this.p; a.set(p); for (let i = 0; i < n; i++) this.conta(at, pile, i, n); const m = this.solta(); if (m < 1) for (let i = 0; i < a.length; i++) { const v = (p[i] - this.o[i]) * m; p[i] = a[i] + (p[i] - a[i]) * m; this.o[i] = p[i] - v; } for (let i = 0; i < a.length; i++) mv = Math.max(mv, Math.abs(p[i] - a[i])); } else mv = this.conta(at, pile, 0, 1); this.calm = mv < (this.S.sono ?? 0.006) ? this.calm + 1 : 0; if ((this.calm > 14 && this.age > 0.6) || this.age > (this.S.prazo ?? 6)) this.still = true; }
  /** Lê o chão, com os corpos parados, sob uma esfera: durante a solução ele é um plano. */
  private plano(b: number, x: number, y: number, z: number, r: number, at: Chao, pile: Pile) {
    const c = this.c, g = at(x, z), over = pile.over(x, z, g); let h = g + over; c[b + 4] = 0; c[b + 5] = x; c[b + 6] = z;
    if (y - r > h + 0.3) { c[b] = -1e9; c[b + 1] = c[b + 3] = 0; c[b + 2] = 1; return; }
    if (over > 0 && h + r - y > 0.05) h = Math.max(g, y - r + 0.05); // dentro de outro corpo: sobe aos poucos, sem salto
    const s = 0.2, q = (X: number, Z: number) => { const y = at(X, Z); return y + pile.over(X, Z, y); }; let sx = (q(x + s, z) - q(x - s, z)) / (2 * s), sz = (q(x, z + s) - q(x, z - s)) / (2 * s); const m = hyp(sx, sz); if (m > 1.6) { sx *= 1.6 / m; sz *= 1.6 / m; }
    const n = 1 / hyp(sx, 1, sz); c[b] = h + r; c[b + 1] = -sx * n; c[b + 2] = n; c[b + 3] = -sz * n;
  }
  /** Uma conta (`i` de `n` no passo). Devolve quanto andou o ponto mais rápido. */
  private conta(at: Chao, pile: Pile, i: number, n: number) {
    const { p, o, c, k, S, leve, h, peso, sobra, agarra } = this, { n: NJ, raio: RAD, cede: W } = S, { a: LA, b: LB, l: LL, t: LT, ti, tj, tw, ts } = fila(S), G = 9.81 * (h * h), T = S.tocos ?? [], voltas = S.voltas ?? ITER, mu = S.atrito ?? MU, teto = S.teto ?? 0.2; if (!this.nasceu) this.nasce(); this.age += h;
    let caiu = false, foot = false; for (const j of S.quedas) if (c[j * 7 + 4] > 0) caiu = true; for (const j of S.pes) if (c[j * 7 + 4] > 0) foot = true;
    this.ritmo(i); const grip = this.grip, down = this.arrasto(caiu), stand = foot ? grip * 0.93 : 0; let a0 = 0.992 - down, a1 = 0.985 - down; if (n > 1) { a0 = Math.pow(a0, 1 / n); a1 = Math.pow(a1, 1 / n); } raiz = n > 1; this.joints(1); this.sweep(i);
    for (let j = 0; j < NJ; j++) { // anda e lê o chão uma vez por passo
      const a = j * 3, b = j * 7, d = leve[j] ? a1 : a0; for (let e = 0; e < 3; e++) { const q = p[a + e], v = (q - o[a + e]) * d; o[a + e] = q; p[a + e] = q + Math.max(-teto, Math.min(teto, v)); } p[a + 1] -= G * this.gravity * (peso ? peso[j] : S.apoiados[j] ? 1 - stand : 1); // enquanto as pernas aguentam, o tronco pesa menos
      if (i) c[b + 4] = 0; else this.plano(b, p[a], p[a + 1], p[a + 2], RAD[j] * k, at, pile);
    }
    for (let t = 0; t < T.length; t++) { const b = (NJ + t) * 7; if (i) { c[b + 4] = 0; continue; } let x = 0, y = 0, z = 0; for (let e = ti[t]; e < ti[t + 1]; e++) { const a = tj[e] * 3, w = tw[e]; x += p[a] * w; y += p[a + 1] * w; z += p[a + 2] * w; } this.plano(b, x, y, z, T[t].r * k, at, pile); }
    for (let it = 0; it < voltas; it++) {
      this.apart();
      if (it % 2 === 0) this.joints(2);
      for (let l = 0; l < LA.length; l++) {
        const a = LA[l], b = LB[l], len = LL[l], kind = LT[l], i = a * 3, q = b * 3, dx = p[q] - p[i], dy = p[q + 1] - p[i + 1], dz = p[q + 2] - p[i + 2], d = norma(dx, dy, dz) || 1e-4, L = sobra ? len * k + sobra[l] : len * k; if ((kind === 1 && d >= L) || (kind === 2 && d <= L)) continue;
        const wa = W[a], wb = W[b], f = (d - L) / d / (wa + wb) * (kind ? 0.5 : 1); // o tronco pesa mais que os membros
        p[i] += dx * f * wa; p[i + 1] += dy * f * wa; p[i + 2] += dz * f * wa; p[q] -= dx * f * wb; p[q + 1] -= dy * f * wb; p[q + 2] -= dz * f * wb;
      }
      if (this.estorvos.length) this.desvia(); if (this.presos) this.segura();
      for (let j = 0; j < NJ; j++) { const a = j * 3, b = j * 7; if (c[b] < -1e8) continue; const d = (p[a] - c[b + 5]) * c[b + 1] + (p[a + 1] - c[b]) * c[b + 2] + (p[a + 2] - c[b + 6]) * c[b + 3]; if (d < 0) { p[a] -= c[b + 1] * d; p[a + 1] -= c[b + 2] * d; p[a + 2] -= c[b + 3] * d; c[b + 4] -= d; } }
      for (let t = 0; t < T.length; t++) { const b = (NJ + t) * 7; if (c[b] < -1e8) continue; const X = c[b + 1], Y = c[b + 2], Z = c[b + 3], e0 = ti[t], e1 = ti[t + 1]; let d = -c[b + 5] * X - c[b] * Y - c[b + 6] * Z; for (let e = e0; e < e1; e++) { const a = tj[e] * 3; d += (p[a] * X + p[a + 1] * Y + p[a + 2] * Z) * tw[e]; } if (d >= 0) continue; c[b + 4] -= d; for (let e = e0; e < e1; e++) { const j = tj[e], a = j * 3, f = (-d / ts[t]) * tw[e] * W[j]; p[a] += X * f; p[a + 1] += Y * f; p[a + 2] += Z * f; } }
    }
    let mv = 0; const cola = 0.0006 / (n * n);
    for (let t = 0; t < T.length; t++) { const b = (NJ + t) * 7, hit = c[b + 4]; if (hit <= 0) continue; // atrito do toco, repartido entre os pontos que o levam
      let vx = 0, vy = 0, vz = 0; const e0 = ti[t], e1 = ti[t + 1]; for (let e = e0; e < e1; e++) { const a = tj[e] * 3, w = tw[e]; vx += (p[a] - o[a]) * w; vy += (p[a + 1] - o[a + 1]) * w; vz += (p[a + 2] - o[a + 2]) * w; }
      const m = vx * c[b + 1] + vy * c[b + 2] + vz * c[b + 3], tx = vx - m * c[b + 1], ty = vy - m * c[b + 2], tz = vz - m * c[b + 3], f = Math.min(1, (mu * hit + cola) / (hyp(tx, ty, tz) || 1e-6)); for (let e = e0; e < e1; e++) { const j = tj[e], a = j * 3, g = (tw[e] * W[j]) / ts[t]; o[a] += (tx * f + m * c[b + 1]) * g; o[a + 1] += (ty * f + m * c[b + 2]) * g; o[a + 2] += (tz * f + m * c[b + 3]) * g; } }
    for (let j = 0; j < NJ; j++) {
      const a = j * 3, b = j * 7, hit = c[b + 4]; if (hit > 0) { // atrito: segura no plano, escorrega na ladeira íngreme
        const vx = p[a] - o[a], vy = p[a + 1] - o[a + 1], vz = p[a + 2] - o[a + 2], n = vx * c[b + 1] + vy * c[b + 2] + vz * c[b + 3], tx = vx - n * c[b + 1], ty = vy - n * c[b + 2], tz = vz - n * c[b + 3], t = hyp(tx, ty, tz) || 1e-6, f = 1 - Math.min(1, ((agarra ? agarra[j] : mu) * hit + cola) / t);
        o[a] = p[a] - tx * f; o[a + 1] = p[a + 1] - ty * f; o[a + 2] = p[a + 2] - tz * f;
      }
      mv = Math.max(mv, hyp(p[a] - o[a], p[a + 1] - o[a + 1], p[a + 2] - o[a + 2]));
    }
    return mv;
  }
  /** Tira os pontos de dentro dos corpos em movimento e os arrasta um pouco com eles. */
  private desvia() {
    const { p, o, S, k, h } = this; for (const q of this.estorvos) {
      const ux = q.b[0] - q.a[0], uy = q.b[1] - q.a[1], uz = q.b[2] - q.a[2], l = ux * ux + uy * uy + uz * uz || 1e-9;
      for (let j = 0; j < S.n; j++) {
        const a = j * 3, x = p[a] - q.a[0], y = p[a + 1] - q.a[1], z = p[a + 2] - q.a[2], u = clamp((x * ux + y * uy + z * uz) / l), dx = x - ux * u, dy = y - uy * u, dz = z - uz * u, d = hyp(dx, dy, dz) || 1e-5, f = q.r + S.raio[j] * k - d; if (f <= 0) continue;
        const m = Math.min(0.06, f) / d; p[a] += dx * m; p[a + 1] += dy * m; p[a + 2] += dz * m; for (let e = 0; e < 3; e++) o[a + e] += (p[a + e] - q.v[e] * h - o[a + e]) * 0.06;
      }
    }
  }
  private dir(a: number, b: number): V { const p = this.p; return unit([p[b * 3] - p[a * 3], p[b * 3 + 1] - p[a * 3 + 1], p[b * 3 + 2] - p[a * 3 + 2]]); }
  /** Gira `b` em volta de `m`, `d` metros na direção `t`; o contrapeso vai para `m`, e o conjunto não ganha impulso. `soak`: 1 corrige a posição sem criar velocidade. */
  protected turn(m: number, b: number, t: V, d: number, soak: number) { const { p, o } = this, wb = this.S.giro(m, b); for (let e = 0; e < 3; e++) { const x = t[e] * d; p[b * 3 + e] += x * wb; p[m * 3 + e] -= x * (1 - wb); o[b * 3 + e] += x * wb * soak; o[m * 3 + e] -= x * (1 - wb) * soak; } }
  /** Os três eixos (X, Y, Z) de cada base do esqueleto, na pose atual. */
  private eixos(): [V, V, V][] {
    return this.S.bases.map(({ y, x, manda }) => { const Y = this.dir(y[0], y[1]), X = this.dir(x[0], x[1]), Z = unit(cross(X, Y)); return manda === "y" ? [cross(Y, Z), Y, Z] : [X, cross(Z, X), Z]; });
  }
  /** `mode` 0: guarda a pose que os músculos procuram; 1: forças (limite suave, postura neutra, músculos); 2: trava de segurança para quem passou do limite. */
  protected joints(mode: 0 | 1 | 2) {
    const { S, k, h: H } = this, HH = H * H, { limite: LIMIT, freio: BRAKE, neutra: TONE, amorte: DAMP, segura: HOLD } = S, F = this.eixos(), w = this.grip, tone = Math.max(0.5, 1 - this.age * 0.4);
    /** Aceleração angular que leva `v` a `to`, com o freio crescendo dentro da faixa `soft` antes de `hi` (e de `lo`). */
    const drive = (n: number, v: number, to: number, held: number, lo: number, hi: number, soft: number) => {
      const sp = Math.max(-30, Math.min(30, (v - this.was[n]) / H)); this.was[n] = v; let q = TONE * tone * (to - v) - DAMP * sp + w * (HOLD * (held - v) - 14 * sp);
      const a = Math.min(1.6, (v - hi + soft) / soft), b = Math.min(1.6, (lo + soft - v) / soft); if (a > 0) q -= LIMIT * a * a * a + BRAKE * a * Math.max(0, sp); if (b > 0) q += LIMIT * b * b * b + BRAKE * b * Math.max(0, -sp); return q;
    };
    S.bolas.forEach((j, n) => {
      const [A, B, C] = F[j.base], e = this.dir(j.m, j.b), out = (v: V): V => [A[0] * v[0] + B[0] * v[1] + C[0] * v[2], A[1] * v[0] + B[1] * v[1] + C[1] * v[2], A[2] * v[0] + B[2] * v[1] + C[2] * v[2]]; if (mode === 0) { this.keep[n] = [dot(e, A), dot(e, B), dot(e, C)]; const m = out(j.mid); this.was[n] = Math.acos(Math.max(-1, Math.min(1, dot(e, m)))); return; }
      const m = out(j.mid), c = Math.max(-1, Math.min(1, dot(e, m))), th = Math.acos(c), s = Math.max(1e-3, Math.sqrt(1 - c * c)), t: V = [(m[0] - e[0] * c) / s, (m[1] - e[1] * c) / s, (m[2] - e[2] * c) / s]; // rumo ao centro do cone
      if (mode === 2) { if (th > j.max) this.turn(j.m, j.b, t, Math.min(0.8, th - j.max) * 0.9 * j.len * k, 0.9); return; }
      const sp = Math.max(-30, Math.min(30, (th - this.was[n]) / H)), u = Math.min(1.6, (th - j.max + j.soft) / j.soft); this.was[n] = th; if (u > 0) this.turn(j.m, j.b, t, (LIMIT * u * u * u + BRAKE * u * Math.max(0, sp)) * HH * j.len * k, 0);
      const pull = (to: V, f: number) => { const q = dot(e, to), v: V = [to[0] - e[0] * q, to[1] - e[1] * q, to[2] - e[2] * q]; this.turn(j.m, j.b, v, f * HH * j.len * k, 0); }; pull(out(j.rest), TONE * tone * (j.tom ?? 1)); if (w > 0) pull(out(this.keep[n]), HOLD * w);
      const { p, o } = this, a = j.b * 3, b = j.m * 3, V: V = [p[a] - o[a] - p[b] + o[b], p[a + 1] - o[a + 1] - p[b + 1] + o[b + 1], p[a + 2] - o[a + 2] - p[b + 2] + o[b + 2]], al = dot(V, e); this.turn(j.m, j.b, [V[0] - e[0] * al, V[1] - e[1] * al, V[2] - e[2] * al], -DAMP * H, 0);
    });
    S.dobras.forEach((j, i) => {
      const n = S.bolas.length + i, [A, B] = F[j.base], u = this.dir(j.a, j.m), v = this.dir(j.m, j.b), d = -dot(B, u), q = dot(A, u) / Math.max(0.15, 1 + d); // o eixo da dobradiça acompanha o osso de cima desde a posição pendurada
      let h: V = [A[0] - q * (u[0] - B[0]), A[1] - q * (u[1] - B[1]), A[2] - q * (u[2] - B[2])]; const hu = dot(h, u); h = unit([(h[0] - u[0] * hu) * j.s, (h[1] - u[1] * hu) * j.s, (h[2] - u[2] * hu) * j.s]); let g = cross(h, u); if (j.livre) { const c = dot(v, u); g = unit([v[0] - u[0] * c + g[0] * 0.12, v[1] - u[1] * c + g[1] * 0.12, v[2] - u[2] * c + g[2] * 0.12]); } const loose = j.livre ? Math.max(0, Math.min(1, (0.7 + d) * 1.5)) : 1;
      const fi = Math.atan2(dot(v, g), dot(v, u)), si = Math.asin(Math.max(-1, Math.min(1, dot(v, h)))), cs = Math.cos(fi), sn = Math.sin(fi), t: V = [g[0] * cs - u[0] * sn, g[1] * cs - u[1] * sn, g[2] * cs - u[2] * sn]; // t: sentido de dobrar mais
      if (mode === 0) { this.bent[i] = fi; this.was[n] = fi; return; }
      if (mode === 2) { const e = fi > j.hi ? j.hi - fi : fi < j.lo ? j.lo - fi : 0; if (e) this.turn(j.m, j.b, t, Math.max(-0.5, Math.min(0.5, e)) * 0.4 * j.len * k, 0.95); const z = (Math.abs(si) - j.side) * loose; if (z > 0) this.turn(j.m, j.b, h, -Math.sign(si) * z * 0.4 * j.len * k, 0.95); return; }
      let f = drive(n, fi, j.rest, this.bent[i], j.lo, j.hi, j.soft); if (this.estica && fi > j.rest) f -= this.estica[i] * (fi - j.rest);
      this.turn(j.m, j.b, t, f * HH * j.len * k, 0); const z = Math.min(1.6, Math.abs(si) / j.side); this.turn(j.m, j.b, h, -Math.sign(si) * LIMIT * 0.5 * loose * z * z * z * HH * j.len * k, 0);
    });
  }
  /** Uma vez por passo: que pares estão perto, e a que distância estavam. Quem já começa cravado sai aos poucos, sem estouro. */
  private sweep(parte: number) {
    if (parte && this.solid) { const { o, k } = this, { pares: PAIRS, capas: CAPS, sai = 0.02 } = this.S; for (let n = 0; n < this.touch; n++) { closest(CAPS, o, PAIRS[near[n]][0], PAIRS[near[n]][1]); gap[n] = Math.min(cr * k, cd + sai); } return; }
    this.touch = 0; if (!this.solid) return; const { o, k } = this, { pares: PAIRS, capas: CAPS, sai = 0.02 } = this.S;
    for (let n = 0; n < PAIRS.length; n++) { closest(CAPS, o, PAIRS[n][0], PAIRS[n][1]); if (cd < cr * k + 0.09) { near[this.touch] = n; gap[this.touch++] = Math.min(cr * k, cd + sai); } }
  }
  private apart() {
    const { p, k } = this, { pares: PAIRS, capas: CAPS, cede: W } = this.S; for (let n = 0; n < this.touch; n++) {
      const [i, l] = PAIRS[near[n]]; closest(CAPS, p, i, l); const d = Math.min(cr * k, gap[n]) - cd; if (d <= 0) continue; const A = CAPS[i], B = CAPS[l]; let sum = 0;
      for (let pass = 0; pass < 2; pass++) { const L = pass ? d / sum : 0; for (let q = 0; q < 8; q++) { // primeiro soma os pesos, depois move
        const C = q < 4 ? A : B, t = q < 4 ? cs : ct, z = q & 3, j = C[z < 2 ? z : z + 1], w = (z < 2 ? 1 - t : t) * (z === 0 ? 1 - C[2] : z === 1 ? C[2] : z === 2 ? 1 - C[5] : C[5]); if (w === 0) continue; const m = W[j]; if (!pass) sum += w * w * m; else { const f = (q < 4 ? 1 : -1) * w * m * L; p[j * 3] += nx * f; p[j * 3 + 1] += ny * f; p[j * 3 + 2] += nz * f; } } }
    }
  }
  /** Quanto a parte mais cravada entra em outra do mesmo corpo, em metros. Para os testes. */
  get clip() { return this.clips.reduce((a, q) => Math.max(a, q[2]), 0); }
  get clips() { raiz = this.h < H; return this.S.pares.map(([i, l]): V => { closest(this.S.capas, this.p, i, l); return [i, l, cr * this.k - cd]; }); }
  /** Ângulos atuais das dobradiças, em graus. Para os testes. */
  get flex() { return this.S.dobras.map((j) => { const u = this.dir(j.a, j.m), v = this.dir(j.m, j.b); return Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) / RADS; }); }
  /** Quanto cada junta de cone passou do limite, em graus (0: dentro). */
  get strain() { const F = this.eixos(); return this.S.bolas.map((j) => { const e = this.dir(j.m, j.b), [A, B, C] = F[j.base]; return Math.max(0, Math.acos(Math.max(-1, Math.min(1, dot(e, A) * j.mid[0] + dot(e, B) * j.mid[1] + dot(e, C) * j.mid[2]))) - j.max) / RADS; }); }
}
