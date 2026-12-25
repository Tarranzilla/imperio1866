// Nível gráfico. "baixo" é o jogo como era; "medio" refaz as malhas com mais faces e detalhes e liga sombra suave e oclusão de ambiente;
// "alto" soma barba e cabelo variados, capim denso, brilho do fogo, sombra mais nítida e imagem em resolução cheia.
export type Gfx = "baixo" | "medio" | "alto";
/** `hi`: médio ou alto. `top`: só o alto. */
export const LOD = { hi: false, top: false, /** Alívio do processador, de 0 a 2: índice em `ALIVIO`. */ alivio: 0 };
/** Em cada nível de alívio: a partir de quantos metros a pose se refaz 1 a cada 2 quadros e 1 a cada 4, e quanto encurta a distância das malhas detalhadas. */
export const ALIVIO = [[45, 110, 1], [28, 70, 0.75], [16, 45, 0.5]] as const;
/** Escolhe o valor do nível atual; sem o terceiro, o alto usa o do médio. */
export const lod = <T,>(lo: T, hi: T, top: T = hi) => (LOD.top ? top : LOD.hi ? hi : lo);
