"use client";

import { useEffect, useState } from "react";
import { NO_CAPABILITIES, type ChatCapabilities } from "./registry";

export async function fetchCapabilities(): Promise<ChatCapabilities> {
  try {
    const response = await fetch("/api/chat/capabilities", { cache: "no-store" });
    return response.ok ? await response.json() as ChatCapabilities : NO_CAPABILITIES;
  } catch {
    return NO_CAPABILITIES;
  }
}

/** Estado real do servidor. Enquanto não chega (`loaded: false`), nada é oferecido como pronto. */
export function useCapabilities() {
  const [state, setState] = useState<{ capabilities: ChatCapabilities; loaded: boolean }>({ capabilities: NO_CAPABILITIES, loaded: false });
  useEffect(() => {
    let active = true;
    void fetchCapabilities().then((capabilities) => { if (active) setState({ capabilities, loaded: true }); });
    return () => { active = false; };
  }, []);
  return state;
}
