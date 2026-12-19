import Link from "next/link";
import { Logo } from "@/design-system/components/identity";
import { RESOURCE_LINKS, SECTION_IDS, SITE_ROUTES } from "@/features/landing/content";
import { homeHref, SOLUTION_LINKS, solutionHref } from "@/features/landing/solution-links";

export function SiteFooter({ home = false }: { home?: boolean }) {
  return (
    <footer className="am-lp-footer">
      <div className="am-lp-container am-lp-footer__grid">
        <div className="am-lp-footer__brand"><Logo href={SITE_ROUTES.home} /><p>Você pode parar. O trabalho continua.</p></div>
        <nav aria-label="Produto">
          <h2>Produto</h2>
          <ul>
            <li><a href={homeHref(`#${SECTION_IDS.how}`, home)}>Como funciona</a></li>
            <li><a href={homeHref(`#${SECTION_IDS.automation}`, home)}>Pedidos de exemplo</a></li>
            <li><a href={homeHref(`#${SECTION_IDS.benefits}`, home)}>Benefícios</a></li>
          </ul>
        </nav>
        <nav aria-label="Soluções">
          <h2>Soluções</h2>
          <ul>
            <li><Link href={SITE_ROUTES.solutions}>Todas as soluções</Link></li>
            {SOLUTION_LINKS.map((link) => <li key={link.slug}><Link href={solutionHref(link.slug)}>{link.label}</Link></li>)}
          </ul>
        </nav>
        <nav aria-label="Recursos">
          <h2>Recursos</h2>
          <ul>
            {RESOURCE_LINKS.map((link) => <li key={link.href}><a href={homeHref(link.href, home)}>{link.label}</a></li>)}
            <li><a href={homeHref(`#${SECTION_IDS.faq}`, home)}>Perguntas frequentes</a></li>
          </ul>
        </nav>
        <nav aria-label="Empresa">
          <h2>Empresa</h2>
          <ul><li><Link href={SITE_ROUTES.earlyAccess}>Acesso antecipado</Link></li><li><Link href={SITE_ROUTES.signIn}>Entrar</Link></li></ul>
        </nav>
        <nav aria-label="Legal">
          <h2>Legal</h2>
          <ul><li><Link href={SITE_ROUTES.terms}>Termos de uso</Link></li><li><Link href={SITE_ROUTES.privacy}>Privacidade</Link></li></ul>
        </nav>
      </div>
      <div className="am-lp-container am-lp-footer__base">
        <small>© 2026 Afterme. Em desenvolvimento.</small>
        <small>Uma equipe digital, com responsabilidades e limites por área.</small>
      </div>
    </footer>
  );
}
