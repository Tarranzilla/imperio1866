import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import Texto from "@/components/referencia/Texto";
export const metadata: Metadata = { title: "Estudo do rosto" };
export const dynamic = "force-static";
export default function Page() { return <main className="folha"><Texto md={readFileSync(join(process.cwd(), "docs/estudo-rostos.md"), "utf8")} /></main>; }
