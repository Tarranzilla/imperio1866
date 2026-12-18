// Nível gráfico. "baixo" é o jogo como era; "medio" refaz as malhas com mais faces e detalhes e liga sombra suave e oclusão de ambiente;
// "alto" soma barba e cabelo variados, capim denso, brilho do fogo, sombra mais nítida e imagem em resolução cheia.
export type Gfx = "baixo" | "medio" | "alto";
/** `hi`: médio ou alto. `top`: só o alto. */
export const LOD = { hi: false, top: false };
/** Escolhe o valor do nível atual; sem o terceiro, o alto usa o do médio. */
export const lod = <T,>(lo: T, hi: T, top: T = hi) => (LOD.top ? top : LOD.hi ? hi : lo);
