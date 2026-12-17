"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Menu, X } from "lucide-react";
import { Logo } from "@/design-system/components/identity";
import { buttonClassName } from "@/design-system/components/button";
import { NAV_LINKS, SITE_ROUTES } from "@/features/landing/content";

/** Cabeçalho do site: fixo, ganha borda ao rolar; no mobile os links abrem num painel. */
export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    const id = window.setTimeout(onScroll, 0);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.clearTimeout(id); window.removeEventListener("scroll", onScroll); };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="am-lp-header" data-scrolled={scrolled || open || undefined}>
      <div className="am-lp-header__inner">
        <Logo href={SITE_ROUTES.home} />
        <nav aria-label="Principal" className="am-lp-header__nav">
          <ul>{NAV_LINKS.map((link) => <li key={link.href}><a href={link.href}>{link.label}</a></li>)}</ul>
        </nav>
        <div className="am-lp-header__actions">
          <Link href={SITE_ROUTES.signIn} className="am-lp-header__signin">Entrar</Link>
          <Link href={SITE_ROUTES.earlyAccess} className={buttonClassName({ size: "sm", className: "am-lp-header__cta" })}>
            Acesso antecipado <ArrowRight aria-hidden="true" />
          </Link>
          <button
            type="button"
            className="am-lp-header__toggle"
            aria-expanded={open}
            aria-controls="am-lp-mobile-nav"
            aria-label={open ? "Fechar menu" : "Abrir menu"}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>
      </div>
      <nav id="am-lp-mobile-nav" aria-label="Principal (menu)" className="am-lp-header__mobile" hidden={!open}>
        <ul>
          {NAV_LINKS.map((link) => <li key={link.href}><a href={link.href} onClick={() => setOpen(false)}>{link.label}</a></li>)}
          <li><Link href={SITE_ROUTES.signIn} onClick={() => setOpen(false)}>Entrar</Link></li>
        </ul>
      </nav>
    </header>
  );
}
