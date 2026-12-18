// Cercado dos prisioneiros: moirões e duas cordas, com a entrada voltada para o campo.
import * as THREE from "three";
import { YARD } from "../sim/prison";
import type { Sim } from "../sim/sim";
import { PEN } from "../sim/terrain";
import { mergeGeometries, paint } from "./ground";

export function pens(sim: Sim) {
  const T = sim.ter, L: THREE.BufferGeometry[] = [];
  PEN.forEach((p, side) => {
    const hw = YARD.w / 2, hd = YARD.d / 2, f = side ? 1 : -1, C: [number, number][] = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
    for (let e = 0; e < 4; e++) {
      const [ax, az] = C[e], [bx, bz] = C[(e + 1) % 4], len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 2.2), gate = Math.sign((az + bz) / 2) === f && az === bz; // lado da entrada
      for (let k = 0; k <= n; k++) { const u = k / n, x = p.x + ax + (bx - ax) * u, z = p.z + az + (bz - az) * u; if (gate && Math.abs(x - p.x) < 1.6) continue; L.push(paint(new THREE.CylinderGeometry(0.06, 0.08, 1.35, 5).translate(x, T.at(x, z) + 0.6, z), 0x5d4a35, 0.25)); }
      for (const y of [0.55, 1.05]) for (const [u0, u1] of gate ? [[0, 0.5 - 1.6 / len], [0.5 + 1.6 / len, 1]] : [[0, 1]]) {
        const x0 = p.x + ax + (bx - ax) * u0, z0 = p.z + az + (bz - az) * u0, x1 = p.x + ax + (bx - ax) * u1, z1 = p.z + az + (bz - az) * u1, l = Math.hypot(x1 - x0, z1 - z0), h = (T.at(x0, z0) + T.at(x1, z1)) / 2;
        L.push(paint(new THREE.BoxGeometry(0.025, 0.025, l).rotateY(Math.atan2(x1 - x0, z1 - z0)).translate((x0 + x1) / 2, h + y, (z0 + z1) / 2), 0x8f7b55, 0.2));
      }
    }
  });
  const m = new THREE.Mesh(mergeGeometries(L.map((g) => { g.deleteAttribute("uv"); return g; }))!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })); m.castShadow = m.receiveShadow = true; return m;
}
