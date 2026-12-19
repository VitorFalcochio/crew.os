"use client";

/**
 * O que a pessoa está fazendo agora, com o que o servidor informou. Durante o pedido, uma linha por
 * etapa; ao terminar, recolhe em uma frase e os detalhes técnicos ficam a um clique.
 */
import { Check, ChevronRight, Clock3, LoaderCircle, TriangleAlert } from "lucide-react";
import { summarizeActivities, type ChatActivity } from "@/features/conversation/activity";

const ICON = { running: LoaderCircle, done: Check, error: TriangleAlert, waiting: Clock3 };
const STATE = { running: "em andamento", done: "concluída", error: "não concluída", waiting: "aguardando a sua autorização" };
const duration = (ms: number) => ms < 1_000 ? `${Math.round(ms)} ms` : `${(ms / 1_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s`;

function StateIcon({ state }: { state: ChatActivity["state"] }) {
  const Icon = ICON[state];
  return <Icon size={14} aria-hidden="true" />;
}

function Steps({ activities, details }: { activities: ChatActivity[]; details: boolean }) {
  return (
    <ul className="am-chat-steps">
      {activities.map((item) => (
        <li key={item.id} data-state={item.state}>
          <StateIcon state={item.state} />
          <span>{item.label}<span className="am-sr-only">, {STATE[item.state]}</span>{details && item.detail && <small>{item.detail}</small>}</span>
          {details && item.ms !== undefined && <time>{duration(item.ms)}</time>}
        </li>
      ))}
    </ul>
  );
}

export function ActivityTrail({ activities, live }: { activities: ChatActivity[]; live?: boolean }) {
  if (!activities.length) return null;
  if (live) return <Steps activities={activities} details={false} />;
  const summary = summarizeActivities(activities);
  return (
    <details className="am-chat-trail" data-state={summary.state}>
      <summary><StateIcon state={summary.state} /><span>{summary.label}</span><ChevronRight className="am-chat-trail__chevron" size={13} aria-hidden="true" /></summary>
      <Steps activities={activities} details />
    </details>
  );
}
