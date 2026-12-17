"use client";

import { useEffect } from "react";
import type { ChatIntent } from "./chat-store";

/**
 * `?delegar=1` abre a conversa já no modo "Delegar" (botão "Nova delegação" do cabeçalho e
 * "Delegar tarefa" do perfil). Lido depois da montagem, para o HTML estático não divergir,
 * e removido da URL em seguida.
 */
export function useIntentFromUrl(setIntent: (intent: ChatIntent) => void) {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("delegar") !== "1") return;
    const timeout = window.setTimeout(() => {
      setIntent("delegate");
      params.delete("delegar");
      const query = params.toString();
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [setIntent]);
}
