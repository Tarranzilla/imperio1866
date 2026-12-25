/** Faixas de som com volume próprio. */
export const TRACKS = [
  ["vozes", "Vozes", "Falas, ordens, gritos, gemidos e tosse"],
  ["musica", "Música", "A banda e o pandeiro ou a flauta das rodas, ouvidos só de perto"],
  ["tiros", "Tiros", "Carabinas e mosquetes"],
  ["canhoes", "Canhões", "Disparos e explosões de granada"],
  ["aco", "Luta de perto", "Baioneta, lança e sabre"],
  ["cavalos", "Cavalos", "Galope e relincho"],
  ["corneta", "Corneta", "Toques de ordem"],
  ["vento", "Vento", "O ar do campo, ao fundo"],
  ["interface", "Cliques e ordens", "Estalo ao escolher, batidas ao dar ordem"],
] as const;
export type Track = (typeof TRACKS)[number][0];
export type Mix = Record<Track, number>;
/** Opções do jogador, guardadas no navegador. `bodies`: 0 é sem limite. `day`: minutos que dura um dia inteiro; 0 deixa o sol parado. `mix`: volume de cada faixa, 1 é o normal e 2 o máximo; `off`: faixas caladas, que guardam o volume. */
/** `gfx`: nível gráfico, baixo (o modelo simples) ou médio (malhas detalhadas, sombra suave e oclusão de ambiente) ou alto (barba e cabelo, capim denso, brilho do fogo, sombra mais nítida). */
/** `men`: quem aparece no campo, os soldados originais ou os personagens novos. Independe de `gfx`. */
/** Partes da cabeça dos soldados que o jogador pode desligar; valem a partir da próxima partida. */
export const MENTES = [
  ["amigos", "Amigos, coragem e pedidos", "Perto dos amigos, cada um fica mais firme; quando um deles cai, sente luto ou raiva. Dividem cartuchos com quem pede e vão buscar o amigo ferido. O corajoso corre na frente, o paciente mira com calma, e o curioso, de folga, vai olhar o que há por perto."],
  ["noticia", "Cada um sabe só o que viu ou ouviu", "O soldado só atira em quem viu ou em quem lhe avisaram, e a companhia age pelo que sabe o capitão. A notícia passa no grito e por mensageiro. À noite há sentinelas. Com a névoa ligada, o mapa marca onde o inimigo foi visto por último."],
  ["planos", "Planos combinados entre companhias", "Dois capitães combinam carregar juntos, ao toque da corneta, ou atirar no mesmo alvo. Um mensageiro leva o recado. O inimigo também ouve a corneta e se firma. A vizinha cobre a companhia desfalcada que recua, e quem precisa pede reforço, padioleiros ou cartuchos. Nas suas companhias, plano e reforço esperam a sua resposta, num cartão com botões."],
  ["boato", "Boatos e pânico", "À noite, um vulto pode virar alarme falso, e quem foge exagera o que viu. Quem ouve perde um pouco de moral, até um oficial ou um homem corajoso desmentir."],
  ["retirada", "Feridos que voltam de pé", "Quem ainda se aguenta volta curvado, de muleta ou apoiado noutro ferido. Um grande amigo pode largar a linha para levá-lo ao hospital."],
  ["oficios", "Ofícios", "O que o soldado fazia antes da guerra serve à companhia: o carpinteiro e o poceiro adiantam as obras, o cozinheiro faz o rancho na fogueira, o barbeiro estanca feridas mais depressa e o tocador anima a roda."],
  ["canto", "Recantos da turma", "Com a companhia sossegada numa trincheira pronta, os homens de cada trecho juntam as suas coisas pelo chão, em volta de uma mala, de um barril ou de uma manta. De folga, leem, rezam, tomam mate e jogam cartas ali. Quem perde um amigo faz uma cruz e guarda uma lembrança dele."],
  ["licao", "Veterano ensina o recruta", "Nas horas calmas, o veterano procura um recruta da companhia e treina com ele. O recruta chega a soldado feito sem passar pelo fogo, e os dois ficam amigos. Pede a experiência e fama ligada."],
  ["vida", "Experiência e fama", "O recruta se assusta mais; quem passa pelo fogo aprende, e o veterano se abala menos e recarrega mais depressa. Quem repete um feito ganha apelido: os companheiros se firmam perto dele e sentem quando ele cai."],
] as const;
export type Cabeca = (typeof MENTES)[number][0];
/** `auto`: a imagem e os soldados distantes se simplificam sozinhos quando o jogo fica lento (`render/folga.ts`). */
/** `medidor`: mostra FPS e memória na tela. `falas`: balões com o que os soldados dizem, com a câmera perto. */
export interface Options { auto: boolean; medidor: boolean; falas: boolean; mente: Record<Cabeca, boolean>; gfx: "baixo" | "medio" | "alto"; men: "originais" | "novos"; bodies: number; prints: boolean; shake: boolean; day: number; volume: number; mix: Mix; off: Track[] }
const flat = () => Object.fromEntries(TRACKS.map(([k]) => [k, 1])) as Mix;
const cabeca = (o?: Partial<Record<Cabeca, unknown>> | null) => Object.fromEntries(MENTES.map(([k]) => [k, o?.[k] !== false])) as Record<Cabeca, boolean>;
export const DEFAULTS: Options = { auto: true, medidor: false, falas: true, mente: cabeca(), gfx: "medio", men: "originais", bodies: 1000, prints: true, shake: true, day: 24, volume: 0.5, mix: flat(), off: [] };
/** Conjuntos prontos da página inicial. Só mexem no que pesa no computador; som, dia e tremor ficam como estão. */
export type Preset = "leve" | "equilibrado" | "completo";
export const PRESETS: Record<Preset, { name: string; note: string; set: Pick<Options, "gfx" | "men" | "bodies"> }> = {
  leve: { name: "Leve", note: "Gráfico baixo e soldados originais. Para computadores simples ou sem placa de vídeo.", set: { gfx: "baixo", men: "originais", bodies: 1000 } },
  equilibrado: { name: "Equilibrado", note: "Gráfico médio e soldados originais. Roda bem na maioria dos computadores.", set: { gfx: "medio", men: "originais", bodies: 1000 } },
  completo: { name: "Completo", note: "Gráfico alto e personagens novos. Pede placa de vídeo dedicada e baixa até 18 MB na primeira vez.", set: { gfx: "alto", men: "novos", bodies: 2000 } },
};
/** O que baixar quando nem a qualidade automática dá conta: um nível gráfico por vez e, por fim, os soldados originais. `null`: já está no mais leve. */
export const maisLeve = (o: Options): { nome: string; set: Partial<Options> } | null => (o.gfx === "alto" ? { nome: "o gráfico Médio", set: { gfx: "medio" } } : o.gfx === "medio" ? { nome: "o gráfico Baixo", set: { gfx: "baixo" } } : o.men === "novos" ? { nome: "os soldados originais", set: { men: "originais" } } : null);
export const presetOf = (o: Options) => (Object.keys(PRESETS) as Preset[]).find((k) => { const s = PRESETS[k].set; return s.gfx === o.gfx && s.men === o.men && s.bodies === o.bodies; }) ?? null;
export interface Suggestion { preset: Preset; card: string }
/** Conjunto que combina com uma placa, pelo nome que o navegador informa. Na dúvida, o do meio. */
export function presetFor(card: string, touch = false): Preset {
  if (touch || /swiftshader|llvmpipe|basic render|software|mali|adreno|powervr|intel.*(hd|uhd) graphics|geforce (gt |\d+mx|[2-9]\d0m?\b|mx)|radeon (hd|r[2-7]\b)/i.test(card)) return "leve";
  if (/iris|intel(\(r\))? graphics|radeon(\(tm\))? graphics|vega (3|5|6|7|8|9|10|11)\b|radeon(\(tm\))? 6[1-3]0m/i.test(card)) return "leve"; // vídeo integrado ao processador: usa a memória comum, bem mais lenta
  if (/rtx|gtx 1[06][6-8]0|quadro rtx|radeon( rx| pro)?\s*(rx )?(5[67]|6[6-9]|7[6-9]|90)\d0|arc.* [ab][57]\d0|apple m\d+ (pro|max|ultra)/i.test(card)) return "completo";
  return "equilibrado";
}
let seen: Suggestion | null = null;
export function suggest(): Suggestion {
  if (seen) return seen; let raw = "";
  try { const gl = document.createElement("canvas").getContext("webgl2"), x = gl?.getExtension("WEBGL_debug_renderer_info"); if (gl) raw = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ""); gl?.getExtension("WEBGL_lose_context")?.loseContext(); } catch { /* sem WebGL: o jogo avisa ao abrir */ }
  const card = (/ANGLE \([^,]*,\s*(.+?)(?:\s*\(0x| Direct3D|, | OpenGL|\))/i.exec(raw)?.[1] ?? raw).replace(/^ANGLE Metal Renderer: |^NVIDIA (?=GeForce)/i, "").trim();
  return (seen = { preset: presetFor(raw, matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine)").matches), card: /webkit|mozilla|masked/i.test(card) ? "" : card });
}
const KEY = "tuiuti-opcoes", num = (v: unknown, max: number, d: number) => (typeof v === "number" && v >= 0 ? Math.min(max, v) : d);
export function load(): Options {
  try {
    const raw = localStorage.getItem(KEY); if (raw === null) return { ...DEFAULTS, mente: cabeca(), mix: flat(), ...PRESETS[suggest().preset].set }; // primeira visita: parte do que combina com o computador
    const o = JSON.parse(raw), mix = flat(); for (const [k] of TRACKS) mix[k] = num(o.mix?.[k], 2, 1);
    if (!o.mix && typeof o.voices === "number") mix.vozes = num(o.voices / 0.8, 2, 1); // opção antiga, quando só as vozes tinham volume
    return { auto: o.auto !== false, medidor: o.medidor === true, falas: o.falas !== false, mente: cabeca(o.mente), gfx: ["baixo", "medio", "alto"].includes(o.gfx) ? o.gfx : DEFAULTS.gfx, men: o.men === "novos" ? "novos" : "originais", bodies: num(o.bodies, Infinity, DEFAULTS.bodies), prints: o.prints !== false, shake: o.shake !== false, day: num(o.day, 48, DEFAULTS.day), volume: num(o.volume, 1, DEFAULTS.volume), mix, off: TRACKS.map(([k]) => k).filter((k) => Array.isArray(o.off) && o.off.includes(k)) };
  } catch { return { ...DEFAULTS }; }
}
export function save(o: Options) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* navegação privada: vale só para esta partida */ } }
