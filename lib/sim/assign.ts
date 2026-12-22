// Distribui n homens por n vagas com a menor soma de distâncias (método húngaro, O(n³)).
// Com a soma das distâncias em linha reta mínima, dois trajetos nunca se cruzam: se cruzassem, trocar as vagas encurtaria os dois.

/** `cost(i, j)`: custo de levar o homem i à vaga j. Devolve, para cada homem, o índice da sua vaga. */
export function assign(n: number, cost: (i: number, j: number) => number): number[] {
  const INF = 1e18, u = new Float64Array(n + 1), v = new Float64Array(n + 1), p = new Int32Array(n + 1), way = new Int32Array(n + 1);
  const C = new Float64Array(n * n); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) C[i * n + j] = cost(i, j);
  for (let i = 1; i <= n; i++) {
    p[0] = i; let j0 = 0; const minv = new Float64Array(n + 1).fill(INF), used = new Uint8Array(n + 1);
    do {
      used[j0] = 1; const i0 = p[j0]; let delta = INF, j1 = 0;
      for (let j = 1; j <= n; j++) if (!used[j]) { const cur = C[(i0 - 1) * n + j - 1] - u[i0] - v[j]; if (cur < minv[j]) { minv[j] = cur; way[j] = j0; } if (minv[j] < delta) { delta = minv[j]; j1 = j; } }
      for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const out = new Array<number>(n).fill(0); for (let j = 1; j <= n; j++) if (p[j]) out[p[j] - 1] = j - 1; return out;
}
