"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Menu, X } from "lucide-react";
import { Logo } from "@/design-system/components/identity";
import { LANDING_EMPLOYEES, RESOURCE_LINKS, SECTION_IDS, SITE_ROUTES, employeeAnchor } from "@/features/landing/content";
import { homeHref, SOLUTION_LINKS, solutionHref } from "@/features/landing/solution-links";

type MenuId = "employees" | "resources" | "solutions";

const EMPLOYEE_LINKS = LANDING_EMPLOYEES.map((employee) => ({ href: `#${employeeAnchor(employee.id)}`, label: employee.name, note: employee.area }));
const RESOURCES = RESOURCE_LINKS.map((link) => ({ href: link.href, label: link.label, note: undefined }));
const SOLUTION_MENU = [{ href: SITE_ROUTES.solutions, label: "Todas as soluções", note: "Explore por área da empresa" }, ...SOLUTION_LINKS.map((link) => ({ href: solutionHref(link.slug), label: link.label, note: undefined }))];

function Dropdown({ id, label, links, open, onToggle, onClose }: {
  id: MenuId;
  label: string;
  links: { href: string; label: string; note?: string }[];
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  return (
    <li className="am-lp-nav__item" data-open={open || undefined}>
      <button type="button" className="am-lp-nav__trigger" aria-expanded={open} aria-controls={`am-lp-menu-${id}`} onClick={onToggle}>
        {label} <ChevronDown size={14} aria-hidden="true" />
      </button>
      <ul id={`am-lp-menu-${id}`} className="am-lp-nav__panel" hidden={!open}>
        {links.map((link) => (
          <li key={link.href}>
            <a href={link.href} onClick={onClose}>
              <strong>{link.label}</strong>
              {link.note && <span>{link.note}</span>}
            </a>
          </li>
        ))}
      </ul>
    </li>
  );
}

/** Cabeçalho fixo: transparente sobre o hero, translúcido com desfoque ao rolar; no mobile vira um painel. */
export function SiteHeader({ home = true }: { home?: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [menu, setMenu] = useState<MenuId | null>(null);
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    const id = window.setTimeout(onScroll, 0);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.clearTimeout(id); window.removeEventListener("scroll", onScroll); };
  }, []);

  useEffect(() => {
    if (!mobile && !menu) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMobile(false);
      setMenu(null);
    };
    const onPointer = (event: PointerEvent) => { if (menu && !nav.current?.contains(event.target as Node)) setMenu(null); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onPointer); };
  }, [mobile, menu]);

  const toggle = (id: MenuId) => setMenu((current) => (current === id ? null : id));
  const closeAll = () => { setMenu(null); setMobile(false); };
  const employeeLinks = EMPLOYEE_LINKS.map((link) => ({ ...link, href: homeHref(link.href, home) }));
  const resourceLinks = RESOURCES.map((link) => ({ ...link, href: homeHref(link.href, home) }));

  return (
    <header className="am-lp-header" data-scrolled={scrolled || mobile || undefined}>
      <div className="am-lp-header__inner">
        <Logo href={SITE_ROUTES.home} />
        <nav ref={nav} aria-label="Principal" className="am-lp-header__nav">
          <ul className="am-lp-nav">
            <Dropdown id="solutions" label="Soluções" links={SOLUTION_MENU} open={menu === "solutions"} onToggle={() => toggle("solutions")} onClose={closeAll} />
            <Dropdown id="employees" label="Funcionários" links={employeeLinks} open={menu === "employees"} onToggle={() => toggle("employees")} onClose={closeAll} />
            <Dropdown id="resources" label="Recursos" links={resourceLinks} open={menu === "resources"} onToggle={() => toggle("resources")} onClose={closeAll} />
            <li><a className="am-lp-nav__link" href={homeHref(`#${SECTION_IDS.faq}`, home)}>Perguntas</a></li>
          </ul>
        </nav>
        <div className="am-lp-header__actions">
          <Link href={SITE_ROUTES.signIn} className="am-lp-header__signin">Entrar</Link>
          <Link href={SITE_ROUTES.earlyAccess} className="am-lp-pill am-lp-pill--sm am-lp-header__cta">Começar</Link>
          <button
            type="button"
            className="am-lp-header__toggle"
            aria-expanded={mobile}
            aria-controls="am-lp-mobile-nav"
            aria-label={mobile ? "Fechar menu" : "Abrir menu"}
            onClick={() => setMobile((value) => !value)}
          >
            {mobile ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>
      </div>
      <nav id="am-lp-mobile-nav" aria-label="Principal (menu)" className="am-lp-header__mobile" hidden={!mobile}>
        <p className="am-lp-header__group">Soluções</p>
        <ul>
          {SOLUTION_MENU.map((link) => <li key={link.href}><Link href={link.href} onClick={closeAll}>{link.label}</Link></li>)}
        </ul>
        <p className="am-lp-header__group">Funcionários</p>
        <ul className="am-lp-header__grid">
          {employeeLinks.map((link) => <li key={link.href}><a href={link.href} onClick={closeAll}>{link.label} <span>{link.note}</span></a></li>)}
        </ul>
        <p className="am-lp-header__group">Recursos</p>
        <ul>
          {resourceLinks.map((link) => <li key={link.href}><a href={link.href} onClick={closeAll}>{link.label}</a></li>)}
          <li><a href={homeHref(`#${SECTION_IDS.faq}`, home)} onClick={closeAll}>Perguntas frequentes</a></li>
          <li><Link href={SITE_ROUTES.signIn} onClick={closeAll}>Entrar</Link></li>
        </ul>
        <Link href={SITE_ROUTES.earlyAccess} className="am-lp-pill am-lp-header__mobile-cta" onClick={closeAll}>Começar</Link>
      </nav>
    </header>
  );
}
