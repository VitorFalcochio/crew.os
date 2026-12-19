import { z } from "zod";
import { parseMentions } from "./understanding";
import type { StoredChatMessage } from "./chat-store";

export const COORDINATOR_ID = "afterme-coordinator";
export const coordinatorProposalSchema = z.object({
  kind: z.enum(["response", "clarification", "route", "plan"]),
  text: z.string().trim().min(1).max(600),
  objective: z.string().trim().max(200),
  participants: z.array(z.object({ employeeId: z.string().min(1).max(80), responsibility: z.string().trim().min(1).max(180) }).strict()).max(7),
  questions: z.array(z.string().trim().min(1).max(220)).max(3),
  approvals: z.array(z.string().trim().min(1).max(180)).max(3),
}).strict();
export const coordinatorReplySchema = coordinatorProposalSchema.extend({ requestText: z.string().max(4000) });
export type CoordinatorProposal = z.infer<typeof coordinatorProposalSchema>;
export type CoordinatorReply = z.infer<typeof coordinatorReplySchema>;
export interface CoordinatorMember { id: string; name: string }

const uniqueQuestions = (items: string[]) => [...new Map(items.map((value) => [value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[?!.\s]+$/g, ""), value])).values()];

export function coordinatorFallback(requestText: string): CoordinatorReply {
  return { kind: "clarification", text: "Qual resultado você quer alcançar? Posso organizar um plano ou encaminhar o pedido a uma especialidade. Use @ para falar diretamente com uma pessoa.", objective: "", participants: [], questions: [], approvals: [], requestText };
}

/** Plans contain proposals only. A language model cannot set execution state or create an approval. */
export function finalizeCoordination(value: unknown, team: CoordinatorMember[], requestText: string): CoordinatorReply {
  const proposal = coordinatorProposalSchema.parse(value);
  const allowed = new Set(team.map((member) => member.id));
  if (proposal.participants.some((item) => !allowed.has(item.employeeId))) throw new Error("Coordinator referenced an unavailable employee");
  const participants = [...new Map(proposal.participants.map((item) => [item.employeeId, item])).values()];
  let kind = proposal.kind;
  if (kind === "plan" || kind === "route") kind = participants.length > 1 ? "plan" : participants.length === 1 ? "route" : "clarification";
  const planning = kind === "plan" || kind === "route";
  return {
    ...proposal, kind, requestText,
    text: kind === "plan" ? "Organizei os próximos passos em uma proposta integrada." : kind === "route" ? "Esta solicitação pode ser encaminhada à especialidade indicada abaixo." : kind === "clarification" && proposal.questions.length ? "Para organizar os próximos passos, preciso confirmar:" : proposal.text,
    participants: planning ? participants : [], questions: uniqueQuestions(proposal.questions), approvals: planning ? uniqueQuestions(proposal.approvals) : [],
  };
}

/** Central dispatch boundary: zero automatic employee calls, or exactly one explicitly mentioned. */
export async function dispatchGeneralMessage<T>(input: { text: string; team: CoordinatorMember[] }, handlers: {
  coordinate: (text: string, selected: string[]) => Promise<CoordinatorReply>;
  specialist: (employeeId: string, text: string) => Promise<T>;
}): Promise<{ kind: "coordinator"; value: CoordinatorReply } | { kind: "specialist"; employeeId: string; value: T }> {
  const mentions = parseMentions(input.text, input.team);
  if (!mentions.text.trim()) return { kind: "coordinator", value: { ...coordinatorFallback(input.text), text: "Escreva o pedido junto com a menção para eu saber como ajudar." } };
  if (mentions.ids.length === 1 && !mentions.everyone) {
    const employeeId = mentions.ids[0];
    return { kind: "specialist", employeeId, value: await handlers.specialist(employeeId, mentions.text) };
  }
  return { kind: "coordinator", value: await handlers.coordinate(input.text, mentions.everyone ? [] : mentions.ids) };
}

/** One visual response even if a specialist returned an answer plus a product error/form. */
export function consolidateSpecialistMessages(messages: StoredChatMessage[]): StoredChatMessage[] {
  if (messages.length <= 1) return messages;
  const primary = messages.find((item) => item.from === "employee") ?? messages[0];
  return [{ ...primary, text: messages.map((item) => item.text).filter(Boolean).join("\n\n"),
    parts: messages.flatMap((item) => item.parts ?? []), activities: messages.flatMap((item) => item.activities ?? []),
  }];
}
