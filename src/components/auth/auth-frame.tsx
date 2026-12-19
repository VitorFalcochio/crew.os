import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { clsx } from "clsx";
import { ThemeRoot } from "@/design-system/theme-root";
import { Logo } from "@/design-system/components/identity";
import { BRAND_ASSETS } from "@/features/landing/brand-assets";
import { REQUESTS } from "@/features/landing/content";
import { landingFontVariables } from "@/components/landing/fonts";
import { TypingPrompt } from "./typing-prompt";
import "./auth.css";

const PROMPTS = REQUESTS.map((item) => item.request);

/**
 * Moldura das telas de entrada (acesso, login, cadastro, senha e lista de espera).
 * À esquerda: logo, o formulário centralizado e o rodapé legal. À direita: um painel com a equipe e
 * uma caixa de mensagem que digita pedidos de exemplo (some no mobile). `panel` troca a caixa de
 * mensagem por outro conteúdo no topo do painel.
 */
export function AuthFrame({ children, panel }: { children: React.ReactNode; panel?: React.ReactNode }) {
  const team = BRAND_ASSETS.teamGroup;
  return (
    <ThemeRoot theme="light" className={clsx("am-auth", landingFontVariables)}>
      <div className="am-auth__side">
        <header className="am-auth__header">
          <Logo href="/" size="lg" />
          <Link href="/" className="am-auth__back"><ArrowLeft size={15} aria-hidden="true" /> Voltar ao site</Link>
        </header>
        <main className="am-auth__main">
          <div className="am-auth__form">{children}</div>
        </main>
        <footer className="am-auth__footer">
          <span>© 2026 Afterme</span>
          <Link href="/termos">Termos de uso</Link>
          <Link href="/privacidade">Privacidade</Link>
        </footer>
      </div>
      <aside className={clsx("am-auth__panel", panel ? "am-auth__panel--content" : undefined)} aria-label="O trabalho continua com a Afterme">
        <p className="am-auth__statement">O trabalho<br />continua.</p>
        <div className="am-auth__panel-top">{panel ?? <TypingPrompt prompts={PROMPTS} />}</div>
        {team && <Image src={team.src} alt={team.alt} width={team.width} height={team.height} sizes="(max-width: 960px) 0px, 50vw" preload className="am-auth__team" />}
      </aside>
    </ThemeRoot>
  );
}
