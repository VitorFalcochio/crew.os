import type { ReactNode } from "react";
import { ThemeRoot } from "@/design-system/theme-root";
import { landingFontVariables } from "./fonts";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";
import "./landing.css";
import "./solutions.css";

export function SiteFrame({ children }: { children: ReactNode }) {
  return (
    <ThemeRoot theme="light" surface="marketing" className={`am-lp am-sol ${landingFontVariables}`}>
      <a href="#conteudo" className="am-lp-skip">Pular para o conteúdo</a>
      <SiteHeader home={false} />
      <main id="conteudo">{children}</main>
      <SiteFooter />
    </ThemeRoot>
  );
}
