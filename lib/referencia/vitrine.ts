// Vitrine da página de referência. Monta os modelos com as classes que o jogo usa, sobre uma simulação parada e um chão plano:
// quando um modelo muda no jogo, muda aqui também.
import * as THREE from "three";
import { studio } from "../prototipo/cena";
import type { Corpo } from "../prototipo/figuras";
import { LOD } from "../render/detail";
import { Flora } from "../render/flora";
import { mergeGeometries, noiseTexture } from "../render/ground";
import { Guns, chestGeo, lidGeo, shellGeo } from "../render/guns";
import { HomesView } from "../render/homes";
import type { Olho } from "../render/niveis";
import { Soldiers, crateGeo, gabionGeo, plankGeo, sackGeo, stakeGeo, stretcherGeo } from "../render/soldiers";
import { Wear } from "../render/tracks";
import { INSTR, PLAYS } from "../sim/band";
import type { Item, Piece } from "../sim/homes";
import { Sim } from "../sim/sim";
import { Terrain } from "../sim/terrain";
import type { Horse, Soldier } from "../sim/types";
import type { Modelo, Papel } from "./modelos";

/** Lugar vazio do campo onde o modelo é montado. */
const X = 400, Z = 200;
const NIVEL: [number, number][] = [[0, 0], [0.022, 0.011], [0.038, 0.021], [0.095, 0.055]];
const OBRAS: Record<string, () => THREE.BufferGeometry> = { saco: sackGeo, caixote: crateGeo, gabiao: gabionGeo, estaca: stakeGeo, prancha: plankGeo, padiola: stretcherGeo, "caixa-granadas": () => { const [c, t] = [chestGeo(), lidGeo()]; return mergeGeometries([c, t.rotateX(-1.85).translate(0, 0.42, -0.235)])!; }, granada: shellGeo };
const PAPEL: Record<Papel, (s: Soldier) => boolean> = {
  infante: (s) => !s.medic && !s.rank && !s.c.eng && !s.c.cav && !s.c.band, oficial: (s) => !s.medic && s.rank === 1 && !s.c.eng && !s.c.cav && !s.c.band, artilheiro: (s) => s.gunner, cavalariano: (s) => s.c.cav && !s.rank, engenheiro: (s) => s.c.eng && !s.rank,
  padioleiro: (s) => s.medic && !s.porter, carregador: (s) => s.porter && !s.runner && !s.gunner && !s.cook, entregador: (s) => s.runner, musico: (s) => s.c.band,
};
/** O que a simulação diria do homem em cada ação. */
const ACAO: Record<string, Partial<Soldier>> = {
  marcha: { v: 1.3 }, corre: { v: 3.4 }, mira: { act: "aim" }, carrega: { act: "load" }, joelho: { act: "aim", pose: 1 }, deitado: { act: "aim", pose: 2 }, baioneta: { v: 3.6 }, cava: { act: "dig" }, sacos: { act: "bag" }, constroi: { act: "build" }, fuma: { act: "rest", pose: 1 }, come: { act: "eat", pose: 1 }, dorme: { act: "sleep", pose: 2 },
  rasteja: { st: "down", pose: 2, crawl: true, hp: 0.1, hurt: 8 }, faixas: { scar: 1 | 2 }, soca: { act: "ram" }, aponta: { act: "lay", pose: 1 }, trote: { v: 3.2 }, galope: { v: 8 }, carga: { v: 8 }, curvado: { v: 3, low: true, pose: 1 }, trata: { act: "treat", pose: 1 }, encolhe: { act: "cower", pose: 1 }, leva: { act: "haul", v: 1.1 },
};
interface Elo { de: THREE.InstancedMesh; is: number[]; para: THREE.InstancedMesh }

export class Vitrine {
  private E: ReturnType<typeof studio>; private raiz = new THREE.Group(); private gira = new THREE.Group(); private elos: Elo[] = []; private anima: ((dt: number) => void) | null = null;
  private sim: Sim | null = null; private men: Soldiers | null = null; private flora: Flora | null = null; private terra: Terrain | null = null; private lod = ""; private corpos = new Map<string, Corpo>(); private pedido = 0;
  private alto = 1; private raio = 1; private base = 0; private chao = 0; private ang = -0.45; private sobe = 0.12; private zoom = 1; private fios = false; private riscos: THREE.Object3D[] = [];
  constructor(tela: HTMLCanvasElement) { this.E = studio(tela, 10, 10); this.E.cam.far = 400; this.gira.add(this.raiz); this.E.s.add(this.gira); }

  /** Simulação parada: ninguém em campo além de quem está na vitrine, e chão plano. */
  private palco() { if (this.sim) return this.sim; const S = new Sim(-1); S.commanders.length = 0; S.ter.at = () => 0; S.ter.base.fill(0); S.hour = 12; for (const s of S.men) s.st = "gone"; for (const h of S.cav.horses) h.st = "gone"; this.sim = S; return S; }
  private detalhe(n: string) { LOD.hi = n === "medio" || n === "alto"; LOD.top = n === "alto"; }
  /** Copia para a vitrine só o que está perto de (x, z), com o material e as malhas do jogo. */
  private tira(de: THREE.Object3D, x: number, z: number, r: number) {
    const M = new THREE.Matrix4(), c = new THREE.Color(); de.traverse((o) => {
      const im = o as THREE.InstancedMesh; if (!im.isInstancedMesh || !im.visible) return; const is: number[] = [];
      for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, M); const e = M.elements; if (Math.hypot(e[0], e[1], e[2]) > 0.01 && e[13] > -20 && Math.hypot(e[12] - x, e[14] - z) < r) is.push(i); } if (!is.length) return;
      const q = new THREE.InstancedMesh(im.geometry, im.material, is.length); q.castShadow = im.castShadow; q.receiveShadow = im.receiveShadow; q.frustumCulled = false; if (im.customDepthMaterial) q.customDepthMaterial = im.customDepthMaterial;
      if (im.instanceColor) is.forEach((i, k) => { im.getColorAt(i, c); q.setColorAt(k, c); }); this.raiz.add(q); this.elos.push({ de: im, is, para: q });
    }); this.copia(x, z);
  }
  private copia(x: number, z: number) { for (const { de, is, para } of this.elos) { const a = de.instanceMatrix.array, b = para.instanceMatrix.array; is.forEach((i, k) => { for (let j = 0; j < 16; j++) b[k * 16 + j] = a[i * 16 + j]; b[k * 16 + 12] -= x; b[k * 16 + 14] -= z; }); para.instanceMatrix.needsUpdate = true; } }

  private soldado(m: Modelo, lado: 0 | 1, acao: string, nivel: string) {
    const S = this.palco(); if (!this.men || this.lod !== nivel) { this.detalhe(nivel); this.men ??= new Soldiers(S); this.men.regeo(); this.lod = nivel; } const V = this.men;
    for (const s of S.men) s.st = "gone"; for (const h of S.cav.horses) h.st = "gone"; V.vis.fill(0);
    let L = S.men.filter((s) => s.side === lado && PAPEL[m.papel!](s)); if (m.papel === "musico") L = L.filter((s) => PLAYS[s.c.men.indexOf(s) % PLAYS.length] === acao); const s = L[0]; if (!s) throw new Error("sem homem para " + m.id);
    Object.assign(s, { st: "ok", act: "idle", pose: 0, v: 0, hp: 1, sup: 0, mor: 80, fat: 0, sleep: 1, food: 1, rest: 1, mood: 0, off: null, target: null, foe: null, fin: null, help: null, helper: null, carrier: null, low: false, crawl: false, stab: false, away: false, lift: 0, gib: 0, scar: 0, hurt: 0, burn: 0, char: 0, gun: null, box: null, up: false, x: X, z: Z, px: X, pz: Z, face: 0, pface: 0, hitT: -99, fireT: -99, meleeT: 0, anda: 0, par: null, lado: 0, ergue: 0 } satisfies Partial<Soldier>, ACAO[acao] ?? {});
    s.c.cd = acao === "baioneta" ? 30 : 999; s.c.order.k = acao === "baioneta" || acao === "carga" ? "charge" : "hold"; s.c.sup = 0;
    if (s.c.cav) { const h = S.cav.horses[0]; s.horse = h; if (acao !== "parado" && acao !== "mira") { s.up = true; this.cavalgar(h, s, s.v); } }
    let t = 0; this.vai = 0; const passo = (dt: number) => { S.t += dt; t += dt; if (s.up && s.horse) this.anda(V, s.horse, dt); V.beat = s.c.band ? t * 2 : null; V.update(1, dt, -1, false); }; for (let i = 0; i < 50; i++) passo(0.05);
    this.tira(V.group, X, Z + this.vai, 4); this.poeCavalo(V, !!s.c.cav); this.anima = (dt) => { passo(dt); this.copia(X, Z + this.vai); V.horses.vestir(this.olho); };
  }
  /** O cavalo tem uma pele só, dobrada na placa de vídeo: em vez de cópia, o próprio grupo vem para a vitrine. */
  private poeCavalo(V: Soldiers, tem: boolean) { if (!tem) return; const g = V.horses.group; g.position.set(-X, 0, -Z - this.vai); this.raiz.add(g); V.horses.vestir(this.olho); const b = new THREE.Box3(new THREE.Vector3(X - 0.5, 0, Z + this.vai - 1.2), new THREE.Vector3(X + 0.5, 2.05, Z + this.vai + 1.7)); g.traverse((o) => { const q = o as THREE.Mesh; if (q.isMesh) q.geometry.boundingBox = b; }); }
  /** As patas seguem o chão de verdade: o cavalo avança, e a vitrine o acompanha. */
  private vai = 0;
  private anda(V: Soldiers, h: Horse, dt: number) { const d = h.st === "dead" ? 0 : h.v * dt, por = h.st === "up" ? h.by : null; this.vai += d; for (const o of por ? [h, por] : [h]) { o.z = o.pz = Z + this.vai; } V.horses.group.position.z = -Z - this.vai; }
  private olho = { ve: () => 3 } as unknown as Olho;
  private cavalgar(h: Horse, por: Soldier | null, v: number) { Object.assign(h, { st: por ? "up" : "loose", by: por, x: X, z: Z, px: X, pz: Z, face: 0, pface: 0, v, hitT: -99 } satisfies Partial<Horse>); }
  private cavalo(acao: string, nivel: string) {
    const S = this.palco(); if (!this.men || this.lod !== nivel) { this.detalhe(nivel); this.men ??= new Soldiers(S); this.men.regeo(); this.lod = nivel; } const V = this.men; for (const s of S.men) s.st = "gone"; V.vis.fill(0); for (const h of S.cav.horses) h.st = "gone";
    const h = S.cav.horses[0]; this.vai = 0; this.cavalgar(h, null, { passo: 1.5, trote: 3.4, canter: 5.4, galope: 9 }[acao] ?? 0); const passo = (dt: number) => { S.t += dt; this.anda(V, h, dt); V.update(1, dt, -1, false); }; for (let i = 0; i < 50; i++) passo(0.05); if (acao === "morto") h.st = "dead"; this.poeCavalo(V, true); this.anima = (dt) => { passo(dt); V.horses.vestir(this.olho); };
  }
  private canhao(k: string, nivel: string) { this.detalhe(nivel); this.lod = ""; const S = this.palco(), i = S.art.guns.findIndex((g) => g.smooth === (k === "1")), o = new Guns(S).group.children[i]; o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); this.raiz.add(o); }
  private peca(k: Piece, estado: string) {
    this.detalhe("alto"); this.lod = ""; const o = { id: 1, k, x: 0, z: 0, f: 0, u: 0, p: estado === "obra" ? 0.45 : 1, r: 1, solid: 0, look: 0.6, side: 0, seats: [], by: null, cells: [], hp: estado === "avariada" ? 0.3 : 1, fire: 0, char: estado === "queimada" ? 0.85 : 0, rot: estado === "queimada" ? 0.35 : 0 } as unknown as Item;
    const falsa = { homes: { version: 1, items: [o], all: new Map() }, ter: { at: () => 0, base: [0], idx: () => 0, digVersion: 0, H: [1] }, light: 1, t: 0 } as unknown as Sim, V = new HomesView(falsa); V.update(); this.tira(V.group, 0, 0, 0.01);
  }
  private obra(id: string, nivel: string) { this.detalhe(nivel); this.lod = ""; const q = new THREE.Mesh(OBRAS[id](), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); q.castShadow = q.receiveShadow = true; this.raiz.add(q); }
  private campo(t: string) { if (!this.flora) { this.terra = new Terrain(1866); this.flora = new Flora(this.terra, noiseTexture(), new Wear(this.terra).tex); } const P = this.terra!.props, p = P.find((q) => q.t === t && q.s > 0.9) ?? P.find((q) => q.t === t)!; this.chao = this.terra!.at(p.x, p.z); this.tira(this.flora.group, p.x, p.z, 0.02); let u = 0; this.anima = (dt) => { this.flora!.uT.value = u += dt; }; }
  private async novo(k: string, pose: string, nivel: string) {
    const [F, L] = await Promise.all([import("../prototipo/figuras"), import("../prototipo/elenco")]), c = L.ELENCO[k], n = Number(nivel) || 0; await new Promise((r) => setTimeout(r, 40));
    return () => { let b = this.corpos.get(k); if (!b) this.corpos.set(k, (b = F.soldier(c.f))); let d = b; if (n) { d = this.corpos.get(k + n) ?? b.lod(...NIVEL[n]); this.corpos.set(k + n, d); } this.raiz.add(F.posed(d, (pose ? F.POSES[pose] : c.pose)(), this.E.M)); };
  }

  /** Põe um modelo na vitrine e devolve quantos triângulos ele tem. Um pedido novo cancela o anterior. */
  async mostra(m: Modelo, o: { lado: 0 | 1; acao: string; nivel: string }): Promise<number | null> {
    const eu = ++this.pedido; let monta: () => void;
    if (m.tipo === "prototipo") { monta = await this.novo(m.chave!, o.acao, o.nivel); if (eu !== this.pedido) return null; }
    else { if (m.tipo === "cavalo" || m.papel === "cavalariano") { this.men ??= new Soldiers(this.palco()); await this.men.horses.carregou; if (o.nivel !== "baixo") await this.men.horses.perto(); if (eu !== this.pedido) return null; } monta = () => { if (m.tipo === "soldado") this.soldado(m, o.lado, o.acao, o.nivel); else if (m.tipo === "cavalo") this.cavalo(o.acao, o.nivel); else if (m.tipo === "canhao") this.canhao(m.chave!, o.nivel); else if (m.tipo === "peca") this.peca(m.chave as Piece, o.acao); else if (m.tipo === "obra") this.obra(m.id, o.nivel); else this.campo(m.id); }; }
    this.raiz.clear(); this.raiz.position.set(0, 0, 0); this.elos = []; this.riscos = []; this.anima = null; this.chao = 0; monta();
    const cx = new THREE.Box3().setFromObject(this.raiz), t = cx.getSize(new THREE.Vector3()), c = cx.getCenter(new THREE.Vector3()), rente = m.tipo === "obra" && m.id !== "estaca" && m.id !== "gabiao";
    this.raiz.position.set(-c.x, rente ? -cx.min.y : -this.chao, -c.z); this.base = rente ? 0 : Math.max(-0.3, Math.min(0, cx.min.y - this.chao)); this.alto = Math.max(0.3, (rente ? t.y : cx.max.y - this.chao) - this.base); this.raio = Math.max(0.3, Math.hypot(t.x, t.z) / 2); this.zoom = 1; this.luz(); this.risca();
    let n = 0; this.raiz.traverse((q) => { const g = q as THREE.InstancedMesh; if (g.isMesh && g.visible && !this.riscos.includes(g)) n += ((g.geometry.index?.count ?? g.geometry.attributes.position.count) / 3) * (g.isInstancedMesh ? g.count : 1); }); return Math.round(n);
  }
  /** A sombra acompanha o tamanho do que está na vitrine. */
  private luz() { const { key, fl } = this.E, R = Math.max(this.alto, this.raio * 2, 1.2), k = R / 1.9; key.position.set(-1.9 * k, 4.6 * k, 2.7 * k); key.target.position.set(0, this.alto / 2, 0); Object.assign(key.shadow.camera, { left: -1.8 * k, right: 1.8 * k, top: 2 * k, bottom: -1.8 * k, near: 0.3 * k, far: 12 * k }); key.shadow.camera.updateProjectionMatrix(); key.shadow.normalBias = 0.006 * k; fl.scale.setScalar(Math.max(1, k)); }
  private risca() {
    for (const o of this.riscos) o.removeFromParent(); this.riscos = []; if (!this.fios) return; const mat = new THREE.MeshBasicMaterial({ color: 0x120c06, wireframe: true, transparent: true, opacity: 0.35 }), L: THREE.Mesh[] = []; this.raiz.traverse((q) => { if ((q as THREE.Mesh).isMesh) L.push(q as THREE.Mesh); });
    for (const q of L) { if (q.userData.normal) continue; const im = q as THREE.InstancedMesh; let w: THREE.Mesh; if (im.isInstancedMesh) { const v = new THREE.InstancedMesh(im.geometry, mat, im.count); v.instanceMatrix = im.instanceMatrix; w = v; w.position.copy(q.position); q.parent!.add(w); } else { w = new THREE.Mesh(q.geometry, mat); q.add(w); } w.frustumCulled = false; this.riscos.push(w); }
  }
  malha(on: boolean) { this.fios = on; this.risca(); }
  girar(a: number, b = 0) { this.ang += a; this.sobe = Math.max(-0.05, Math.min(1.3, this.sobe + b)); }
  aproxima(k: number) { this.zoom = Math.max(0.35, Math.min(2.2, this.zoom * k)); }
  /** Um quadro: anima, enquadra e desenha. */
  quadro(dt: number, w: number, h: number) {
    const { R, s, cam } = this.E, d = Math.min(devicePixelRatio, 2); if (!w || !h) return; const v = R.getSize(new THREE.Vector2()); if (v.x !== w || v.y !== h || R.getPixelRatio() !== d) { R.setPixelRatio(d); R.setSize(w, h, false); }
    this.anima?.(dt); this.gira.rotation.y = this.ang; cam.fov = 20; cam.aspect = w / h; const m = this.alto / 2 + this.base, half = Math.tan((10 * Math.PI) / 180), D = (Math.max(this.alto / 2, this.raio / cam.aspect) * 1.22 / half + this.raio) * this.zoom, y = m + (this.zoom < 1 ? (1 - this.zoom) * this.alto * 0.36 : 0);
    cam.near = Math.max(0.05, D / 60); cam.far = D * 8; cam.position.set(0, y + Math.sin(this.sobe) * D, Math.cos(this.sobe) * D); cam.lookAt(0, y, 0); cam.updateProjectionMatrix(); R.render(s, cam);
  }
  fim() { this.pedido++; this.raiz.clear(); this.E.R.dispose(); LOD.hi = LOD.top = false; }
}
