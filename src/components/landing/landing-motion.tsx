"use client";

import { useEffect } from "react";

/**
 * Entrada suave das seções ao rolar. Sem JavaScript, ou com movimento reduzido, tudo aparece
 * direto: o estado escondido só existe quando `data-motion="on"` está no contêiner do site.
 */
export function LandingMotion({ rootId }: { rootId: string }) {
  useEffect(() => {
    const root = document.getElementById(rootId);
    if (!root) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
    // Quem já está na tela ao carregar não anima: evita piscar o conteúdo visível.
    const fold = window.innerHeight;
    for (const target of targets) if (target.getBoundingClientRect().top < fold) target.dataset.revealed = "";
    root.dataset.motion = "on";
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        (entry.target as HTMLElement).dataset.revealed = "";
        observer.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    targets.forEach((target) => { if (!("revealed" in target.dataset)) observer.observe(target); });
    return () => observer.disconnect();
  }, [rootId]);
  return null;
}
