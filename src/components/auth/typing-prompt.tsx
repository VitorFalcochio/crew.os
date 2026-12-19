"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";

/**
 * Caixa de mensagem decorativa que "digita" pedidos de exemplo à equipe, um após o outro.
 * Com movimento reduzido, mostra o primeiro pedido inteiro, parado.
 */
export function TypingPrompt({ prompts }: { prompts: string[] }) {
  const [text, setText] = useState("");

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = window.setTimeout(() => setText(prompts[0] ?? ""), 0);
      return () => window.clearTimeout(id);
    }
    let index = 0, length = 0, deleting = false;
    let timer = 0;
    const tick = () => {
      const full = prompts[index] ?? "";
      if (!deleting) {
        length += 1;
        setText(full.slice(0, length));
        if (length >= full.length) { deleting = true; timer = window.setTimeout(tick, 2200); return; }
        timer = window.setTimeout(tick, 42 + Math.random() * 40);
      } else {
        length -= 2;
        setText(full.slice(0, Math.max(0, length)));
        if (length <= 0) { deleting = false; length = 0; index = (index + 1) % prompts.length; timer = window.setTimeout(tick, 450); return; }
        timer = window.setTimeout(tick, 18);
      }
    };
    timer = window.setTimeout(tick, 600);
    return () => window.clearTimeout(timer);
  }, [prompts]);

  return (
    <div className="am-auth__prompt" aria-hidden="true">
      <p>{text}<span className="am-auth__caret" /></p>
      <span className="am-auth__send"><ArrowUp size={20} /></span>
    </div>
  );
}
