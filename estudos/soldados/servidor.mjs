// Serve o ateliê do estudo e guarda as imagens que ele produz. Uso: node estudos/soldados/servidor.mjs
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const dir = path.dirname(fileURLToPath(import.meta.url)), raiz = path.join(dir, "../.."), three = path.join(raiz, "node_modules/three"), proto = path.join(raiz, "lib/prototipo"), out = path.join(raiz, "public/referencia"), T = { ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".json": "application/json", ".webp": "image/webp", ".png": "image/png" };
fs.mkdirSync(path.join(out, "img"), { recursive: true });
http.createServer((q, r) => {
  const u = decodeURIComponent(new URL(q.url, "http://x").pathname); r.setHeader("Access-Control-Allow-Origin", "http://localhost:3466"); r.setHeader("Cache-Control", "no-store");
  if (q.method === "OPTIONS") { r.setHeader("Access-Control-Allow-Headers", "*"); return r.end(); }
  if (q.method === "POST" && /^\/salvar\/[\w-]+\.(webp|png|json|jpg)$/.test(u)) { const b = []; q.on("data", (c) => b.push(c)); q.on("end", () => { fs.writeFileSync(path.join(u.endsWith("json") ? dir : path.join(out, "img"), path.basename(u)), Buffer.concat(b)); r.end("ok"); }); return; }
  const root = u.startsWith("/three/") ? three : /^\/(corpo|figuras|elenco|cena)\.js$/.test(u) ? proto : dir, f = path.join(root, u.startsWith("/three/") ? u.slice(7) : u === "/" ? "atelie.html" : u);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); } r.setHeader("Content-Type", T[path.extname(f)] ?? "application/octet-stream"); fs.createReadStream(f).pipe(r);
}).listen(3477, "127.0.0.1", () => console.log("ateliê em http://localhost:3477"));
