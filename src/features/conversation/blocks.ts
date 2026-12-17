/**
 * Modelo de mensagem da experiência Chat First (proposta — ver docs/design/CHAT_FIRST_STRATEGY.md).
 *
 * Isto é só o CONTRATO DE APRESENTAÇÃO: nenhum runtime novo. Os blocos descrevem como um resultado
 * que já existe no runtime único (tarefas, aprovações, atividades, integration_actions) aparece
 * dentro de uma conversa. A persistência prevista é a tabela `messages` que já existe:
 * `content` guarda o texto legível e `metadata.blocks` guarda a lista abaixo.
 *
 * Regra: um bloco referencia entidades reais pelo id (taskId, approvalId). Ele nunca é a fonte
 * da verdade do estado; a UI deve reler o estado atual da entidade quando o runtime existir.
 */
import type { Approval, TaskStatus } from "@/types/domain";
import type { CapabilityStage } from "@/features/crew/capabilities";

export type MessageAuthor = "user" | "employee" | "system";

/** Fonte verificável de um dado ou de uma ação (princípio 4 do roadmap: nada sem evidência). */
export interface EvidenceItem {
  label: string;
  detail: string;
  href?: string;
}

export type StepState = "done" | "current" | "pending" | "failed";

export type MessageBlock =
  | { kind: "text"; text: string }
  | { kind: "attachment"; files: { name: string; size?: string }[] }
  | {
      kind: "table";
      title: string;
      columns: { key: string; label: string; numeric?: boolean }[];
      rows: Record<string, string>[];
      /** Resumo opcional abaixo da tabela (ex.: total). */
      footer?: string;
    }
  | {
      kind: "task";
      taskId: string;
      title: string;
      status: TaskStatus;
      /** Passos registrados pelo runtime (task_steps). Vazio quando ainda não há. */
      steps: { label: string; state: StepState }[];
      /** Resultado ou motivo da falha, como o runtime registrou. */
      detail?: string;
    }
  | {
      kind: "approval";
      approvalId: string;
      title: string;
      description: string;
      impact: string;
      risk: Approval["risk"];
      status: Approval["status"];
      amount?: number;
      /** Ações externas (e-mails) são revisadas na tela própria antes de decidir. */
      reviewHref?: string;
    }
  | { kind: "evidence"; items: EvidenceItem[] }
  | { kind: "report"; title: string; summary: string; href?: string }
  /** Pedido que depende de uma competência ainda não disponível: explica em vez de simular. */
  | { kind: "capability"; capability: string; stage: CapabilityStage; note: string };

export type MessageBlockKind = MessageBlock["kind"];

export const MESSAGE_BLOCK_KINDS = ["text", "attachment", "table", "task", "approval", "evidence", "report", "capability"] as const satisfies readonly MessageBlockKind[];

export interface ConversationMessage {
  id: string;
  author: MessageAuthor;
  employeeId?: string;
  /** Horário exibido (ISO no runtime; texto livre aceito no protótipo). */
  createdAt: string;
  blocks: MessageBlock[];
}

export const CAPABILITY_STAGE_LABEL: Record<CapabilityStage, string> = {
  available: "Disponível",
  validation: "Em validação",
  planned: "Planejada",
};

const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Texto legível de um bloco: vai para `messages.content`, leitores de tela e busca no histórico. */
export function blockToText(block: MessageBlock): string {
  switch (block.kind) {
    case "text": return block.text;
    case "attachment": return `Anexo: ${block.files.map((file) => file.name).join(", ")}`;
    case "table": return `${block.title} (${block.rows.length} ${block.rows.length === 1 ? "linha" : "linhas"})`;
    case "task": return `Tarefa: ${block.title}`;
    case "approval": return `Aprovação: ${block.title}${block.amount !== undefined ? ` · ${brl(block.amount)}` : ""}`;
    case "evidence": return `Evidências: ${block.items.map((item) => item.label).join(", ")}`;
    case "report": return `Relatório: ${block.title}`;
    case "capability": return `${block.capability}: ${CAPABILITY_STAGE_LABEL[block.stage].toLocaleLowerCase("pt-BR")}`;
  }
}

/** Linha da tabela `messages` (migração 202608060001) para uma mensagem. Sem I/O. */
export function toMessageRow(message: ConversationMessage, conversationId: string) {
  return {
    conversation_id: conversationId,
    sender_type: message.author,
    content: message.blocks.map(blockToText).join("\n"),
    metadata: { blocks: message.blocks },
  };
}
