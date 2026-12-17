"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { ThemeRoot } from "@/design-system/theme-root";
import { shellDocumentTitle } from "@/features/shell/navigation";
import { ShellSidebar } from "./shell-sidebar";
import { ShellHeader } from "./shell-header";
import "./shell.css";

// Mesma chave do menu anterior: quem já tinha recolhido a barra continua com ela recolhida.
const COLLAPSED_KEY = "crewos-sidebar-collapsed";
const COLLAPSED_EVENT = "crewos:sidebar-change";

function subscribeCollapsed(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(COLLAPSED_EVENT, callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener(COLLAPSED_EVENT, callback); };
}
const readCollapsed = () => window.localStorage.getItem(COLLAPSED_KEY) === "1";
const readCollapsedOnServer = () => false;

/**
 * Estrutura da área autenticada (Afterme).
 * A coluna de conteúdo mantém as classes `app-shell` e `content`: as páginas internas ainda usam
 * o CSS legado, que depende delas, e só são migradas nas próximas etapas.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, readCollapsedOnServer);
  const drawerRef = useRef<HTMLDialogElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  function toggleCollapsed() {
    window.localStorage.setItem(COLLAPSED_KEY, collapsed ? "0" : "1");
    window.dispatchEvent(new Event(COLLAPSED_EVENT));
  }

  function openDrawer() { drawerRef.current?.showModal(); setDrawerOpen(true); }
  function closeDrawer() { drawerRef.current?.close(); }

  // Título da aba por rota. As páginas são client components e não exportam metadata; o Next
  // reaplica o título do layout em cada navegação (inclusive para a mesma rota), então o título
  // é reaplicado sempre que for trocado.
  useEffect(() => {
    const desired = shellDocumentTitle(pathname);
    const apply = () => { if (document.title !== desired) document.title = desired; };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [pathname]);
  // Fecha o menu móvel quando a rota muda (navegação pelo histórico, por exemplo).
  useEffect(() => { drawerRef.current?.close(); }, [pathname]);

  return (
    <ThemeRoot className="am-shell" data-sidebar={collapsed ? "collapsed" : "expanded"}>
      <a href="#conteudo" className="am-shell__skip">Pular para o conteúdo</a>
      <aside className="am-shell__sidebar" aria-label="Barra lateral">
        <ShellSidebar collapsed={collapsed} onToggleCollapsed={toggleCollapsed} />
      </aside>

      <dialog
        ref={drawerRef}
        id="am-shell-drawer"
        className="am-shell__drawer"
        aria-label="Menu"
        onClose={() => setDrawerOpen(false)}
        onClick={(event) => { if (event.target === event.currentTarget) closeDrawer(); }}
      >
        <div className="am-shell__drawer-panel">
          <button type="button" className="am-shell__drawer-close" onClick={closeDrawer} aria-label="Fechar menu"><X size={18} aria-hidden="true" /></button>
          {drawerOpen && <ShellSidebar onNavigate={closeDrawer} />}
        </div>
      </dialog>

      <div className="am-shell__main app-shell">
        <ShellHeader onOpenMenu={openDrawer} menuOpen={drawerOpen} />
        <main id="conteudo" className="content am-shell__content" tabIndex={-1}>{children}</main>
      </div>
    </ThemeRoot>
  );
}
