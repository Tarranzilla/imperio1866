import { fabrica, type Pedido } from "./fabrica";
self.onmessage = (e: MessageEvent<{ id: number; p: Pedido }>) => { const r = fabrica(e.data.p); (self as unknown as Worker).postMessage({ id: e.data.id, r }, [...new Set(r.map((x) => x.buffer))] as Transferable[]); };
