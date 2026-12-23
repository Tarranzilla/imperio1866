// Protótipo do estudo de inteligência individual. Não entra no jogo: embrulha uma partida de lib/sim e dá a cada soldado memória, voz, amigos e temperamento.
// `sombra`: as mentes só observam, e a partida sai igual, byte por byte, à do jogo. Os outros interruptores deixam que elas ajam.
import { Sim, EYE, TALL, arm } from "../../lib/sim/sim.ts";
import type { Company, Side, Soldier } from "../../lib/sim/types.ts";

export interface Liga { alvo?: boolean; capitao?: boolean; general?: boolean; amigos?: boolean; pedidos?: boolean; dupla?: boolean }
export const TUDO: Liga = { alvo: true, capitao: true, general: true, amigos: true, pedidos: true, dupla: true };
export const VIDA = 20, SLOTS = 12, NOVA = 45; // s que uma notícia de posição serve; assuntos que cabem na cabeça; s sem ver para o assunto voltar a ser novidade
const VOZ = { baixa: 4, fala: 9, grito: 22, capitao: 40 }, MENSAGEIRO = 3.2, CAVALO = 6; // alcance em metros no silêncio; passo do mensageiro em m/s
const tall = (s: Soldier) => (s.up ? 2.5 : TALL[s.pose]), aimable = (s: Soldier) => s.st === "ok" || s.st === "rout" || (s.st === "down" && s.crawl && s.lift < 0.05 && !s.helper);

/** Notícia: existe uma vez só; cada cabeça guarda o número dela, quando soube e por quantas bocas passou. */
export interface Nova { id: number; k: "inimigo" | "capitao"; lado: Side; de: number; x: number; z: number; t: number; por: number; visto: number }
/** Sorteio próprio, tirado de números inteiros: não gasta o do jogo, para a partida-sombra sair idêntica. */
const h = (a: number, b: number, c = 0) => { let v = Math.imul(a + 1, 374761393) ^ Math.imul(b + 7, 668265263) ^ Math.imul(c + 3, 1274126177); v = Math.imul(v ^ (v >>> 13), 1103515245); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };

export class Mentes {
  s: any; L: Liga; novas: Nova[] = []; n: number; ms = 0; passo = 0; private viva = new Map<number, Nova>();
  sabe: Int32Array; quando: Float32Array; bocas: Uint8Array; dito: Uint8Array; vez: Float32Array; // por homem e assunto
  olhos: Float32Array; olhosDe: Int32Array; // inimigos que ele mesmo viu há pouco: 4 por homem
  amigo: Int32Array; laco: Float32Array; nome: Int32Array; conversa: Float32Array; ruido = new Float32Array(32 * 24);
  falas = 0; ouvidas = 0; cartuchos = 0; socorros = 0; luto = 0; correio: { t: number; c: Company | null; lado: Side; f: Nova }[] = []; geral: [Map<number, Nova>, Map<number, Nova>] = [new Map(), new Map()];
  tiros = 0; tirosCegos = 0; ouvintes: ((f: Nova, s: Soldier, bocas: number) => void)[] = []; mensagens = 0; demoras: number[] = []; boca: Soldier | null = null; private ult = new Map<number, number>();
  constructor(sim: Sim, liga: Liga = {}) {
    const s = (this.s = sim as any), n = (this.n = s.men.length); this.L = liga;
    this.sabe = new Int32Array(n * SLOTS).fill(-1); this.quando = new Float32Array(n * SLOTS); this.bocas = new Uint8Array(n * SLOTS); this.dito = new Uint8Array(n * SLOTS); this.vez = new Float32Array(n).fill(-99);
    this.olhos = new Float32Array(n * 4).fill(-99); this.olhosDe = new Int32Array(n * 4).fill(-1); this.amigo = new Int32Array(n * 3).fill(-1); this.laco = new Float32Array(n * 3); this.nome = new Int32Array(n); this.conversa = new Float32Array(n).fill(-99);
    for (const m of s.men as Soldier[]) this.nome[m.id] = m.name; for (const c of s.cos as Company[]) this.enturma(c);
    s.look = (m: Soldier) => this.look(m); s.observe = () => this.observe();
    const shoot = s.shoot.bind(s); s.shoot = (a: Soldier, b: Soldier) => { this.tiros++; if (!this.viu(a, b, 5) && !this.crê(a, b)) this.tirosCegos++; const g = this.casa(a.x, a.z); this.ruido[g] = Math.min(12, this.ruido[g] + 1); shoot(a, b); };
    const tick = s.companyTick.bind(s); s.companyTick = (c: Company) => { if (!liga.capitao) return tick(c); const K = s.known[c.side]; s.known[c.side] = K.filter((e: Soldier) => this.companhia(c, e)); try { tick(c); } finally { s.known[c.side] = K; } };
    for (const k of s.commanders) { const t = k.tick.bind(k); k.tick = (dt: number) => { if (!liga.general) return t(dt); const K = s.known[k.side]; s.known[k.side] = K.filter((e: Soldier) => { const f = this.geral[k.side as Side].get(e.c.id); return !!f && s.t - f.visto < 45; }); try { t(dt); } finally { s.known[k.side] = K; } }; }
    const wound = s.wound.bind(s); s.wound = (t: Soldier, by: Soldier | null, ...r: any[]) => { const st = t.st; wound(t, by, ...r); if (st !== t.st && (t.st === "dead" || t.st === "down")) this.queda(t); };
    if (liga.dupla) { const think = s.think.bind(s); s.think = (m: Soldier) => { think(m); this.espera(m); }; }
    const step = s.step.bind(s); s.step = () => { step(); const a = performance.now(); this.tick(); this.ms += performance.now() - a; };
  }
  private casa(x: number, z: number) { return Math.min(23, Math.max(0, (z / 16) | 0)) * 32 + Math.min(31, Math.max(0, (x / 16) | 0)); }
  /** Traços fixos, tirados da semente do homem. Coragem e perícia o jogo já tem. */
  traco(m: Soldier, k: "sociavel" | "curioso" | "paciente") { return h((m.seed * 1e6) | 0, k === "sociavel" ? 11 : k === "curioso" ? 23 : 37); }
  /** Camaradas de rancho: três dos seis do mesmo grupo, vizinhos na fileira. */
  private enturma(c: Company) { const M = c.men; M.forEach((m, i) => { const g = Math.floor(i / 6) * 6, L = [0, 1, 2, 3, 4, 5].map((k) => M[g + k]).filter((q) => q && q !== m).sort((a, b) => h(m.id, a.id) - h(m.id, b.id)); for (let k = 0; k < 3; k++) { this.amigo[m.id * 3 + k] = L[k]?.id ?? -1; this.laco[m.id * 3 + k] = 0.4 + 0.6 * h(m.id, L[k]?.id ?? 0, 5); } }); }

  // ---------- saber ----------
  viu(m: Soldier, e: Soldier, max: number) { for (let k = m.id * 4; k < m.id * 4 + 4; k++) if (this.olhosDe[k] === e.id && this.s.t - this.olhos[k] < max) return true; return false; }
  /** Acredita que a companhia daquele inimigo está por ali: viu ou lhe contaram há menos de `VIDA` s. */
  crê(m: Soldier, e: Soldier) { for (let k = m.id * SLOTS; k < m.id * SLOTS + SLOTS; k++) { const f = this.sabe[k] >= 0 ? this.novas[this.sabe[k]] : null; if (f && f.k === "inimigo" && f.de === e.c.id && this.s.t - f.visto < VIDA) return Math.hypot(f.x - e.x, f.z - e.z) < 60; } return false; }
  /** Já teve notícia daquela companhia, fresca ou velha. */
  soube(m: Soldier, id: number) { for (let k = m.id * SLOTS; k < m.id * SLOTS + SLOTS; k++) { const f = this.sabe[k] >= 0 ? this.novas[this.sabe[k]] : null; if (f && f.k === "inimigo" && f.de === id) return true; } return false; }
  /** A companhia age pelo que sabem o capitão e quem está ao alcance da voz dele. */
  private companhia(c: Company, e: Soldier) { const k = c.cap; if (k?.st === "ok") { if (this.viu(k, e, 6) || this.crê(k, e)) return true; } else { let n = 0; for (const m of c.men) if (m.st === "ok" && this.crê(m, e) && ++n >= 4) return true; } return false; }
  aprende(m: Soldier, f: Nova, bocas: number) {
    if (bocas && m !== m.c.cap && Math.hypot(f.x - m.x, f.z - m.z) > 260) return false; // longe demais para lhe interessar
    let j = -1, velho = 1e9, repete = false; for (let k = m.id * SLOTS; k < m.id * SLOTS + SLOTS; k++) { const g = this.sabe[k] >= 0 ? this.novas[this.sabe[k]] : null; if (g === f) return false; if (g && g.k === f.k && g.de === f.de) { if (g.t >= f.t) return false; repete = this.s.t - g.visto < NOVA && Math.hypot(g.x - f.x, g.z - f.z) < 40; j = k; break; } const t = g ? this.quando[k] : -1; if (t < velho) { velho = t; j = k; } }
    this.sabe[j] = f.id; this.quando[j] = this.s.t; this.bocas[j] = Math.min(255, bocas); this.dito[j] = repete ? (bocas || h(m.id, f.id, 4) > 0.08 ? 2 : 1) : bocas && m !== m.c.cap && h(m.id, f.id, 9) > 0.1 + 0.3 * this.traco(m, "sociavel") ? 2 : 0; /* atualização do que já se sabia: um em cada doze dos que veem repete, sem pressa; quem só ouviu cala. Novidade ouvida: só os mais falantes passam adiante */ for (const o of this.ouvintes) o(f, m, bocas);
    if (m === m.c.cap && f.k === "inimigo") this.despacha(m, f); return true;
  }
  /** Viu com os próprios olhos: guarda o homem e, se o assunto é novo ou andou, faz a notícia. */
  private avista(m: Soldier, e: Soldier) {
    const t = this.s.t; let j = m.id * 4, v = 1e9; for (let k = m.id * 4; k < m.id * 4 + 4; k++) { if (this.olhosDe[k] === e.id) { j = k; break; } if (this.olhos[k] < v) { v = this.olhos[k]; j = k; } } this.olhosDe[j] = e.id; this.olhos[j] = t; if (e.medic) return;
    const key = e.c.id * 2 + m.side; let f = this.viva.get(key); if (!f || t - f.t > 12 || Math.hypot(f.x - e.c.cx, f.z - e.c.cz) > 25) { f = { id: this.novas.length, k: "inimigo", lado: m.side, de: e.c.id, x: e.c.cx, z: e.c.cz, t, por: m.id, visto: t }; this.novas.push(f); this.viva.set(key, f); } f.visto = t; this.aprende(m, f, 0);
  }
  private despacha(cap: Soldier, f: Nova) { // o capitão avisa os outros do batalhão e o comando, no passo de um mensageiro
    const S = this.s, c = cap.c, key = c.id * 1000 + f.de; if (S.t - (this.ult.get(key) ?? -99) < 60) return; this.ult.set(key, S.t); this.mensagens++;
    for (const q of c.b.co) if (q !== c && q.active && q.cap) this.correio.push({ t: S.t + 4 + Math.hypot(q.cx - c.cx, q.cz - c.cz) / MENSAGEIRO, c: q, lado: c.side, f });
    const qg = c.side ? { x: 270, z: 20 } : { x: 270, z: 330 }; this.correio.push({ t: S.t + 6 + Math.hypot(qg.x - c.cx, qg.z - c.cz) / CAVALO, c: null, lado: c.side, f }); this.demoras.push(6 + Math.hypot(qg.x - c.cx, qg.z - c.cz) / CAVALO);
  }

  // ---------- olhos: as mesmas contas do jogo, anotando quem viu ----------
  private look(s: Soldier) {
    const S = this.s, A = arm(s.c), t = S.ter, y = t.at(s.x, s.z) + 1.55; let b0: Soldier | null = null, b1: Soldier | null = null, d0 = 1e9, d1 = 1e9; const sight = S.sight, lim = s.c.fire === "perto" ? Math.min(A.range, 55) : A.range;
    for (const e of S.men as Soldier[]) {
      if (e.side === s.side || !aimable(e) || (e.st === "down" && s.ammo <= 8)) continue; const d = Math.hypot(e.x - s.x, e.z - s.z); if (d > (e.st === "down" ? 110 : 300) * (S.t - e.fireT < 4 ? 1 : sight)) continue;
      const k = d + S.rng.next() * 28 + (e.st === "down" ? 80 : e.st === "rout" ? 40 : e.porter ? 30 : e.medic ? 45 : 0) + (S.t - e.spotT > 5 ? 25 : 0); if (k < d0) { b1 = b0; d1 = d0; b0 = e; d0 = k; } else if (k < d1) { b1 = e; d1 = k; }
    }
    if (s.target && !aimable(s.target)) s.target = null; let best: Soldier | null = null, bs = 0.02;
    for (const e of [b0, b1, s.target]) {
      if (!e) continue; const d = Math.hypot(e.x - s.x, e.z - s.z), v = t.vis(s.x, s.z, y, e.x, e.z, t.at(e.x, e.z), tall(e));
      if (v * (e.v > 0.3 ? 1.6 : 1.2) > 0.06 + (d / 300) * 0.35 || (S.t - e.fireT < 2 && v > 0.03)) { e.spotT = S.t; this.avista(s, e); }
      if (v > 0.03 && d < lim && (this.L.alvo ? this.viu(s, e, 5) || this.crê(s, e) : S.t - e.spotT < 5)) { const q = e.st === "down" ? Math.max(0.021, (v / (30 + d)) * 6) : (v / (30 + d)) * 30 + (e === s.target ? 0.05 : 0); if (q > bs) { bs = q; best = e; } }
    } s.target = best;
  }
  private observe() {
    const S = this.s, T = S.ter, r = S.rng, some = (c: Company) => { for (let k = 0; k < 6; k++) { const s = c.men[r.int(c.men.length)]; if (s.st === "ok") return s; } return null; };
    for (const c of S.cos) if (c.active) for (const q of S.cos) { if (q.side === c.side || !q.active || Math.hypot(q.cx - c.cx, q.cz - c.cz) > 480) continue;
      for (let k = 0; k < 2; k++) { const o = some(c), e = some(q); if (!o || !e) continue; const d = Math.hypot(o.x - e.x, o.z - e.z), v = T.vis(o.x, o.z, T.at(o.x, o.z) + 1.6, e.x, e.z, T.at(e.x, e.z), tall(e));
        if (v > 0.06 + d * 0.0003) { this.avista(o, e); for (const m of q.men) if (Math.hypot(m.x - e.x, m.z - e.z) < 22) m.spotT = S.t; break; } } }
  }

  // ---------- falar, pedir, sentir ----------
  private queda(t: Soldier) { // quem é amigo e está perto sente mais, e às vezes a dor vira raiva
    if (!this.L.amigos) return; this.s.near(t.x, t.z, 25, (o: Soldier) => { if (o.side !== t.side || o === t || o.st !== "ok") return; for (let k = 0; k < 3; k++) if (this.amigo[o.id * 3 + k] === t.id) { const a = this.laco[o.id * 3 + k]; this.luto++; o.mor += o.brave > 0.62 && o.mor > 45 ? 6 * a : -9 * a; } });
  }
  /** Dupla de atiradores: quem tem o parceiro descarregado segura o tiro, salvo inimigo perto. */
  private espera(m: Soldier) { if (m.act !== "aim" || m.c.cd < 45 || m.c.cur === "linha" || m.c.fire === "salva") return; const p = this.par(m); if (p && p.load < 1 && p.ammo > 0 && p.act === "load") m.aimT = Math.max(m.aimT, 0.6); }
  par(m: Soldier): Soldier | null { const i = m.c.men.indexOf(m), p = m.c.men[i ^ 1]; return p && p.st === "ok" && Math.hypot(p.x - m.x, p.z - m.z) < 7 ? p : null; }
  private tick() {
    const S = this.s, t = S.t; this.passo++; if (this.passo % 10 === 0) for (let i = 0; i < this.ruido.length; i++) this.ruido[i] *= 0.85;
    if (this.correio.length && this.passo % 5 === 0) { const L = this.correio; this.correio = []; for (const q of L) { if (q.t > t) { this.correio.push(q); continue; } if (q.c) { const k = q.c.cap; if (k?.st === "ok") this.aprende(k, q.f, 1); } else { const g = this.geral[q.lado], v = g.get(q.f.de); if (!v || v.t < q.f.t) g.set(q.f.de, q.f); } } }
    for (let i = this.passo % 10; i < this.n; i += 10) { const m = S.men[i] as Soldier; // cada homem pensa a cada 0,5 s, um décimo por passo
      if (this.nome[i] !== m.name) { this.nome[i] = m.name; this.sabe.fill(-1, i * SLOTS, i * SLOTS + SLOTS); this.olhosDe.fill(-1, i * 4, i * 4 + 4); } // homem novo no mesmo lugar: cabeça vazia
      if (m.st !== "ok" || m.medic || m.off?.k === "dormir") continue; this.fala(m); if (this.L.pedidos) this.pede(m); if (this.L.amigos) { let p = 0; for (let k = 0; k < 3; k++) { const a = S.men[this.amigo[i * 3 + k]] as Soldier | undefined; if (a?.st === "ok" && Math.hypot(a.x - m.x, a.z - m.z) < 8) p += this.laco[i * 3 + k]; } m.mor += (p - 1) * 0.25; } }
  }
  private fala(m: Soldier) {
    const S = this.s, t = S.t; if (t - this.vez[m.id] < 2.2) return; let j = -1, bs = 0; for (let k = m.id * SLOTS; k < m.id * SLOTS + SLOTS; k++) { const f = this.sabe[k] >= 0 ? this.novas[this.sabe[k]] : null; if (!f || this.dito[k] >= 2 || t - f.visto > VIDA || (this.dito[k] === 1 && t - this.quando[k] < 6)) continue; const v = (3 - this.dito[k]) / (1 + (t - this.quando[k]) * 0.2); if (v > bs) { bs = v; j = k; } } if (j < 0) return;
    const f = this.novas[this.sabe[j]], cap = m === m.c.cap, urg = Math.hypot(f.x - m.x, f.z - m.z) < 120; if (!cap && !urg && h(m.id, this.passo, 1) > 0.3 + 0.7 * this.traco(m, "sociavel")) return;
    const nz = this.ruido[this.casa(m.x, m.z)], R = (cap ? VOZ.capitao : urg ? VOZ.grito : VOZ.fala) / (1 + nz * 0.25); this.vez[m.id] = t; this.boca = m; let alguem = false, sabiam = 0, todos = 0;
    S.near(m.x, m.z, R, (o: Soldier, d: number) => { if (o === m || o.side !== m.side || o.st !== "ok" || o.medic || o.off?.k === "dormir") return; todos++; if (h(o.id, this.passo, 2) < (d / R) ** 2 * 0.8 + o.sup * 0.3) return; if (this.aprende(o, f, this.bocas[j] + 1)) { alguem = true; this.ouvidas++; } else { sabiam++; this.cala(o, f); } });
    if (alguem || todos) this.falas++; this.dito[j] = sabiam > todos * 0.7 ? 2 : this.dito[j] + 1; // quando quase todos já sabem, cala-se
  }
  /** Já ouviu outro dizer o mesmo: não precisa gritar também. */
  private cala(o: Soldier, f: Nova) { for (let k = o.id * SLOTS; k < o.id * SLOTS + SLOTS; k++) { const g = this.sabe[k] >= 0 ? this.novas[this.sabe[k]] : null; if (g && g.k === f.k && g.de === f.de) { this.dito[k] = 2; return; } } }
  private pede(m: Soldier) {
    const S = this.s; if (m.ammo <= 3 && m.act !== "take" && !m.box && m.c.cd < 260) { let o: Soldier | null = null, b = 9; S.near(m.x, m.z, 5, (q: Soldier) => { if (q !== m && q.side === m.side && q.st === "ok" && !q.medic && q.ammo > b && q.sup < 0.6) { b = q.ammo; o = q; } }); if (o) { const k = Math.min(4, (o as Soldier).ammo >> 1); (o as Soldier).ammo -= k; m.ammo += k; this.cartuchos += k; } }
    if (!m.help && !m.foe && m.rank === 0 && m.sup < 0.6 && !m.c.moving && m.c.cd > 14) for (let k = 0; k < 3; k++) { const a = S.men[this.amigo[m.id * 3 + k]] as Soldier | undefined; if (a && a.st === "down" && !a.helper && !a.carrier && !a.stab && Math.hypot(a.x - m.x, a.z - m.z) < 22) { m.help = a; a.helper = m; m.act = "idle"; this.socorros++; break; } }
  }
}
/** Resumo da partida inteira, para saber se duas saíram iguais. */
export const selo = (s: Sim) => { let v = 0; for (const m of s.men) v = (Math.imul(v, 31) + ((m.x * 1e4) | 0) + ((m.z * 1e4) | 0) * 7 + ((m.mor * 1e3) | 0) + m.ammo) | 0; return v ^ (s.rng.s | 0); };
