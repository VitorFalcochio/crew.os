import type { HTMLAttributes, ReactNode } from "react";
import { clsx } from "clsx";

export type BadgeTone = "neutral" | "brand" | "success" | "warning" | "danger" | "info";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  variant?: "soft" | "outline";
  /** Ponto de status antes do texto. */
  dot?: boolean;
  icon?: ReactNode;
}

export function Badge({ tone = "neutral", variant = "soft", dot, icon, className, children, ...props }: BadgeProps) {
  return (
    <span className={clsx("am-badge", tone !== "neutral" && `am-badge--${tone}`, variant === "outline" && "am-badge--outline", className)} {...props}>
      {dot && <span className="am-badge__dot" aria-hidden="true" />}
      {icon}
      {children}
    </span>
  );
}

/**
 * Tom e rótulo para os status reais de tarefa/aprovação do produto (ver migrations).
 * Status desconhecido cai em "neutral" com o próprio texto, nunca em "sucesso".
 */
const STATUS: Record<string, { tone: BadgeTone; label: string }> = {
  recebida: { tone: "neutral", label: "Recebida" },
  planejando: { tone: "info", label: "Planejando" },
  executando: { tone: "info", label: "Em execução" },
  aguardando_aprovacao: { tone: "warning", label: "Aguardando aprovação" },
  aguardando_ferramenta: { tone: "warning", label: "Aguardando ferramenta" },
  concluida: { tone: "success", label: "Concluída" },
  falhou: { tone: "danger", label: "Falhou" },
  cancelada: { tone: "neutral", label: "Cancelada" },
  pendente: { tone: "warning", label: "Pendente" },
  aprovada: { tone: "success", label: "Aprovada" },
  recusada: { tone: "danger", label: "Recusada" },
  ajuste_solicitado: { tone: "info", label: "Ajuste solicitado" },
  trabalhando: { tone: "info", label: "Trabalhando" },
  disponivel: { tone: "success", label: "Disponível" },
  pausado: { tone: "neutral", label: "Pausado" },
  com_erro: { tone: "danger", label: "Com erro" },
  configurando: { tone: "neutral", label: "Configurando" },
};

export function statusBadgeProps(status: string): { tone: BadgeTone; label: string } {
  const key = status.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, "_");
  return STATUS[key] ?? { tone: "neutral", label: status };
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const { tone, label } = statusBadgeProps(status);
  return <Badge tone={tone} dot className={className}>{label}</Badge>;
}
