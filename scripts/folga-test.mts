// Qualidade automática contra computadores de mentira: placa fraca, processador fraco, tela lenta, luta que cresce e passa.
import { Folga, PASSOS, ULTIMO } from "../lib/render/folga.ts";
import { presetFor } from "../lib/settings.ts";
let bad = 0; const ok = (n: string, v: boolean, x: unknown = "") => { console.log(v ? "ok  " : "FALHA", n, x); if (!v) bad++; };
let sd = 7; const acaso = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
/** `cpu` e `gpu`: ms por quadro na qualidade inteira, no segundo `t`. `mede`: o navegador informa o tempo da placa. `fila`: um espera o outro acabar; `trava`: a placa cheia segura o processador. */
interface PC { cpu: (t: number) => number; gpu: (t: number) => number; hz?: number; mede?: boolean; trava?: boolean; fila?: boolean }
function roda(p: PC, T: number) {
  const f = new Folga(), v = 1000 / (p.hz ?? 60); let t = 0, trocas = 0, pesado = false; const H: { t: number; ms: number; placa: number; processador: number }[] = [];
  while (t < T) {
    const j = 0.92 + acaso() * 0.16, c = p.cpu(t) * [1, 0.82, 0.7][f.nivel.processador] * j, g = p.gpu(t) * (0.2 + 0.8 * f.escala ** 2) * j, ms = Math.max(v, p.fila ? c + g : Math.max(c, g)) * (acaso() < 0.01 ? 3 : 1), visto = p.trava && g > c ? g * 0.95 : c;
    t += ms / 1000; if (f.quadro(ms, visto, p.mede === false ? null : g)) trocas++; pesado ||= f.pesado; H.push({ t, ms, ...f.nivel });
  }
  const fim = H.filter((h) => h.t > T * 0.75), fps = 1000 / (fim.reduce((s, h) => s + h.ms, 0) / fim.length); return { f, trocas, pesado, H, fps: Math.round(fps), fim: `${f.escala * 100}% e alívio ${f.nivel.processador}, ${Math.round(fps)} FPS, ${trocas} trocas` };
}
const k = (v: number) => () => v;
{ const r = roda({ cpu: k(9), gpu: k(6) }, 120); ok("computador bom: nada muda", r.trocas === 0 && !r.pesado, r.fim); }
for (const mede of [true, false]) {
  const s = mede ? "" : ", sem medir a placa";
  { const r = roda({ cpu: k(8), gpu: k(24), mede }, 180); ok("placa fraca: a imagem encolhe e o ritmo chega perto de 60" + s, r.f.nivel.placa >= 2 && r.f.nivel.processador === 0 && r.fps >= 50 && !r.pesado, r.fim); }
  { const r = roda({ cpu: k(8), gpu: k(24), mede, trava: true }, 180); ok("placa fraca que segura o processador: acha a culpada" + s, r.f.nivel.placa >= 2 && r.fps >= 50, r.fim); }
  { const r = roda({ cpu: k(10), gpu: k(17), mede, fila: true }, 180); ok("placa e processador em fila: também encolhe" + s, r.f.nivel.placa >= 2 && r.fps >= 45, r.fim); }
  { const r = roda({ cpu: k(24), gpu: k(6), mede }, 180); ok("processador fraco: a imagem fica inteira" + s, r.f.nivel.placa === 0 && r.f.nivel.processador === ULTIMO, r.fim); }
  { const r = roda({ cpu: k(5), gpu: k(5), hz: 30, mede }, 400); ok("tela a 30 quadros (economia de bateria): imagem inteira e nenhuma queixa" + s, r.f.nivel.placa === 0 && r.f.nivel.processador === 0 && !r.pesado && r.trocas <= 14, r.fim); }
  { const r = roda({ cpu: k(14), gpu: k(90), mede }, 120); ok("placa muito fraca: chega ao mínimo e sugere outro nível" + s, r.f.nivel.placa === PASSOS.length - 1 && r.pesado, r.fim); }
  { const r = roda({ cpu: k(8), gpu: (t) => (t > 40 && t < 90 ? 24 : 8), mede }, 400); ok("luta que cresce e passa: reduz e depois devolve tudo" + s, r.H.some((h) => h.placa >= 2) && !r.f.reduzido, r.fim); }
  { const r = roda({ cpu: k(11), gpu: k(11), hz: 30, mede }, 300); ok("tela a 30 quadros com meio quadro de trabalho: nenhuma queixa" + s, !r.f.reduzido && !r.pesado, r.fim); }
  { const r = roda({ cpu: k(8), gpu: k(14), hz: 30, mede }, 300); ok("o mesmo, com a placa mais ocupada" + s, !r.f.reduzido && !r.pesado, r.fim); }
  { const r = roda({ cpu: k(7), gpu: k(10), hz: 50, mede }, 600); ok("tela de 50 Hz: quase não mexe" + s, !r.f.reduzido && r.trocas <= 6, r.fim); }
  { const r = roda({ cpu: k(7), gpu: (t) => (t > 40 && t < 90 ? 30 : 8), hz: 50, mede }, 500); ok("tela de 50 Hz, luta que cresce e passa: devolve tudo" + s, r.H.some((h) => h.placa >= 2) && !r.f.reduzido, r.fim); }
  { const r = roda({ cpu: (t) => (t > 40 && t < 90 ? 32 : 7), gpu: k(8), hz: 50, mede }, 500); ok("tela de 50 Hz, processador que aperta e passa: devolve tudo" + s, r.H.some((h) => h.processador > 0) && !r.f.reduzido, r.fim); }
  { const r = roda({ cpu: k(30), gpu: k(500), mede }, 200); ok("dois quadros por segundo: age assim mesmo" + s, r.f.nivel.placa === PASSOS.length - 1 && r.pesado, r.fim); }
  { const r = roda({ cpu: k(8), gpu: k(18), mede }, 900); ok("no limite: não fica indo e voltando" + s, r.trocas <= 16 && r.fps >= 52, r.fim); }
}
{ const r = roda({ cpu: k(8), gpu: k(4), hz: 144 }, 60); ok("tela de 144 Hz: nada muda", r.trocas === 0, r.fim); }
{ const r = roda({ cpu: k(45), gpu: k(6) }, 90); ok("processador muito fraco: sugere outro nível e não borra a imagem", r.pesado && r.f.nivel.placa === 0, r.fim); }
{ const f = new Folga(); let n = 0; for (let i = 0; i < 400; i++) n += +f.quadro(i % 40 ? 16.7 : 350, 8, 6); ok("um tranco por segundo não derruba a qualidade", n === 0, n); }
{ const f = new Folga(); let n = 0; for (let i = 0; i < 4000; i++) n += +f.quadro(i % 200 ? 16.7 : 30000, 8, 6); ok("aba escondida não conta", n === 0); }
{ const f = new Folga(); for (let i = 0; i < 600 && !f.reduzido; i++) f.quadro(40, 8, 38); const antes = f.nivel.placa; f.recomeca(); ok("recomeçar devolve a qualidade inteira", antes > 0 && !f.reduzido && f.escala === 1, antes); }
// a escolha do nível pelo nome da placa
const P: [string, string][] = [
  ["ANGLE (NVIDIA, NVIDIA GeForce RTX 5060 Ti (0x00002D04) Direct3D11 vs_5_0 ps_5_0, D3D11)", "completo"], ["ANGLE (NVIDIA, NVIDIA GeForce RTX 3050 Laptop GPU Direct3D11)", "completo"], ["ANGLE (AMD, AMD Radeon RX 6600 (0x000073FF) Direct3D11)", "completo"], ["ANGLE (Intel, Intel(R) Arc(TM) B580 Graphics Direct3D11)", "completo"], ["ANGLE Metal Renderer: Apple M3 Max", "completo"],
  ["ANGLE (NVIDIA, NVIDIA GeForce GTX 1050 Ti Direct3D11)", "equilibrado"], ["ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11)", "equilibrado"], ["ANGLE (AMD, AMD Radeon RX 570 Series Direct3D11)", "equilibrado"], ["ANGLE (AMD, AMD Radeon 780M Graphics Direct3D11)", "equilibrado"], ["ANGLE (Intel, Intel(R) Arc(TM) 140V GPU (16GB) Direct3D11)", "equilibrado"], ["ANGLE Metal Renderer: Apple M2", "equilibrado"], ["", "equilibrado"],
  ["ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11)", "leve"], ["ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)", "leve"], ["ANGLE (Intel, Intel(R) Graphics (0x0000A7A0) Direct3D11)", "leve"], ["ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11)", "leve"], ["ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics Direct3D11)", "leve"], ["ANGLE (AMD, AMD Radeon(TM) RX Vega 11 Graphics Direct3D11)", "leve"], ["Mali-G78", "leve"], ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))", "leve"],
];
{ const e = P.filter(([n, q]) => presetFor(n) !== q).map(([n]) => `${n}: ${presetFor(n)}`); ok("nível sugerido para cada placa", !e.length, e); }
console.log(bad ? `${bad} falhas` : "tudo certo"); process.exit(bad ? 1 : 0);
