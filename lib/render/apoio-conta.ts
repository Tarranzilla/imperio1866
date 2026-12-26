// Quem está deitado apoia cada parte do corpo no chão que se vê: conta pura, sem three e sem a simulação. Memória fixa: nada é criado por quadro.
export type Altura = (x: number, z: number) => number;
/** `pit`, `rol`: inclinação do tronco ao comprido e de lado; `y`: altura do quadril; `q`: inclinação de coxa e canela, do lado 0 e do 1; `m`: do braço inteiro; `c`: quanto cada cotovelo sobe; `h`: da cabeça. `ok` falso: resolve do zero. */
export interface EstadoApoio { pit: number; rol: number; y: number; q: Float64Array; m: Float64Array; c: Float64Array; /** Para onde cada cotovelo aponta. */ o: Float64Array; h: number; ok: boolean }
export const novoApoio = (): EstadoApoio => ({ pit: 0, rol: 0, y: 0, q: new Float64Array(4), m: new Float64Array(2), c: new Float64Array(2), o: new Float64Array(6), h: 0, ok: false });

const { sin, cos, tan, sqrt, asin, atan, max, min, abs, exp } = Math, cl = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), hy = (a: number, b: number, c = 0) => sqrt(a * a + b * b + c * c);
const TH = 0.45, SH = 0.46, UA = 0.29, FA = 0.28, NJ = 18, TETO = 3.2; // ossos, em medidas do homem; rad/s de cada osso
const US = [-0.14, 0.05, 0.24, 0.43, 0.62, 0.8], NU = US.length, MEIO = 0.3; // amostras ao longo do tronco, do assento à nuca, e o centro de massa
const eL = new Float64Array(NU), eR = new Float64Array(NU), eC = new Float64Array(NU), f = new Float32Array(NJ * 3);
const anda = (a: number, b: number, t: number) => a + cl(b - a, -t, t);

/** Falta de altura do cotovelo: sobra de até 2 cm não conta, para ele não ficar subindo e descendo. */ const folgado = (v: number) => (v > 0 ? v : min(0, v + 0.02));
/** Um passo de um osso rumo ao contato: gira na junta de cima (X, Y, Z), para o lado (ux, uz), até a ponta ficar a `folga` do chão e o meio a `meio`. */
function passo(H: Altura, X: number, Y: number, Z: number, ux: number, uz: number, L: number, A: number, folga: number, meio: number) {
  const c = cos(A) * L, s = sin(A) * L, g = H(X + ux * c, Z + uz * c), gm = H(X + ux * c * 0.5, Z + uz * c * 0.5), er = g + folga - Y - s, em = 2 * (gm + meio - Y - s * 0.5), inc = c > 0.03 ? cl((g - gm) / (c * 0.5), -2.5, 2.5) : 0;
  return A + (max(er, em) / (L * max(0.45, cos(A) + inc * sin(A), abs(inc) * 0.7))) * 0.7;
}

/** Assenta as 18 juntas `p` (x, y, z no mundo, na ordem de `ragdoll.ts`), mudadas no lugar. `base`: altura do plano em que a pose foi escrita; `H`: o chão que se vê, com corpos e sacos; `k`: medida do homem.
 *  Cada osso guarda o seu ângulo e anda com teto: nada salta. `dt` 0 não anda ângulo nenhum. Falso: tronco em pé demais, e `p` fica como estava. */
export function apoia(p: Float32Array, base: number, E: EstadoApoio, H: Altura, k: number, dt: number): boolean {
  const hx = p[0], hz = p[2]; f.set(p); let ax = p[3] - hx, az = p[5] - hz, l = hy(ax, az); if (!(l >= 0.12)) return false; ax /= l; az /= l;
  const bx = az, bz = -ax, LAT = 0.12 * k, nv = !E.ok, st = TETO * dt, w = nv ? 1 : 1 - exp(-dt * 6);
  // tronco: a reta que repousa nas amostras, por baixo do centro de massa, e o giro para o lado
  for (let it = nv ? 3 : 1; it > 0; it--) {
    const c = cos(E.pit), cr = cos(E.rol) * LAT; let sr = 0, mel = -1e9, m = 0; for (let i = 0; i < NU; i++) { const u = US[i] * k * c, X = hx + ax * u, Z = hz + az * u; eL[i] = H(X - bx * cr, Z - bz * cr); eR[i] = H(X + bx * cr, Z + bz * cr); eC[i] = (eL[i] + eR[i]) / 2; sr += eR[i] - eL[i]; }
    for (let i = 0; i < NU && US[i] <= MEIO; i++) for (let j = NU - 1; j > i && US[j] >= MEIO; j--) { const g = (eC[j] - eC[i]) / (US[j] - US[i]), v = eC[i] + g * (MEIO - US[i]); if (v > mel) { mel = v; m = g / (k * c); } }
    const P1 = cl(atan(m), -1, 1), R1 = cl(atan(sr / NU / (2 * cr)), -1, 1); if (nv) { E.pit = P1; E.rol = R1; } else { E.pit = anda(E.pit, E.pit + (P1 - E.pit) * w, st); E.rol = anda(E.rol, E.rol + (R1 - E.rol) * w, st); }
  }
  const cp = cos(E.pit), sp = sin(E.pit), tr = tan(E.rol), tp = sp / cp, ql = LAT * cos(E.rol); let y0 = -1e9; for (let i = 0; i < NU; i++) { const u = US[i] * k * cp; y0 = max(y0, eL[i] - tp * u + tr * ql, eR[i] - tp * u - tr * ql); } y0 -= 0.01; E.y = y0;
  const Ax = ax * cp, Ay = sp, Az = az * cp, d0 = bx * Ax + tr * Ay + bz * Az; let Bx = bx - Ax * d0, By = tr - Ay * d0, Bz = bz - Az * d0; l = hy(Bx, By, Bz); Bx /= l; By /= l; Bz /= l; // A ao comprido, B para o lado, N para fora do chão
  let Nx = By * Az - Bz * Ay, Ny = Bz * Ax - Bx * Az, Nz = Bx * Ay - By * Ax; if (Ny < 0) { Nx = -Nx; Ny = -Ny; Nz = -Nz; }
  const nq = f[1] - base; y0 += ((Nx * Nx + Nz * Nz) / Ny) * nq; // o quadril fica na vertical de onde estava
  for (let e = 0; e < NJ * 3; e += 3) { const x = f[e] - hx, z = f[e + 2] - hz, u = x * ax + z * az, v = x * bx + z * bz, n = f[e + 1] - base; p[e] = hx + Ax * u + Bx * v + Nx * (n - nq); p[e + 1] = y0 + Ay * u + By * v + Ny * n; p[e + 2] = hz + Az * u + Bz * v + Nz * (n - nq); }
  // para onde olha o peito: diz em que sentido joelho e quadril dobram
  const sx = p[9] - p[6], sy = p[10] - p[7], sz = p[11] - p[8], tx = p[3] - p[0], ty = p[4] - p[1], tz = p[5] - p[2], frente = (sz * tx - sx * tz) / (hy(sx, sy, sz) * hy(tx, ty, tz)), costas = cl((frente - 0.2) / 0.3, 0, 1), brucos = cl((-frente - 0.2) / 0.3, 0, 1), linha = -E.pit;
  for (let e = 0; e < 2; e++) { // pernas
    const a = 12 + e * 3, b = 30 + e * 3, c = 36 + e * 3, L1 = TH * k, L2 = SH * k, X = p[a], Y = p[a + 1], Z = p[a + 2]; let dx = f[b] - f[a], dz = f[b + 2] - f[a + 2], m = hy(dx, dz) || 1e-3; dx /= m; dz /= m; let gx = f[c] - f[b], gz = f[c + 2] - f[b + 2]; m = hy(gx, gz) || 1e-3; gx /= m; gz /= m;
    const ck = f[b + 1] - base, cf = f[c + 1] - base, lim = nv ? 0.5 : st; let a1 = nv ? asin(cl((p[b + 1] - Y) / L1, -0.97, 0.97)) : E.q[e * 2], a2 = nv ? asin(cl((p[c + 1] - p[b + 1]) / L2, -0.97, 0.97)) : E.q[e * 2 + 1];
    for (let it = nv ? 14 : 1; it > 0; it--) {
      const n1 = cl(passo(H, X, Y, Z, dx, dz, L1, a1, ck, min(ck, 0.08 * k)), linha - 0.45 - (1 - costas) * 1.2, linha + 0.9 + (1 - brucos) * 1.2); a1 = cl(anda(a1, n1, lim), -1.35, 1.35);
      const h = cos(a1) * L1; let n2 = passo(H, X + dx * h, Y + sin(a1) * L1, Z + dz * h, gx, gz, L2, a2, cf, min((ck + cf) / 2, 0.065 * k)); const teto = a1 + 0.04 + (1 - costas) * 2.5, chao = a1 - 0.04 - (1 - brucos) * 2.5; // o joelho dobra num sentido só
      if (n2 > teto) { a1 = cl(a1 + min(lim, (n2 - teto) * 0.5), -1.35, 1.35); n2 = teto; } if (n2 < chao) n2 = chao; a2 = cl(anda(a2, n2, lim), -1.4, 1.4);
    }
    E.q[e * 2] = a1; E.q[e * 2 + 1] = a2; p[b] = X + dx * cos(a1) * L1; p[b + 1] = Y + sin(a1) * L1; p[b + 2] = Z + dz * cos(a1) * L1; p[c] = p[b] + gx * cos(a2) * L2; p[c + 1] = p[b + 1] + sin(a2) * L2; p[c + 2] = p[b + 2] + gz * cos(a2) * L2;
  }
  for (let e = 0; e < 2; e++) { // braços: a mão que estava no chão vai ao chão; a que estava no corpo vai com ele. O braço inteiro gira no ombro até ela pousar
    const a = 6 + e * 3, b = 18 + e * 3, c = 24 + e * 3, ch = f[c + 1] - base, w = cl((0.27 - ch) / 0.08, 0, 1), L = (UA + FA) * k * 0.985, X = p[a], Y = p[a + 1], Z = p[a + 2], x = p[c], y = p[c + 1], z = p[c + 2]; let ox = p[b] - (X + x) / 2, oy = p[b + 1] - (Y + y) / 2, oz = p[b + 2] - (Z + z) / 2, dx = x - X, dz = z - Z, m = hy(dx, dz) || 1e-3; dx /= m; dz /= m;
    const D0 = hy(m, y - Y), L0 = min(L, D0), aq = asin(cl((y - Y) / D0, -1, 1)); let am = nv ? aq : E.m[e]; for (let it = nv ? 10 : 1; it > 0; it--) { const rente = passo(H, X, Y, Z, dx, dz, L0, am, 0.045 * k, -9), noChao = passo(H, X, Y, Z, dx, dz, L0, am, ch, -9); am = cl(anda(am, max(rente, am + (aq - am) * (nv ? 0.5 : min(1, dt * 12)) * (1 - w) + (noChao - am) * w), nv ? 0.5 : st), -1.45, 1.45); } E.m[e] = am;
    const vx = dx * cos(am), vy = sin(am), vz = dz * cos(am), l1 = UA * k, l2 = FA * k, D = cl(L0, abs(l1 - l2) + 0.02, l1 + l2), t = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = sqrt(max(0, l1 * l1 - t * t)); m = hy(ox, oy, oz) || 1e-3; ox /= m; oy /= m; oz /= m;
    const O = E.o, i = e * 3, wo = 1 - exp(-dt * 12); for (let it = nv ? 8 : 1; it > 0; it--) { const uy = oy + E.c[e], s = ox * vx + uy * vy + oz * vz; let Ox = ox - vx * s, Oy = uy - vy * s, Oz = oz - vz * s; let n = max(0.05, hy(Ox, Oy, Oz)); Ox /= n; Oy /= n; Oz /= n; if (!nv) { Ox = O[i] + (Ox - O[i]) * wo; Oy = O[i + 1] + (Oy - O[i + 1]) * wo; Oz = O[i + 2] + (Oz - O[i + 2]) * wo; const r = Ox * vx + Oy * vy + Oz * vz; Ox -= vx * r; Oy -= vy * r; Oz -= vz * r; n = max(0.05, hy(Ox, Oy, Oz)); Ox /= n; Oy /= n; Oz /= n; } O[i] = Ox; O[i + 1] = Oy; O[i + 2] = Oz; p[b] = X + vx * t + Ox * h; p[b + 1] = Y + vy * t + Oy * h; p[b + 2] = Z + vz * t + Oz * h; E.c[e] = cl(E.c[e] + cl(folgado(H(p[b], p[b + 2]) + 0.05 * k - p[b + 1]) * 4, nv ? -0.5 : -1.5 * dt, nv ? 0.6 : 5 * dt), 0, 3); } // cotovelo na terra gira para cima, com memória da direção: com o braço quase em pé ela trocaria de lado
    p[c] = X + vx * D; p[c + 1] = Y + vy * D; p[c + 2] = Z + vz * D;
  }
  { // cabeça: pousa, e não entra; de lado, tomba sobre o ombro
    let x = p[42] - p[3], y = p[43] - p[4], z = p[44] - p[5]; const L = hy(x, y, z) || 0.17 * k, a0 = asin(cl(y / L, -1, 1)), quer = asin(cl((H(p[42], p[44]) + min(f[43] - base, 0.13 * k) - p[4]) / L, -0.95, 0.95)), alvo = quer > a0 ? min(quer, a0 + 0.9) : max(quer, a0 - 0.4 * costas - 0.6 * (1 - costas) * (1 - brucos)); E.h = nv ? alvo - a0 : anda(E.h, alvo - a0, st * 0.7);
    const A = cl(a0 + E.h, -1.4, 1.4), r = (L * cos(A)) / (hy(x, z) || 1e-3), u = 0.24 / 0.17; x *= r; z *= r; y = L * sin(A); p[42] = p[3] + x; p[43] = p[4] + y; p[44] = p[5] + z; p[51] = p[3] + x * u; p[52] = p[4] + y * u; p[53] = p[5] + z * u;
  }
  { const c = 0.04 * k; p[46] = H(p[45], p[47]) + c; p[49] = H(p[48], p[50]) + c; const v = H((p[45] + p[48]) / 2, (p[47] + p[50]) / 2) + c - (p[46] + p[49]) / 2; if (v > 0) { p[46] += v; p[49] += v; } } // a arma largada, ao lado
  E.ok = true; return true;
}

/** Lugar achado: quadril em (x, z), corpo no rumo `f`, dos pés para a cabeça; `nota`: quanto pior, maior. */
export interface Vaga { x: number; z: number; f: number; nota: number }
const h = new Float64Array(21), CORPO = [-0.6, -0.1, 0.4, 0.8], GANHO = 0.12, PASSO = 0.32; // do bico do pé ao alto da cabeça
/** Quanto custa deitar aqui: o chão quebrado sob o corpo, a ladeira (pior de cabeça para baixo), a água e o que `livre` cobrar. */
function nota(X: number, Z: number, F: number, k: number, alt: Altura, livre: Altura) {
  const s = sin(F), c = cos(F); for (let v = -1; v <= 1; v++) for (let i = 0; i < 7; i++) { const u = (-1.1 + i * PASSO) * k; h[(v + 1) * 7 + i] = alt(X + s * u + c * v * 0.2, Z + c * u - s * v * 0.2); }
  let me = 0, mu = 0, lat = 0, q = 0; for (let i = 0; i < 7; i++) { const y = (h[i] + h[i + 7] + h[i + 14]) / 3; me += y / 7; mu += (y * (i - 3)) / 28; lat += (h[i + 14] - h[i]) / 7; } for (let i = 0; i < 21; i++) q = max(q, abs(h[i] - me - mu * ((i % 7) - 3)));
  const gu = mu / (PASSO * k); let pena = 0; for (let i = 0; i < 4; i++) pena = max(pena, livre(X + s * CORPO[i] * k, Z + c * CORPO[i] * k)); return q * 6 + abs(lat / 0.4) * 1.6 + abs(gu) * 0.8 + max(0, -gu) * 1.2 + max(0, -0.1 - me) * 4 + pena;
}
/** O melhor entre 17 lugares até 0,6 m e 9 rumos até 1,6 rad. `livre` devolve a pena do ponto: corpo vizinho, outro estorvo. Fica onde está se o ganho é pouco. */
export function procura(x: number, z: number, F: number, k: number, alt: Altura, livre: Altura, sai: Vaga): Vaga {
  const n0 = nota(x, z, F, k, alt, livre); let m = n0 - GANHO; sai.x = x; sai.z = z; sai.f = F; sai.nota = n0;
  for (let a = 0; a < 17; a++) { const R = a === 0 ? 0 : a < 9 ? 0.3 : 0.6, t = a * 0.7854, X = x + sin(t) * R, Z = z + cos(t) * R; for (let g = 0; g < 9; g++) { const G = (g & 1 ? -0.4 : 0.4) * ((g + 1) >> 1), c = R * 0.5 + abs(G) * 0.12; if (c >= m) break; const v = nota(X, Z, F + G, k, alt, livre) + c; if (v < m) { m = v; sai.x = X; sai.z = Z; sai.f = F + G; sai.nota = v; } } }
  return sai;
}
