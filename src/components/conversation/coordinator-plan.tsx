"use client";

import { Badge } from "@/design-system/components/badge";
import { Button } from "@/design-system/components/button";
import { coordinatorReplySchema, type CoordinatorReply } from "@/features/conversation/coordinator";

export function CoordinatorPlan({ value, team, onRoute }: { value: CoordinatorReply; team: { id: string; name: string }[]; onRoute?: (employeeId: string, text: string) => void }) {
  const parsed = coordinatorReplySchema.safeParse(value);
  if (!parsed.success) return null;
  const reply = parsed.data;
  const planning = reply.kind === "plan" || reply.kind === "route";
  if (!planning && !reply.questions.length) return null;
  return <section className="am-coordinator-plan" aria-label={planning ? "Proposta de planejamento" : "Informações necessárias"}>
    {planning && <>
      <div className="am-coordinator-plan__head"><h3>{reply.objective || "Próximos passos"}</h3><Badge tone="neutral">{reply.kind === "plan" ? "Planejamento" : "Encaminhamento"}</Badge></div>
      <ul className="am-coordinator-plan__people">
        {reply.participants.map((participant) => <li key={participant.employeeId}>
          <div><strong>{team.find((member) => member.id === participant.employeeId)?.name ?? "Especialista"}</strong><p>{participant.responsibility}</p></div>
          <span className="am-coordinator-plan__state">Proposta</span>
        </li>)}
      </ul>
    </>}
    {reply.questions.length > 0 && <div><h4>Para avançar</h4><ul>{reply.questions.map((question) => <li key={question}>{question}</li>)}</ul></div>}
    {reply.approvals.length > 0 && <div><h4>Aprovações a confirmar</h4><ul>{reply.approvals.map((approval) => <li key={approval}>{approval}</li>)}</ul></div>}
    {planning && <p className="am-coordinator-plan__note">Nenhuma atividade foi iniciada. Este plano não autoriza ações externas.</p>}
    {reply.kind === "route" && reply.participants.length === 1 && onRoute && <div><Button type="button" variant="secondary" size="sm" onClick={() => onRoute(reply.participants[0].employeeId, reply.requestText)}>Continuar com {team.find((member) => member.id === reply.participants[0].employeeId)?.name ?? "especialista"}</Button></div>}
  </section>;
}
