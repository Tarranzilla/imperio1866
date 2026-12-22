// Luz do fogo: tudo o que arde ilumina o campo à volta. As fontes são muitas (um incêndio tem centenas de focos), as luzes da cena são poucas:
// focos vizinhos se somam numa luz só, no centro deles, e as luzes vão para os grupos que mais aparecem de onde se olha. Quanto mais longe a câmera, maiores os grupos.
import * as THREE from "three";

export interface Flame { x: number; y: number; z: number; /** Candelas. */ i: number; /** 0 lampião parado, 1 fogo que dança. */ dance: number }
interface Spot { x: number; y: number; z: number; i: number; dance: number; n: number; w: number; spread: number }
interface Lamp { l: THREE.PointLight; on: Spot | null; i: number; seed: number }
/** Luzes por nível gráfico. O número é fixo em cada nível: mudá-lo no meio da batalha refaria todos os materiais. */
export const FIRES = { baixo: 4, medio: 8, alto: 14 };
const TOP = 420;

/** Soma os focos em grupos de até `size` metros e devolve os `n` que mais pesam para quem olha para (fx, fz) de `dist` metros. */
export function gather(L: Flame[], fx: number, fz: number, dist: number, n: number): Spot[] {
  const size = Math.min(26, Math.max(4, dist * 0.11)), M = new Map<number, Spot>();
  for (const f of L) {
    const k = Math.floor(f.x / size) * 4096 + Math.floor(f.z / size), s = M.get(k);
    if (s) { s.x += f.x * f.i; s.z += f.z * f.i; s.y += f.y * f.i; s.i += f.i; s.dance += f.dance * f.i; s.n++; } else M.set(k, { x: f.x * f.i, y: f.y * f.i, z: f.z * f.i, i: f.i, dance: f.dance * f.i, n: 1, w: 0, spread: 0 });
  }
  const out = [...M.values()]; for (const s of out) { s.x /= s.i; s.y /= s.i; s.z /= s.i; s.dance /= s.i; s.spread = s.n > 1 ? size : 0; s.y += Math.min(4, s.spread * 0.16); s.w = s.i / (1 + ((s.x - fx) ** 2 + (s.z - fz) ** 2) / (30 + dist * 0.7) ** 2) ** 1.5; }
  return out.sort((a, b) => b.w - a.w).slice(0, n);
}

export class FireLight {
  group = new THREE.Group(); private lamps: Lamp[] = []; private flash: { l: THREE.PointLight; t: number; life: number; i: number }[] = []; private clock = 0;
  constructor() { this.level(FIRES.baixo); for (let k = 0; k < 2; k++) { const l = new THREE.PointLight(0xffc27a, 0, 70, 1.7); this.group.add(l); this.flash.push({ l, t: 1, life: 1, i: 0 }); } }
  level(n: number) {
    while (this.lamps.length > n) { const q = this.lamps.pop()!; this.group.remove(q.l); q.l.dispose(); }
    while (this.lamps.length < n) { const l = new THREE.PointLight(0xff8c3a, 0, 30, 1.7); this.group.add(l); this.lamps.push({ l, on: null, i: 0, seed: this.lamps.length * 2.4 }); }
  }
  /** Clarão de canhão ou de granada: um instante de luz. */
  burst(x: number, y: number, z: number, i: number, life: number) { const f = this.flash.reduce((a, b) => (a.t / a.life > b.t / b.life ? a : b)); f.l.position.set(x, y, z); f.t = 0; f.life = life; f.i = i; }
  /** `dark`: 0 ao meio-dia, 1 à noite. De dia o sol apaga a luz do fogo; ela só tinge o que está colado nele. */
  update(dt: number, now: number, dark: number, dist: number, fx: number, fz: number, sources: () => Flame[]) {
    const day = 0.1 + 0.9 * dark; if ((this.clock -= dt) <= 0) { this.clock = 0.15; this.place(gather(sources(), fx, fz, dist, this.lamps.length)); }
    for (const q of this.lamps) {
      const s = q.on, p = q.l.position, to = s ? Math.min(TOP, s.i) : 0; q.i += (to - q.i) * Math.min(1, dt * (to > q.i ? 3 : 4)); if (q.i < 0.05) { q.l.intensity = 0; continue; }
      if (s) { const k = Math.min(1, dt * 4); p.x += (s.x - p.x) * k; p.y += (s.y - p.y) * k; p.z += (s.z - p.z) * k; q.l.distance += (22 + s.spread * 1.6 + Math.sqrt(s.i) * 1.3 - q.l.distance) * k; }
      const t = now + q.seed, d = (s?.dance ?? 1) * (0.5 + 0.5 / Math.sqrt(s?.n ?? 1)); // muitos focos juntos tremem menos do que um só
      q.l.intensity = q.i * day * (1 + d * (Math.sin(t * 11.3) * 0.1 + Math.sin(t * 17.9 + 1.3) * 0.08 + Math.sin(t * 4.1 + 0.6) * 0.09));
    }
    for (const f of this.flash) { f.t += dt; const k = 1 - f.t / f.life; f.l.intensity = k > 0 ? f.i * k * k * (0.15 + 0.85 * dark) : 0; }
  }
  /** Cada grupo fica com a luz que já estava nele; as que sobram apagam-se antes de mudar de lugar. */
  private place(L: Spot[]) {
    const free = new Set(this.lamps), left: Spot[] = [];
    for (const s of L) { let b: Lamp | null = null, bd = 6 + s.spread; for (const q of free) if (q.on || q.i > 1) { const d = Math.hypot(q.l.position.x - s.x, q.l.position.z - s.z); if (d < bd) { bd = d; b = q; } } if (b) { b.on = s; free.delete(b); } else left.push(s); }
    for (const q of free) q.on = null;
    for (const s of left) { let b: Lamp | null = null; for (const q of free) if (q.i <= 1) { b = q; break; } if (!b) break; free.delete(b); b.on = s; b.i = 0; b.l.position.set(s.x, s.y, s.z); b.l.distance = 22 + s.spread * 1.6 + Math.sqrt(s.i) * 1.3; }
  }
  /** Quantas luzes estão acesas. Para os testes. */
  get lit() { return this.lamps.filter((q) => q.l.intensity > 0.1).length; }
}
