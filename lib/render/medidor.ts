import * as THREE from "three";

/** Mede o jogo enquanto ele roda: quadros por segundo, o quadro mais demorado e a memória. Só trabalha quando ligado no menu. */
export class Medidor {
  on = false; /** Quadros no último segundo. */ fps = 0; /** O quadro mais demorado dos últimos 3 s, em ms. */ pior = 0; /** Ms por quadro gastos no processador com a batalha e com o desenho. */ batalha = 0; desenho = 0;
  /** MB que a página usa; nulo quando o navegador não conta. */ memoria: number | null = null; /** MB na placa de vídeo, somando malhas, texturas e telas auxiliares: é uma conta, não uma leitura. */ video = 0;
  private T: number[] = []; private P: [number, number][] = []; private t = 0; private conta = 0; private n = 0; private a = 0; private b = 0;
  /** Um quadro que terminou: hora em que começou, ms de batalha e de desenho. */
  quadro(now: number, bat: number, des: number, cena: THREE.Scene, r: THREE.WebGLRenderer, telas: number) {
    if (!this.on) return; const T = this.T, u = T[T.length - 1]; if (u !== undefined && now - u > 2000) { T.length = 0; this.P.length = 0; } // voltou de outra aba
    else if (u !== undefined) this.P.push([now, now - u]); T.push(now); while (T[0] < now - 1000) T.shift(); while (this.P.length && this.P[0][0] < now - 3000) this.P.shift(); this.n++; this.a += bat; this.b += des;
    if (now - this.t < 500) return; this.t = now; this.fps = T.length > 1 ? Math.round(((T.length - 1) * 1000) / (now - T[0])) : 0; this.pior = Math.round(this.P.reduce((m, p) => Math.max(m, p[1]), 0)); this.batalha = this.a / this.n; this.desenho = this.b / this.n; this.a = this.b = this.n = 0;
    const m = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory; this.memoria = m ? Math.round(m.usedJSHeapSize / 1048576) : null; if (now - this.conta > 5000) { this.conta = now; this.video = Math.round((placa(cena) + telas + tela(r)) / 1048576); }
  }
}
const tela = (r: THREE.WebGLRenderer) => { const q = r.getDrawingBufferSize(new THREE.Vector2()); return q.x * q.y * 4 * 3; };
/** Bytes de uma textura, com as reduções dela. */
const pesa = (t: THREE.Texture) => { const i = t.image as { width?: number; height?: number; data?: ArrayBufferView } | null; return !i ? 0 : (i.data?.byteLength ?? (i.width ?? 0) * (i.height ?? 0) * 4) * (t.generateMipmaps ? 1.33 : 1); };
/** Bytes que a cena ocupa na placa: cada malha e cada textura conta uma vez. */
export function placa(cena: THREE.Object3D): number {
  const vi = new Set<unknown>(); let n = 0; const soma = (a?: { array?: ArrayBufferView } | null) => { const q = a?.array; if (q && !vi.has(q)) { vi.add(q); n += q.byteLength; } }, tex = (t: unknown) => { const q = t as THREE.Texture; if (q?.isTexture && !vi.has(q)) { vi.add(q); n += pesa(q); } };
  cena.traverse((o) => {
    const m = o as THREE.InstancedMesh; if (m.geometry && !vi.has(m.geometry)) { vi.add(m.geometry); for (const a of Object.values(m.geometry.attributes)) soma((a as { data?: { array: ArrayBufferView } }).data ?? (a as THREE.BufferAttribute)); soma(m.geometry.index); } soma(m.instanceMatrix); soma(m.instanceColor);
    const L = (o as THREE.Mesh).material; for (const q of Array.isArray(L) ? L : L ? [L] : []) if (!vi.has(q)) { vi.add(q); for (const v of Object.values(q)) tex(v); for (const u of Object.values((q as THREE.ShaderMaterial).uniforms ?? {})) tex((u as { value: unknown }).value); }
    const s = (o as THREE.DirectionalLight).shadow; if (s?.map) n += s.map.width * s.map.height * 4;
  }); return n;
}
