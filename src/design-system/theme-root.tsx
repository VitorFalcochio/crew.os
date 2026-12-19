import type { HTMLAttributes, Ref } from "react";
import { clsx } from "clsx";
import { aftermeFontVariables } from "./fonts";
import "./tokens.css";
import "./components.css";
import "./rebrand.css";

export type AftermeTheme = "light" | "dark";

export interface ThemeRootProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * "app" (padrão) segue o seletor claro/escuro do produto (`<html data-theme>`).
   * "light" ou "dark" fixam o tema, como na vitrine.
   */
  theme?: AftermeTheme | "app";
  /** "app" usa o fundo do painel; "marketing" usa o fundo do site. */
  surface?: "app" | "marketing";
  ref?: Ref<HTMLDivElement>;
}

/**
 * Ativa o design system Afterme para a subárvore: tokens, fontes e tema.
 * Fora de um ThemeRoot, nenhum estilo `am-` tem efeito, o que permite adoção gradual.
 */
export function ThemeRoot({ theme = "app", surface = "app", className, style, ...props }: ThemeRootProps) {
  return (
    <div
      className={clsx("am-theme", aftermeFontVariables, className)}
      data-am-theme={theme === "app" ? undefined : theme}
      style={surface === "marketing" ? { background: "var(--am-bg-marketing)", ...style } : style}
      {...props}
    />
  );
}
