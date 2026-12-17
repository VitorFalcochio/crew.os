export type ProductTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "crewos-theme";
export const THEME_CHANGE_EVENT = "crewos:theme-change";
/** Cor da barra do navegador em cada tema: o fundo (--am-bg) do design system. */
export const THEME_COLOR: Record<ProductTheme, string> = { light: "#f7f7f5", dark: "#111110" };

/**
 * Decide o tema inicial antes da primeira pintura.
 *
 * - Preferência salva ("light" ou "dark"): sempre respeitada.
 * - Sem preferência e com sinais de uso anterior (qualquer chave `crewos*` no localStorage ou
 *   cookie de sessão do Supabase): é um usuário que já usava o produto quando o padrão era
 *   escuro. Fica no escuro, e a escolha é gravada para não mudar depois.
 * - Sem preferência e sem sinais: usuário novo, tema claro (padrão Afterme).
 *
 * Nos dois casos sem preferência a decisão é gravada na hora. Sem isso, o cadastro criaria
 * chaves `crewos*` e, no carregamento seguinte, o usuário novo seria tratado como existente.
 *
 * A função é serializada no script inline do layout raiz (`themeScript`): não pode usar nada
 * fora do próprio corpo.
 */
export function resolveInitialTheme(stored: string | null, storageKeys: Array<string | null>, cookie: string): { theme: ProductTheme; persist: boolean } {
  if (stored === "light" || stored === "dark") return { theme: stored, persist: false };
  let existing = false;
  for (let index = 0; index < storageKeys.length; index++) {
    const key = storageKeys[index];
    if (key && key.indexOf("crewos") === 0 && key !== "crewos-theme") { existing = true; break; }
  }
  if (!existing && /(^|;\s*)sb-[^=]+-auth-token/.test(cookie)) existing = true;
  return { theme: existing ? "dark" : "light", persist: true };
}

export const themeScript = `(function(){var d=document.documentElement;try{var k=[];for(var i=0;i<localStorage.length;i++)k.push(localStorage.key(i));var r=(${resolveInitialTheme.toString()})(localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)}),k,document.cookie);if(r.persist)localStorage.setItem(${JSON.stringify(THEME_STORAGE_KEY)},r.theme);d.dataset.theme=r.theme;d.style.colorScheme=r.theme;}catch(e){d.dataset.theme="light";d.style.colorScheme="light";}})();`;
