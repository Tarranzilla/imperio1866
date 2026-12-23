// Ragdoll leve: cada corpo são 18 pontos ligados por distâncias (Verlet), sem motor de física.
// As juntas são ângulos, não batentes: perto do limite um freio cresce aos poucos, como músculo e tendão esticando (`SOFT`), e uma tensão leve puxa
// para a postura neutra, de cotovelos e joelhos meio dobrados. Ao morrer, os músculos ainda seguram a pose por um instante e cedem até o corpo perder o equilíbrio (`hold`).
// Só gasta conta enquanto cai: parado, o corpo congela e vira relevo (`Pile`), sobre o qual os próximos caem e se empilham.
// Não depende de three nem do soldado: recebe juntas no mundo e devolve juntas no mundo. Serve depois para tropeços e empurrões de quem está vivo.

export const J = { hip: 0, neck: 1, shL: 2, shR: 3, hL: 4, hR: 5, elL: 6, elR: 7, haL: 8, haR: 9, knL: 10, knR: 11, ftL: 12, ftR: 13, head: 14, butt: 15, muz: 16, hat: 17 } as const;
export const NJ = 18;
export const HEAD = 0.17, GUN_A = 0.3, GUN_B = 1; // da nuca ao meio da cabeça; da mão à coronha e à boca do cano
const RAD = [0.12, 0.09, 0.07, 0.07, 0.09, 0.09, 0.05, 0.05, 0.045, 0.045, 0.065, 0.065, 0.05, 0.05, 0.1, 0.03, 0.03, 0.06];
const H = 1 / 60, G = 9.81 * H * H, MU = 0.75, ITER = 6;

/** a, b, distância e tipo: 0 fixa, 1 mínima, 2 máxima. As mínimas e máximas são os limites das juntas. */
type Link = [number, number, number, 0 | 1 | 2];
const hyp = Math.hypot;
const LINKS: Link[] = (() => {
  const P: [number, number, number][] = [[J.hip, 0, 0], [J.neck, 0, 0.56], [J.shL, -0.205, 0.47], [J.shR, 0.205, 0.47]], L: Link[] = [];
  L.push([J.hip, J.head, 0.62, 1], [J.shL, J.head, 0.2, 1], [J.shR, J.head, 0.2, 1], [J.knL, J.knR, 0.16, 1], [J.ftL, J.ftR, 0.13, 1], [J.knL, J.knR, 0.85, 2], [J.elL, J.elR, 0.32, 1], [J.neck, J.knL, 0.36, 1], [J.neck, J.knR, 0.36, 1], [J.hip, J.haL, 0.2, 1], [J.hip, J.haR, 0.2, 1], [J.elL, J.hip, 0.24, 1], [J.elR, J.hip, 0.24, 1]);
  for (let i = 0; i < P.length; i++) for (let k = i + 1; k < P.length; k++) L.push([P[i][0], P[k][0], hyp(P[i][1] - P[k][1], P[i][2] - P[k][2]), 0]);
  L.push([J.hip, J.hL, hyp(0.095, 0.02), 0], [J.hip, J.hR, hyp(0.095, 0.02), 0], [J.hL, J.hR, 0.19, 0]); // a bacia gira em relação ao peito
  L.push([J.neck, J.head, HEAD, 0], [J.shL, J.elL, 0.29, 0], [J.shR, J.elR, 0.29, 0], [J.hL, J.knL, 0.45, 0], [J.hR, J.knR, 0.45, 0], [J.elL, J.haL, 0.28, 0], [J.elR, J.haR, 0.28, 0], [J.knL, J.ftL, 0.46, 0], [J.knR, J.ftR, 0.46, 0], [J.butt, J.muz, GUN_A + GUN_B, 0]);
  return L;
})();

type V = [number, number, number];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V): V => { const l = hyp(a[0], a[1], a[2]) || 1e-6; return [a[0] / l, a[1] / l, a[2] / l]; };
const RADS = Math.PI / 180;
/** Junta que gira para todo lado (ombro, quadril, pescoço, cintura): um cone em volta de uma direção do tronco. `mid`: centro do cone; `rest`: postura neutra; `max` e `soft` em graus. */
interface Ball { m: number; b: number; pelvis: boolean; mid: V; rest: V; max: number; soft: number; len: number }
/** Dobradiça (joelho, cotovelo): dobra num sentido só; `side` é quanto o plano dela pode girar para os lados. */
interface Hinge { a: number; m: number; b: number; s: 1 | -1; lo: number; hi: number; soft: number; rest: number; side: number; len: number }
// Postura neutra: a que o corpo toma sem peso, medida pela NASA: quadril dobrado 52°, joelho 47°, cotovelo 58°, braço 36° à frente e cabeça 24° inclinada.
/** O ombro, para quem também usa estes limites nos vivos (`bracos.ts`): `mid` é do lado x positivo. */
export const OMBRO = { mid: unit([0.6, -0.45, 0.66]), max: 98 * RADS, soft: 32 * RADS };
const BALLS: Ball[] = [
  ...([0, 1] as const).flatMap((e): Ball[] => { const d = e ? 1 : -1; return [
    { m: J.hL + e, b: J.knL + e, pelvis: true, mid: unit([0.25 * d, -0.76, 0.6]), rest: unit([0.14 * d, -0.616, 0.788]), max: 66 * RADS, soft: 24 * RADS, len: 0.45 },
    { m: J.shL + e, b: J.elL + e, pelvis: false, mid: unit([0.6 * d, -0.45, 0.66]), rest: unit([0.4 * d, -0.809, 0.588]), max: OMBRO.max, soft: OMBRO.soft, len: 0.29 }]; }),
  { m: J.neck, b: J.head, pelvis: false, mid: unit([0, 0.98, 0.2]), rest: unit([0, 0.914, 0.407]), max: 52 * RADS, soft: 26 * RADS, len: HEAD },
  { m: J.hL, b: J.hR, pelvis: false, mid: [1, 0, 0], rest: [1, 0, 0], max: 42 * RADS, soft: 24 * RADS, len: 0.19 },
];
const HINGES: Hinge[] = [0, 1].flatMap((e): Hinge[] => [
  { a: J.hL + e, m: J.knL + e, b: J.ftL + e, s: 1, lo: 2 * RADS, hi: 140 * RADS, soft: 22 * RADS, rest: 47 * RADS, side: 16 * RADS, len: 0.46 },
  { a: J.shL + e, m: J.elL + e, b: J.haL + e, s: -1, lo: 4 * RADS, hi: 146 * RADS, soft: 26 * RADS, rest: 58 * RADS, side: 62 * RADS, len: 0.28 }]);
/** Freio do limite (rad/s²) e o amortecimento dele, tensão neutra, amortecimento próprio de toda junta (peso, sem efeito de mola) e força de quem ainda segura a pose. */
const LIMIT = 260, BRAKE = 20, TONE = 16, DAMP = 3, HOLD = 300;

// O corpo colide consigo mesmo: cada parte é uma cápsula com a grossura do modelo. A ponta de uma cápsula é uma mistura de duas juntas, e a correção volta para elas na mesma proporção.
/** Ponta 0 (juntas a, b, peso de b), ponta 1 (juntas c, d, peso de d) e os raios. */
type Cap = [number, number, number, number, number, number, number, number];
const CAPS: Cap[] = [
  [J.hL, J.hR, 0.08, J.shL, J.shR, 0.305, 0.12, 0.12], [J.hR, J.hL, 0.08, J.shR, J.shL, 0.305, 0.12, 0.12], // 0, 1: metades do tronco
  [J.neck, J.head, 0.4, J.neck, J.head, 0.9, 0.1, 0.1], // 2: cabeça
  ...[0, 1].flatMap((e): Cap[] => [ // 3 a 7 e 8 a 12: braço (do meio ao cotovelo), antebraço com a mão, coxa inteira, metade de baixo da coxa, canela
    [J.shL + e, J.elL + e, 0.5, J.elL + e, J.elL + e, 0, 0.054, 0.05], [J.elL + e, J.elL + e, 0, J.haL + e, J.haL + e, 0, 0.048, 0.046], [J.hL + e, J.hL + e, 0, J.knL + e, J.knL + e, 0, 0.085, 0.068],
    [J.hL + e, J.knL + e, 0.55, J.knL + e, J.knL + e, 0, 0.075, 0.068], [J.knL + e, J.knL + e, 0, J.ftL + e, J.ftL + e, 0, 0.066, 0.056]]),
];
/** Só os pares que podem se tocar; vizinhos na mesma junta ficam com os limites de ângulo. */
const PAIRS: [number, number][] = [[4, 9], [5, 10], [7, 12], [5, 12], [10, 7], ...[3, 8].flatMap((u): [number, number][] => { const v = 11 - u; return [[u + 1, 0], [u + 1, 1], [u + 1, 2], [u + 1, 5], [u + 1, 10], [u + 1, 7], [u + 1, 12], [u + 1, v], [u, 0], [u, 1], [u, 5], [u, 10], [u + 3, 0], [u + 3, 1], [u + 4, 0], [u + 4, 1], [u + 3, 2], [u + 4, 2]]; })];
const E = new Float64Array(CAPS.length * 6), near = new Int32Array(PAIRS.length), gap = new Float64Array(PAIRS.length), clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Resultado do último `closest`: posição em cada cápsula, direção de b para a, distância e soma dos raios. */
let cs = 0, ct = 0, nx = 0, ny = 0, nz = 0, cd = 0, cr = 0;
function closest(p: Float32Array, i: number, l: number) {
  for (const n of [i, l]) { const c = CAPS[n], a = c[0] * 3, b = c[1] * 3, u = c[2], d = c[3] * 3, e = c[4] * 3, v = c[5], w = n * 6; for (let k = 0; k < 3; k++) { E[w + k] = p[a + k] * (1 - u) + p[b + k] * u; E[w + 3 + k] = p[d + k] * (1 - v) + p[e + k] * v; } }
  const A = i * 6, B = l * 6, ux = E[A + 3] - E[A], uy = E[A + 4] - E[A + 1], uz = E[A + 5] - E[A + 2], vx = E[B + 3] - E[B], vy = E[B + 4] - E[B + 1], vz = E[B + 5] - E[B + 2], rx = E[A] - E[B], ry = E[A + 1] - E[B + 1], rz = E[A + 2] - E[B + 2];
  const a = ux * ux + uy * uy + uz * uz, e = vx * vx + vy * vy + vz * vz, f = vx * rx + vy * ry + vz * rz, c = ux * rx + uy * ry + uz * rz, b = ux * vx + uy * vy + uz * vz, den = a * e - b * b; cs = den > 1e-9 ? clamp((b * f - c * e) / den) : 0.5; ct = (b * cs + f) / (e || 1e-9);
  if (ct < 0) { ct = 0; cs = clamp(-c / (a || 1e-9)); } else if (ct > 1) { ct = 1; cs = clamp((b - c) / (a || 1e-9)); }
  nx = rx + ux * cs - vx * ct; ny = ry + uy * cs - vy * ct; nz = rz + uz * cs - vz * ct; cd = hyp(nx, ny, nz); if (cd > 1e-5) { nx /= cd; ny /= cd; nz /= cd; } else { nx = 0; ny = 1; nz = 0; }
  cr = CAPS[i][6] * (1 - cs) + CAPS[i][7] * cs + CAPS[l][6] * (1 - ct) + CAPS[l][7] * ct;
}

/** Relevo dos corpos parados, em células de 25 cm. Consultar custa quatro buscas numa tabela, seja qual for o tamanho da pilha. */
export class Pile {
  private cell = new Map<number, { y: number; L: [number, number][] }>(); private own = new Map<number, number[]>();
  private key(i: number, k: number) { return k * 4096 + i; }
  get size() { return this.own.size; }
  has(id: number) { return this.own.has(id); }
  add(id: number, p: Float32Array, k: number) {
    this.remove(id); const keys: number[] = [], put = (x: number, y: number, z: number, r: number) => {
      const R = r + 0.08, top = y + r * 0.8; for (let c = Math.floor((z - R) * 4); c <= (z + R) * 4; c++) for (let a = Math.floor((x - R) * 4); a <= (x + R) * 4; a++) {
        if (a < 0 || c < 0 || hyp((a + 0.5) / 4 - x, (c + 0.5) / 4 - z) > R) continue; const q = this.key(a, c), o = this.cell.get(q); if (!o) this.cell.set(q, { y: top, L: [[id, top]] }); else { o.L.push([id, top]); if (top > o.y) o.y = top; } keys.push(q); }
    };
    const pt = (a: number, b: number, u: number, r: number) => { a *= 3; b *= 3; put(p[a] + (p[b] - p[a]) * u, p[a + 1] + (p[b + 1] - p[a + 1]) * u, p[a + 2] + (p[b + 2] - p[a + 2]) * u, r * k); };
    for (const u of [0, 0.35, 0.7, 1]) pt(J.hip, J.neck, u, 0.17); pt(J.head, J.head, 0, 0.11); for (const o of [0, 1]) { pt(J.hL + o, J.knL + o, 0.5, 0.09); pt(J.knL + o, J.knL + o, 0, 0.07); pt(J.knL + o, J.ftL + o, 0.6, 0.06); pt(J.elL + o, J.elL + o, 0, 0.05); }
    this.own.set(id, keys);
  }
  remove(id: number) {
    const L = this.own.get(id); if (!L) return; this.own.delete(id);
    for (const q of L) { const o = this.cell.get(q); if (!o) continue; o.L = o.L.filter((e) => e[0] !== id); if (!o.L.length) this.cell.delete(q); else o.y = Math.max(...o.L.map((e) => e[1])); }
  }
  /** Quanto os corpos se erguem acima do chão `g` neste ponto. */
  over(x: number, z: number, g: number) {
    if (!this.cell.size) return 0; const X = x * 4 - 0.5, Z = z * 4 - 0.5, a = Math.floor(X), c = Math.floor(Z), u = X - a, v = Z - c, q = (i: number, k: number) => { const o = this.cell.get(this.key(i, k)); return o ? Math.max(0, o.y - g) : 0; };
    return (q(a, c) * (1 - u) + q(a + 1, c) * u) * (1 - v) + (q(a, c + 1) * (1 - u) + q(a + 1, c + 1) * u) * v;
  }
}

let tags = 1;
export class Rag {
  p = new Float32Array(NJ * 3); o = new Float32Array(NJ * 3); tag = tags++; age = 0; still = false; drawn = false; k: number; hatOff: boolean; private acc = 0; /** Colide consigo mesmo. */
  solid = true; private touch = 0; private calm = 0; private span = 0.4; private born = 0; private was = new Float32Array(BALLS.length + HINGES.length); private keep: V[] = []; private bent: number[] = []; gravity = 1; private c = new Float32Array(NJ * 7);
  constructor(k: number, hatOff: boolean) { this.k = k; this.hatOff = hatOff; }
  set(j: number, x: number, y: number, z: number) { j *= 3; this.p[j] = this.o[j] = x; this.p[j + 1] = this.o[j + 1] = y; this.p[j + 2] = this.o[j + 2] = z; }
  /** Soma velocidade (m/s) a uma junta. */
  push(j: number, x: number, y: number, z: number) { j *= 3; this.o[j] -= x * H; this.o[j + 1] -= y * H; this.o[j + 2] -= z * H; }
  all(x: number, y: number, z: number) { for (let j = 0; j < NJ; j++) this.push(j, x, y, z); }
  /** Empurrão de fora: bala (`f` = 0) acerta um lado do corpo e o torce; estouro (`f` até 1) levanta e faz rodar no ar. */
  hit(dx: number, dz: number, f: number, rnd: () => number) {
    this.wake(); const p = this.p, blast = f > 0, v = blast ? 1.8 + f * 5 : 1.1 + rnd() * 1.4, r = () => rnd() * 2 - 1, side = rnd() < 0.5 ? -1 : 1; this.span = blast ? 0.05 : 0.18 + rnd() * rnd() * 0.75; // uns desabam na hora, outros cambaleiam
    const cx = p[0], cy = p[1] + 0.2, cz = p[2], tw = side * (blast ? 2 + rnd() * (3 + f * 5) : 1.6 + rnd() * 3.2), tip = blast ? (rnd() < 0.15 ? -0.5 : 1) * (0.5 + rnd()) * (1.5 + f * 4) : 0.3 + rnd() * 0.9, roll = r() * (blast ? 1 + f * 4 : 0.8), leg = blast ? 0.4 + rnd() * 0.5 : -0.25 - rnd() * 0.35; // as pernas atrasam (ou giram ao contrário) em relação aos ombros
    for (let j = 0; j < NJ; j++) {
      const low = (j > 9 && j < 14) || j === J.hL || j === J.hR, up = blast ? 1 : j === J.neck || j === J.head || j === J.shL || j === J.shR ? 1 : j === J.hip ? 0.5 : low ? 0.08 : 0.4, q = 0.8 + rnd() * 0.4, x = p[j * 3] - cx, y = p[j * 3 + 1] - cy, z = p[j * 3 + 2] - cz;
      // rotação: em volta do prumo (torção), do eixo atravessado ao golpe (tomba) e do eixo do golpe (rola)
      const wy = tw * (low ? leg : 1), wx = dz * tip + dx * roll, wz = -dx * tip + dz * roll, g = low && !blast ? 0.15 : 1; this.push(j, dx * v * up * q + (wy * z - wz * y) * g, (blast ? (1.6 + f * 3.6) * q : 0) + (wz * x - wx * z) * g, dz * v * up * q + (wx * y - wy * x) * g);
    }
    for (const j of [J.haL, J.haR, J.elL, J.elR]) this.push(j, r() * 1.2, r() * 0.9, r() * 1.2); const kn = rnd() < 0.5 ? J.knL : J.knR; this.push(kn, r() * 0.5 - dx * 0.5, 0.2, r() * 0.5 - dz * 0.5); // um joelho cede antes
    // estouro: os braços vão com o sopro, e as pernas, presas ao chão, ficam para trás; cada membro com a sua medida
    if (blast) for (const j of [J.haL, J.haR, J.elL, J.elR, J.knL, J.knR, J.ftL, J.ftR]) { const q = (j > 9 ? -0.8 : 1) * (0.8 + f * 2.2) * (0.8 + rnd() * 0.4) * (j === J.elL || j === J.elR || j === J.knL || j === J.knR ? 0.5 : 1); this.push(j, dx * q, 0, dz * q); }
    if (blast) for (const j of [J.ftL, J.ftR]) this.push(j, r() * (1 + f * 2), r() * (1 + f * 2), r() * (1 + f * 2)); if (this.hatOff) this.push(J.hat, dx * 0.8 + r() * 0.5, 1 + rnd() * 1.2, dz * 0.8 + r() * 0.5);
  }
  wake() { this.still = this.drawn = false; this.calm = 0; this.age = Math.min(this.age, 2); }
  /** Quanto os músculos ainda seguram, de 1 a 0. Com outra animação de base, é este peso que mistura física e movimento. */
  get grip() { const u = 1 - (this.age - this.born) / this.span; return u <= 0 ? 0 : u * u * (3 - 2 * Math.min(1, u)); }

  update(dt: number, at: (x: number, z: number) => number, pile: Pile) {
    this.acc = Math.min(this.acc + dt, H * 10); while (this.acc >= H && !this.still) { this.acc -= H; this.step(at, pile); }
    if (this.still && !pile.has(this.tag)) pile.add(this.tag, this.p, this.k);
  }
  /** Resolve a queda de uma vez, quando não há tempo ou motivo para mostrá-la. */
  settle(at: (x: number, z: number) => number, pile: Pile) { for (let n = 0; n < 240 && !this.still; n++) this.step(at, pile); this.still = true; if (!pile.has(this.tag)) pile.add(this.tag, this.p, this.k); }

  private step(at: (x: number, z: number) => number, pile: Pile) {
    const { p, o, c, k } = this; if (!this.keep.length) { this.born = this.age; this.joints(0); } this.age += H; const grip = this.grip, down = c[4] > 0 || c[J.neck * 7 + 4] > 0 ? Math.min(0.07, Math.max(0, this.age - 1) * 0.03) : 0, foot = c[J.ftL * 7 + 4] > 0 || c[J.ftR * 7 + 4] > 0, stand = foot ? grip * 0.93 : 0; this.joints(1); this.sweep();
    for (let j = 0; j < NJ; j++) { // anda e lê o chão uma vez só: durante a solução ele é um plano
      const a = j * 3, b = j * 7; for (let e = 0; e < 3; e++) { const q = p[a + e], v = (q - o[a + e]) * ((j === J.hat ? 0.985 : 0.992) - down); o[a + e] = q; p[a + e] = q + Math.max(-0.2, Math.min(0.2, v)); } p[a + 1] -= G * this.gravity * (j < 6 || j === J.head ? 1 - stand : 1); // enquanto as pernas aguentam, o tronco pesa menos
      const x = p[a], z = p[a + 2], g = at(x, z), over = pile.over(x, z, g), r = RAD[j] * k; let h = g + over; c[b + 4] = 0; c[b + 5] = x; c[b + 6] = z;
      if (p[a + 1] - r > h + 0.3) { c[b] = -1e9; c[b + 1] = c[b + 3] = 0; c[b + 2] = 1; continue; }
      if (over > 0 && h + r - p[a + 1] > 0.05) h = Math.max(g, p[a + 1] - r + 0.05); // dentro de outro corpo: sobe aos poucos, sem salto
      const s = 0.2, q = (X: number, Z: number) => { const y = at(X, Z); return y + pile.over(X, Z, y); }; let sx = (q(x + s, z) - q(x - s, z)) / (2 * s), sz = (q(x, z + s) - q(x, z - s)) / (2 * s); const m = hyp(sx, sz); if (m > 1.6) { sx *= 1.6 / m; sz *= 1.6 / m; }
      const n = 1 / hyp(sx, 1, sz); c[b] = h + r; c[b + 1] = -sx * n; c[b + 2] = n; c[b + 3] = -sz * n;
    }
    for (let it = 0; it < ITER; it++) {
      this.apart();
      if (it % 2 === 0) this.joints(2);
      for (const [a, b, len, kind] of LINKS) {
        const i = a * 3, q = b * 3, dx = p[q] - p[i], dy = p[q + 1] - p[i + 1], dz = p[q + 2] - p[i + 2], d = hyp(dx, dy, dz) || 1e-4, L = len * k; if ((kind === 1 && d >= L) || (kind === 2 && d <= L)) continue;
        const wa = a < 6 ? 0.35 : 1, wb = b < 6 ? 0.35 : 1, f = (d - L) / d / (wa + wb) * (kind ? 0.5 : 1); // o tronco pesa mais que os membros
        p[i] += dx * f * wa; p[i + 1] += dy * f * wa; p[i + 2] += dz * f * wa; p[q] -= dx * f * wb; p[q + 1] -= dy * f * wb; p[q + 2] -= dz * f * wb;
      }
      for (let j = 0; j < NJ; j++) { const a = j * 3, b = j * 7; if (c[b] < -1e8) continue; const d = (p[a] - c[b + 5]) * c[b + 1] + (p[a + 1] - c[b]) * c[b + 2] + (p[a + 2] - c[b + 6]) * c[b + 3]; if (d < 0) { p[a] -= c[b + 1] * d; p[a + 1] -= c[b + 2] * d; p[a + 2] -= c[b + 3] * d; c[b + 4] -= d; } }
    }
    let mv = 0;
    for (let j = 0; j < NJ; j++) {
      const a = j * 3, b = j * 7, hit = c[b + 4]; if (hit > 0) { // atrito: segura no plano, escorrega na ladeira íngreme
        const vx = p[a] - o[a], vy = p[a + 1] - o[a + 1], vz = p[a + 2] - o[a + 2], n = vx * c[b + 1] + vy * c[b + 2] + vz * c[b + 3], tx = vx - n * c[b + 1], ty = vy - n * c[b + 2], tz = vz - n * c[b + 3], t = hyp(tx, ty, tz) || 1e-6, f = 1 - Math.min(1, (MU * hit + 0.0006) / t);
        o[a] = p[a] - tx * f; o[a + 1] = p[a + 1] - ty * f; o[a + 2] = p[a + 2] - tz * f;
      }
      mv = Math.max(mv, hyp(p[a] - o[a], p[a + 1] - o[a + 1], p[a + 2] - o[a + 2]));
    }
    this.calm = mv < 0.006 ? this.calm + 1 : 0; if ((this.calm > 14 && this.age > 0.6) || this.age > 6) this.still = true;
  }
  private dir(a: number, b: number): V { const p = this.p; return unit([p[b * 3] - p[a * 3], p[b * 3 + 1] - p[a * 3 + 1], p[b * 3 + 2] - p[a * 3 + 2]]); }
  /** Gira `b` em volta de `m`, `d` metros na direção `t`; o contrapeso vai para `m`, e o conjunto não ganha impulso. `soak`: 1 corrige a posição sem criar velocidade. */
  private turn(m: number, b: number, t: V, d: number, soak: number) { const { p, o } = this, wm = m < 6 ? 0.26 : 0.5, wb = b < 6 ? 0.5 : 1 - wm; for (let e = 0; e < 3; e++) { const x = t[e] * d; p[b * 3 + e] += x * wb; p[m * 3 + e] -= x * (1 - wb); o[b * 3 + e] += x * wb * soak; o[m * 3 + e] -= x * (1 - wb) * soak; } }
  /** `mode` 0: guarda a pose do momento da morte; 1: forças (limite suave, postura neutra, músculos); 2: trava de segurança para quem passou do limite. */
  private joints(mode: 0 | 1 | 2) {
    const Y = this.dir(J.hip, J.neck), X0 = this.dir(J.shL, J.shR), Z = unit(cross(X0, Y)), X = cross(Y, Z), PX = this.dir(J.hL, J.hR), PZ = unit(cross(PX, Y)), PY = cross(PZ, PX), k = this.k, w = this.grip, tone = Math.max(0.5, 1 - this.age * 0.4), HH = H * H;
    /** Aceleração angular que leva `v` a `to`, com o freio crescendo dentro da faixa `soft` antes de `hi` (e de `lo`). */
    const drive = (n: number, v: number, to: number, held: number, lo: number, hi: number, soft: number) => {
      const sp = Math.max(-30, Math.min(30, (v - this.was[n]) / H)); this.was[n] = v; let q = TONE * tone * (to - v) - DAMP * sp + w * (HOLD * (held - v) - 14 * sp);
      const a = Math.min(1.6, (v - hi + soft) / soft), b = Math.min(1.6, (lo + soft - v) / soft); if (a > 0) q -= LIMIT * a * a * a + BRAKE * a * Math.max(0, sp); if (b > 0) q += LIMIT * b * b * b + BRAKE * b * Math.max(0, -sp); return q;
    };
    BALLS.forEach((j, n) => {
      const A = j.pelvis ? PX : X, B = j.pelvis ? PY : Y, C = j.pelvis ? PZ : Z, e = this.dir(j.m, j.b), out = (v: V): V => [A[0] * v[0] + B[0] * v[1] + C[0] * v[2], A[1] * v[0] + B[1] * v[1] + C[1] * v[2], A[2] * v[0] + B[2] * v[1] + C[2] * v[2]]; if (mode === 0) { this.keep[n] = [dot(e, A), dot(e, B), dot(e, C)]; const m = out(j.mid); this.was[n] = Math.acos(Math.max(-1, Math.min(1, dot(e, m)))); return; }
      const m = out(j.mid), c = Math.max(-1, Math.min(1, dot(e, m))), th = Math.acos(c), s = Math.max(1e-3, Math.sqrt(1 - c * c)), t: V = [(m[0] - e[0] * c) / s, (m[1] - e[1] * c) / s, (m[2] - e[2] * c) / s]; // rumo ao centro do cone
      if (mode === 2) { if (th > j.max) this.turn(j.m, j.b, t, Math.min(0.8, th - j.max) * 0.9 * j.len * k, 0.9); return; }
      const sp = Math.max(-30, Math.min(30, (th - this.was[n]) / H)), u = Math.min(1.6, (th - j.max + j.soft) / j.soft); this.was[n] = th; if (u > 0) this.turn(j.m, j.b, t, (LIMIT * u * u * u + BRAKE * u * Math.max(0, sp)) * HH * j.len * k, 0);
      const pull = (to: V, f: number) => { const q = dot(e, to), v: V = [to[0] - e[0] * q, to[1] - e[1] * q, to[2] - e[2] * q]; this.turn(j.m, j.b, v, f * HH * j.len * k, 0); }; pull(out(j.rest), TONE * tone * (n === 5 ? 3 : 1)); if (w > 0) pull(out(this.keep[n]), HOLD * w);
      const { p, o } = this, a = j.b * 3, b = j.m * 3, V: V = [p[a] - o[a] - p[b] + o[b], p[a + 1] - o[a + 1] - p[b + 1] + o[b + 1], p[a + 2] - o[a + 2] - p[b + 2] + o[b + 2]], al = dot(V, e); this.turn(j.m, j.b, [V[0] - e[0] * al, V[1] - e[1] * al, V[2] - e[2] * al], -DAMP * H, 0);
    });
    HINGES.forEach((j, i) => {
      const n = BALLS.length + i, leg = j.s > 0, u = this.dir(j.a, j.m), v = this.dir(j.m, j.b), A = leg ? PX : X, B = leg ? PY : Y, d = -dot(B, u), q = dot(A, u) / Math.max(0.15, 1 + d); // o eixo da dobradiça acompanha a coxa (ou o braço) desde a posição pendurada
      let h: V = [A[0] - q * (u[0] - B[0]), A[1] - q * (u[1] - B[1]), A[2] - q * (u[2] - B[2])]; const hu = dot(h, u); h = unit([(h[0] - u[0] * hu) * j.s, (h[1] - u[1] * hu) * j.s, (h[2] - u[2] * hu) * j.s]); let g = cross(h, u); if (!leg) { const c = dot(v, u); g = unit([v[0] - u[0] * c + g[0] * 0.12, v[1] - u[1] * c + g[1] * 0.12, v[2] - u[2] * c + g[2] * 0.12]); } const loose = leg ? 1 : Math.max(0, Math.min(1, (0.7 + d) * 1.5)); // o úmero gira livre: o cotovelo dobra no plano em que já está
      const fi = Math.atan2(dot(v, g), dot(v, u)), si = Math.asin(Math.max(-1, Math.min(1, dot(v, h)))), cs = Math.cos(fi), sn = Math.sin(fi), t: V = [g[0] * cs - u[0] * sn, g[1] * cs - u[1] * sn, g[2] * cs - u[2] * sn]; // t: sentido de dobrar mais
      if (mode === 0) { this.bent[i] = fi; this.was[n] = fi; return; }
      if (mode === 2) { const e = fi > j.hi ? j.hi - fi : fi < j.lo ? j.lo - fi : 0; if (e) this.turn(j.m, j.b, t, Math.max(-0.5, Math.min(0.5, e)) * 0.4 * j.len * k, 0.95); const z = (Math.abs(si) - j.side) * loose; if (z > 0) this.turn(j.m, j.b, h, -Math.sign(si) * z * 0.4 * j.len * k, 0.95); return; }
      this.turn(j.m, j.b, t, drive(n, fi, j.rest, this.bent[i], j.lo, j.hi, j.soft) * HH * j.len * k, 0); const z = Math.min(1.6, Math.abs(si) / j.side); this.turn(j.m, j.b, h, -Math.sign(si) * LIMIT * 0.5 * loose * z * z * z * HH * j.len * k, 0);
    });
  }
  /** Uma vez por passo: que pares estão perto, e a que distância estavam. Quem já começa cravado sai aos poucos, sem estouro. */
  private sweep() {
    this.touch = 0; if (!this.solid) return; const { o, k } = this;
    for (let n = 0; n < PAIRS.length; n++) { closest(o, PAIRS[n][0], PAIRS[n][1]); if (cd < cr * k + 0.09) { near[this.touch] = n; gap[this.touch++] = Math.min(cr * k, cd + 0.02); } }
  }
  private apart() {
    const p = this.p, k = this.k; for (let n = 0; n < this.touch; n++) {
      const [i, l] = PAIRS[near[n]]; closest(p, i, l); const d = Math.min(cr * k, gap[n]) - cd; if (d <= 0) continue; const A = CAPS[i], B = CAPS[l]; let sum = 0;
      for (let pass = 0; pass < 2; pass++) { const L = pass ? d / sum : 0; for (let q = 0; q < 8; q++) { // primeiro soma os pesos, depois move
        const C = q < 4 ? A : B, t = q < 4 ? cs : ct, z = q & 3, j = C[z < 2 ? z : z + 1], w = (z < 2 ? 1 - t : t) * (z === 0 ? 1 - C[2] : z === 1 ? C[2] : z === 2 ? 1 - C[5] : C[5]); if (w === 0) continue; const m = j < 6 ? 0.35 : 1; if (!pass) sum += w * w * m; else { const f = (q < 4 ? 1 : -1) * w * m * L; p[j * 3] += nx * f; p[j * 3 + 1] += ny * f; p[j * 3 + 2] += nz * f; } } }
    }
  }
  /** Quanto a parte mais cravada entra em outra do mesmo corpo, em metros. Para os testes. */
  get clip() { return this.clips.reduce((a, q) => Math.max(a, q[2]), 0); }
  get clips() { return PAIRS.map(([i, l]): V => { closest(this.p, i, l); return [i, l, cr * this.k - cd]; }); }
  /** Ângulos atuais das dobradiças, em graus: joelhos e cotovelos. Para os testes. */
  get flex() { return HINGES.map((j) => { const u = this.dir(j.a, j.m), v = this.dir(j.m, j.b); return Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) / RADS; }); }
  /** Quanto cada junta passou do limite, em graus (0: dentro). */
  get strain() { const Y = this.dir(J.hip, J.neck), Z = unit(cross(this.dir(J.shL, J.shR), Y)), X = cross(Y, Z), PX = this.dir(J.hL, J.hR), PZ = unit(cross(PX, Y)), PY = cross(PZ, PX); return BALLS.map((j) => { const e = this.dir(j.m, j.b), [A, B, C] = j.pelvis ? [PX, PY, PZ] : [X, Y, Z]; return Math.max(0, Math.acos(Math.max(-1, Math.min(1, dot(e, A) * j.mid[0] + dot(e, B) * j.mid[1] + dot(e, C) * j.mid[2]))) - j.max) / RADS; }); }
}
