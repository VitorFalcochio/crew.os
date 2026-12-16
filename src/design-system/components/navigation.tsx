import Link from "next/link";
import type { ReactNode } from "react";
import { clsx } from "clsx";
import { ChevronRight } from "lucide-react";

/* ------------------------------------------------------------------ barra lateral do painel */

export interface SideNavItem {
  href: string;
  label: string;
  icon?: ReactNode;
  /** Contagem real (ex.: aprovações pendentes). Omitir quando não houver dado. */
  count?: number;
}

export interface SideNavSection { label?: string; items: SideNavItem[] }

export interface SideNavProps {
  sections: SideNavSection[];
  /** href da página atual; recebe aria-current="page". */
  currentHref?: string;
  label?: string;
  header?: ReactNode;
  footer?: ReactNode;
  className?: string;
}

export function SideNav({ sections, currentHref, label = "Navegação principal", header, footer, className }: SideNavProps) {
  return (
    <nav aria-label={label} className={clsx("am-sidenav", className)}>
      {header}
      {sections.map((section, index) => (
        <div className="am-sidenav__section" key={section.label ?? index}>
          {section.label && <p className="am-sidenav__label am-overline">{section.label}</p>}
          <ul className="am-sidenav__list">
            {section.items.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="am-sidenav__link" aria-current={item.href === currentHref ? "page" : undefined}>
                  {item.icon}
                  <span className="am-sidenav__text">{item.label}</span>
                  {typeof item.count === "number" && <span className="am-sidenav__count">{item.count}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {footer}
    </nav>
  );
}

/* ------------------------------------------------------------------ trilha */

export interface BreadcrumbItem { label: string; href?: string }

export function Breadcrumbs({ items, className }: { items: BreadcrumbItem[]; className?: string }) {
  return (
    <nav aria-label="Trilha de navegação" className={clsx("am-breadcrumbs", className)}>
      <ol>
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`}>
              {last || !item.href ? <span aria-current={last ? "page" : undefined}>{item.label}</span> : <Link href={item.href}>{item.label}</Link>}
              {!last && <ChevronRight className="am-breadcrumbs__sep" size={14} aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* ------------------------------------------------------------------ cabeçalho do site comercial */

export interface SiteHeaderProps {
  logo: ReactNode;
  links: { href: string; label: string }[];
  currentHref?: string;
  actions?: ReactNode;
  className?: string;
}

export function SiteHeader({ logo, links, currentHref, actions, className }: SiteHeaderProps) {
  return (
    <header className={clsx("am-site-header", className)}>
      <div className="am-site-header__inner">
        {logo}
        <nav aria-label="Site" className="am-site-header__nav">
          <ul>
            {links.map((link) => (
              <li key={link.href}><Link href={link.href} className="am-site-header__link" aria-current={link.href === currentHref ? "page" : undefined}>{link.label}</Link></li>
            ))}
          </ul>
        </nav>
        {actions && <div className="am-site-header__actions">{actions}</div>}
      </div>
    </header>
  );
}
