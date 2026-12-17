"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { THEME_CHANGE_EVENT, THEME_COLOR, THEME_STORAGE_KEY, type ProductTheme } from "@/lib/theme";

function subscribe(callback: () => void) {
  window.addEventListener(THEME_CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getTheme(): ProductTheme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function getServerTheme(): ProductTheme {
  return "light";
}

export function applyTheme(theme: ProductTheme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[theme]);
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

export function useProductTheme() {
  return useSyncExternalStore(subscribe, getTheme, getServerTheme);
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const theme = useProductTheme();
  const light = theme === "light";
  const label = light ? "Usar modo escuro" : "Usar modo claro";

  return <button
    type="button"
    className={compact ? "theme-toggle-compact icon-button" : "theme-toggle"}
    onClick={() => applyTheme(light ? "dark" : "light")}
    aria-label={label}
    title={label}
  >
    {light ? <Moon size={compact ? 17 : 16} /> : <Sun size={compact ? 17 : 16} />}
    {!compact && <span>{light ? "Modo escuro" : "Modo claro"}</span>}
  </button>;
}
