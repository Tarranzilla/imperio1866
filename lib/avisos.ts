// O que merece os olhos do jogador: quais notícias aparecem no campo e quais problemas viram cartão com botão. Só lê a simulação.
import { esta } from "./names";
import { LIMIAR } from "./sim/balde";
import type { Game } from "./render/game";
import type { Company } from "./sim/types";

/** Notícias que mudam uma decisão. As outras (obra pronta, fogueira, quem ocupou a vala) ficam só no diário. */
const GRAVE = /^Cai |^Caiu |^Morre |^Alarme n|^Corneta|^Toque de carga|^Fogo cruzado|^Reforço|foguete|foram destruídos|destruíd[oa]|debandou|tomam|toma um canhão|tomou o posto|posto avançado pegou fogo|passa pelo posto avançado|encrava|roda quebrada|explodiu|faltam homens|precisos três|vacila|disputa a trincheira|luta dentro|contato na marcha|desfeit[ao]|não pode|cansou de esperar|desarmada| recua$/;
export const importa = (texto: string) => GRAVE.test(texto);

export interface Aviso { id: string; texto: string; rotulo: string; x: number; z: number; faz: (g: Game) => void }
/** Segundos do jogo que o problema precisa durar antes de virar cartão. */
const FIRME = 4;
const frase = (t: string) => (t[0].toUpperCase() + t.slice(1)).replace(/\.\.$/, ".");

/** Problemas que nenhum capitão pede: fome, sono, dispersos, canhão sem gente, caixa sem carregador. Os pedidos dos capitães (`planos.ts`) já cobrem munição e reforço. */
export class Avisos {
  private desde = new Map<string, number>(); private mudo = new Map<string, number>(); private L: Aviso[] = []; private t = -1;
  /** Cala um aviso: depois de atendido, enquanto a ajuda não chega; fechado no ×, por mais tempo. */
  cala(id: string, s: number, t: number) { this.mudo.set(id, t + s); this.L = this.L.filter((q) => q.id !== id); }
  atende(q: Aviso, g: Game) { q.faz(g); this.cala(q.id, 90, g.sim.t); }
  lista(g: Game): Aviso[] {
    const S = g.sim, t = S.t; if (S.winner >= 0 || g.drill) return []; if (Math.abs(t - this.t) < 0.5) return this.L; this.t = t;
    const acha: Aviso[] = [], livre = (id: string) => t >= (this.mudo.get(id) ?? -1), meus = S.cos.filter((c) => c.side === g.side && c.active > 2), pior = (f: (c: Company) => number, L = meus) => L.reduce<Company | null>((b, c) => (!b || f(c) < f(b) ? c : b), null), P = S.supply[g.side], vazias = P.boxes.filter((b) => b.n <= 0);
    // vizinhas contam os mesmos fugitivos: atendido ou recusado numa, o cartão não volta em nome da outra
    { let c: Company | null = null, n = 3; for (const q of meus) if (q.order.k !== "charge" && !meus.some((o) => (o.rallyT > t || !livre(`fuga${o.id}`)) && Math.hypot(o.cx - q.cx, o.cz - q.cz) < 70) && q.cap && q.cd > 35 && t >= q.rallyN && t > q.rallyT) { const k = S.strays(q); if (k > n) { n = k; c = q; } } if (c) { const q = c; acha.push({ id: `fuga${q.id}`, texto: `${n} homens em fuga perto d${esta(q)}.`, rotulo: "Reagrupar", x: q.cx, z: q.cz, faz: (g) => g.reune(q) }); } }
    for (const q of g.ownGuns) if (S.art.hands(q) < 2) acha.push({ id: `peca${q.id}`, texto: `O canhão ${q.no} está sem serventes.`, rotulo: "Chamar serventes", x: q.x, z: q.z, faz: (g) => g.completa(q) });
    if (S.barris.resta(g.side)) for (const q of S.balde.focos) { const f = q.t; if (f && q.side === g.side && q.nota >= LIMIAR && !S.balde.aguas.some((a) => a.side === g.side && !a.ruim && Math.hypot(a.x - q.x, a.z - q.z) < 45)) { const c = meus.find((c) => c.trench === f); if (c) { acha.push({ id: `agua${f.id}`, texto: `O fogo chega à trincheira d${esta(c)} e não há água por perto.`, rotulo: "Pôr barril de água", x: q.x, z: q.z, faz: (g) => g.barrilNa(f, q.x, q.z) }); break; } } }
    if (!P.alive && vazias.length) acha.push({ id: "carga", texto: "Há caixa vazia e nenhum carregador para enchê-la.", rotulo: "Criar carregador", x: vazias[0].x, z: vazias[0].z, faz: (g) => g.recruit(1) });
    { const c = pior((q) => q.food); if (c && c.food < 0.2) { const pronta = g.camp.rations > 0; acha.push({ id: "fome", texto: `A tropa passa fome, mais ainda ${esta(c)}.`, rotulo: pronta ? "Mais um rancheiro" : "Mais um cozinheiro", x: c.cx, z: c.cz, faz: (g) => g.feed(!pronta) }); } }
    { const c = pior((q) => q.sleep, meus.filter((q) => q.watch === "vigilia" && livre(`sono${q.id}`))); if (c && c.sleep < 0.2) acha.push({ id: `sono${c.id}`, texto: `${esta(c)} está em vigília e cai de sono.`, rotulo: "Descansar por turnos", x: c.cx, z: c.cz, faz: (g) => g.descansa([c]) }); }
    const vivos = new Set(acha.map((q) => q.id)); for (const k of this.desde.keys()) if (!vivos.has(k)) this.desde.delete(k); for (const q of acha) if (!this.desde.has(q.id)) this.desde.set(q.id, t);
    return (this.L = acha.filter((q) => t - this.desde.get(q.id)! >= FIRME && livre(q.id)).map((q) => ({ ...q, texto: frase(q.texto) })));
  }
}
