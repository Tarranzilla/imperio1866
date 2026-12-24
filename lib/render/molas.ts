// Pessoa A. Dez molas por homem (`CANAL`), com a solução exata do passo: o resultado não depende dos quadros por segundo.
import { NC } from "./reacoes-tipos.ts";

const W = [9, 14, 9, 11, 11, 12, 15, 17, 14, 14], Z = [0.6, 0.8, 0.6, 0.6, 0.6, 0.65, 0.6, 0.75, 0.6, 0.6], CABEM = 14;
/** Pico que um impulso de 1/s dá em cada canal: para chegar à amplitude `A`, o impulso é `A / PICO[canal]`. */
export const PICO = [0.0554, 0.0303, 0.0554, 0.0453, 0.0453, 0.0398, 0.0333, 0.0259, 0.0356, 0.0356];
/** Pedido em curso: canal, alvo, e quanto falta para começar e para acabar. */
type Pedido = { c: number; alvo: number; de: number; ate: number };

export class Molas {
  /** Valor de cada canal: `x[i * NC + canal]`. */ x = new Float32Array(0); private v = new Float32Array(0); /** Ritmo de cada homem, em volta de 1. */ ritmo = new Float32Array(0);
  private lista: number[] = []; private on = new Uint8Array(0); private ped: (Pedido[] | undefined)[] = []; private soma = new Float64Array(NC);
  get ativos() { return this.lista.length; }
  /** Lugar para `n` homens. */
  tamanho(n: number) { if (this.on.length === n) return; this.x = new Float32Array(n * NC); this.v = new Float32Array(n * NC); this.ritmo = new Float32Array(n).fill(1); this.on = new Uint8Array(n); this.ped = new Array(n); this.lista.length = 0; }
  private liga(i: number) { if (!this.on[i]) { this.on[i] = 1; this.lista.push(i); } }
  /** Soma velocidade ao canal: uma pancada. */
  impulso(i: number, canal: number, v: number) { this.liga(i); this.v[i * NC + canal] += v; }
  /** Leva o canal a `alvo` por `dur` segundos, a partir de `atraso`: músculo, passo em falso, corpo que se firma. Pedidos juntos no mesmo canal somam. Até 14 por homem; o que sobra toma o lugar do mais antigo. */
  pede(i: number, canal: number, alvo: number, dur: number, atraso = 0) { this.liga(i); const L = (this.ped[i] ??= []); if (L.length >= CABEM) L.shift(); L.push({ c: canal, alvo, de: atraso, ate: atraso + dur }); }
  /** Esquece o que estava pedido; as molas voltam sozinhas. */
  larga(i: number) { const L = this.ped[i]; if (L) L.length = 0; }
  /** Anda todos os que têm algo a fazer. `dt` 0 não muda nada. */
  passo(dt: number) {
    if (dt <= 0) return; const A = this.lista; let n = 0;
    for (const i of A) { if (!this.on[i]) continue; if (this.anda(i, dt)) A[n++] = i; else this.apaga(i); } A.length = n;
  }
  private anda(i: number, dt: number) {
    const L = this.ped[i], S = this.soma; let falta = dt;
    while (falta > 1e-9) { // corta o passo onde um pedido começa ou acaba
      let h = falta; S.fill(0); if (L) for (const p of L) { if (p.de > 1e-9) h = Math.min(h, p.de); else if (p.ate > 1e-9) { h = Math.min(h, p.ate); S[p.c] += p.alvo; } }
      this.conta(i, h); falta -= h; if (L) { let m = 0; for (const p of L) { p.de -= h; p.ate -= h; if (p.ate > 1e-9) L[m++] = p; } L.length = m; }
    }
    if (L && L.length) return true; const X = this.x, V = this.v; for (let k = i * NC; k < (i + 1) * NC; k++) if (Math.abs(X[k]) > 0.002 || Math.abs(V[k]) > 0.02) return true; return false;
  }
  private conta(i: number, dt: number) {
    const X = this.x, V = this.v, S = this.soma, r = this.ritmo[i];
    for (let c = 0, a = i * NC; c < NC; c++, a++) { const al = S[c]; if (!al && !X[a] && !V[a]) continue; const w = W[c] * r, g = Z[c] * w, d = w * Math.sqrt(1 - Z[c] * Z[c]), e = Math.exp(-g * dt), n = Math.sin(d * dt) / d, k = Math.cos(d * dt), x = X[a] - al, v = V[a]; X[a] = al + e * ((k + g * n) * x + n * v); V[a] = e * ((k - g * n) * v - w * w * n * x); }
  }
  private apaga(i: number) { this.on[i] = 0; this.x.fill(0, i * NC, (i + 1) * NC); this.v.fill(0, i * NC, (i + 1) * NC); const L = this.ped[i]; if (L) L.length = 0; }
  ativo(i: number) { return this.on[i] === 1; }
  esquece(i: number) { if (this.on[i]) { this.apaga(i); const k = this.lista.indexOf(i); if (k >= 0) this.lista.splice(k, 1); } }
}
