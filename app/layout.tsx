import type { Metadata } from "next";
import "@fontsource/old-standard-tt/400.css";
import "@fontsource/old-standard-tt/400-italic.css";
import "@fontsource/old-standard-tt/700.css";
import "@fontsource/archivo-narrow/500.css";
import "@fontsource/archivo-narrow/700.css";
import "./globals.css";

export const metadata: Metadata = { title: "Tuiuti, 1866", description: "Estratégia em tempo real com soldados autônomos na Guerra do Paraguai" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
