import type { z } from "zod";
import type { ChatActivity } from "@/features/conversation/activity";
import type { MessagePart, MessagePartInput } from "@/features/interactive-ui/contracts";
import type { Approval } from "@/types/domain";

/** Etapas de uma ferramenta: cada uma vira uma atividade na conversa enquanto `run` executa. */
export interface ToolProgress { step<T>(label: string, run: () => Promise<T> | T): Promise<T>; execution?: { taskId: string; executionId: string; correlationId: string } }

/** Ferramenta oferecida ao modelo durante a conversa. Lê dados, gera arquivos ou prepara algo para aprovação. */
export interface ChatTool {
  name: string;
  /** Texto curto do que está acontecendo. */
  label: string;
  description: string;
  schema: z.ZodType;
  /** Devolve os dados para o modelo, ou um `ToolDelivery` quando há algo a entregar na conversa. */
  execute(input: unknown, progress?: ToolProgress): Promise<unknown>;
}

/** Pedido de autorização criado por uma ferramenta: nada externo acontece antes da decisão do gestor. */
export interface ChatApproval { task: { id: string; title: string; description: string }; approval: Approval }

export interface ToolDeliveryInput {
  /** O que o modelo lê. */
  output: unknown;
  /** Resumo exato do resultado, usado como resposta quando não há modelo. */
  headline: string;
  /** Detalhe técnico da atividade. */
  detail?: string;
  /** O que a conversa mostra. */
  parts?: MessagePartInput[];
  approvals?: ChatApproval[];
  state?: "done" | "waiting" | "error";
}

export class ToolDelivery {
  readonly parts: MessagePartInput[];
  readonly approvals: ChatApproval[];
  readonly state: "done" | "waiting" | "error";
  constructor(readonly input: ToolDeliveryInput) {
    this.parts = input.parts ?? [];
    this.approvals = input.approvals ?? [];
    this.state = input.state ?? (this.approvals.length ? "waiting" : "done");
  }
}

/** Falta ou erro no que foi informado. A mensagem é escrita para o gestor; a de outras exceções nunca aparece. */
export class ToolInputError extends Error {}

/** Mensagem de histórico, sem detalhe de armazenamento. */
export interface HistoryMessage { from: "user" | "employee"; text: string }

/** O que uma resposta pode trazer além do texto. */
export type DeliveryEvent =
  | { type: "activity"; activity: ChatActivity }
  | { type: "part"; part: MessagePart }
  | { type: "approval"; approval: ChatApproval };

/** Eventos enviados ao navegador (text/event-stream, um JSON por evento). */
export type ChatEvent =
  | { type: "delta"; text: string }
  | DeliveryEvent
  | { type: "done"; messageId?: string; truncated: boolean }
  | { type: "error"; code: string; message: string };
