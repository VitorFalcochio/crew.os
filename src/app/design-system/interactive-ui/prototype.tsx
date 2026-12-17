"use client";

import { useMemo, useRef, useState } from "react";
import { Moon, Pause, Play, RotateCcw, Sun } from "lucide-react";
import { Badge, Button, CharacterPortrait, IconButton, ThemeRoot } from "@/design-system";
import { applyTheme, useProductTheme } from "@/components/layout/theme-toggle";
import { MessageParts, type PartActions } from "@/components/interactive-ui/message-parts";
import { acceptModelBlocks, partToText } from "@/features/interactive-ui/contracts";
import { applyRuntimeEvent } from "@/features/interactive-ui/events";
import { CASH_MESSAGE, COLLECTION_MESSAGE, ILLUSTRATIVE_EVENTS, RAW_MODEL_OUTPUT, STATES_MESSAGE, TOOLS_MESSAGE, type PrototypeMessage } from "./fixtures";
import "@/components/conversation/conversation.css";
import "@/components/interactive-ui/aiui.css";
import "./prototype.css";

/** No protótipo nenhuma ação é executada: os botões ficam desabilitados com o motivo. */
const ACTIONS: PartActions = { disabledReason: "Protótipo: nenhuma ação é executada" };

const EVENT_LABEL: Record<string, string> = {
  "task.step": "passo da tarefa",
  "task.status": "status da tarefa",
  "approval.resolved": "aprovação decidida",
  "action.succeeded": "ação registrada",
};

function Message({ message }: { message: PrototypeMessage }) {
  if (message.from === "user") {
    return <li className="aiui-proto__msg" data-author="user"><span className="am-sr-only">Você:</span><p>{message.parts.map(partToText).join("\n")}</p></li>;
  }
  return <li className="aiui-proto__msg" data-author="employee"><span className="am-sr-only">Ana:</span><MessageParts parts={message.parts} actions={ACTIONS} /></li>;
}

export function InteractiveUIPrototype() {
  const theme = useProductTheme();
  const [collection, setCollection] = useState(COLLECTION_MESSAGE);
  const [log, setLog] = useState<{ seq: number; label: string; outcome: string; reason?: string }[]>([]);
  const [playing, setPlaying] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const state = useRef({ index: 0, seq: -1 });
  const current = useRef(COLLECTION_MESSAGE);
  const filtered = useMemo(() => acceptModelBlocks(RAW_MODEL_OUTPUT, ["runtime", "integration", "illustrative"]), []);

  const step = () => {
    const event = ILLUSTRATIVE_EVENTS[state.current.index] as { type: string; seq: number } | undefined;
    if (!event) { setPlaying(false); return; }
    // Fora do setState: o redutor é puro, e o log e o `seq` são atualizados uma única vez.
    const index = current.current.findIndex((message) => message.from === "employee");
    const result = applyRuntimeEvent(current.current[index].parts, event, state.current.seq);
    state.current.seq = result.seq;
    current.current = current.current.map((message, position) => position === index ? { ...message, parts: result.parts } : message);
    setCollection(current.current);
    setLog((entries) => [...entries, { seq: event.seq, label: EVENT_LABEL[event.type] ?? event.type, outcome: result.outcome, reason: result.reason }]);
    state.current.index += 1;
    timer.current = setTimeout(step, 1100);
  };

  const play = () => { if (playing) { if (timer.current) clearTimeout(timer.current); setPlaying(false); return; } setPlaying(true); step(); };
  const reset = () => { if (timer.current) clearTimeout(timer.current); state.current = { index: 0, seq: -1 }; current.current = COLLECTION_MESSAGE; setPlaying(false); setLog([]); setCollection(COLLECTION_MESSAGE); };

  return (
    <ThemeRoot className="aiui-proto">
      <header className="aiui-proto__header">
      <p className="aiui-proto__ribbon">Protótipo isolado · dados ilustrativos · nenhuma ação é executada</p>
      <div className="aiui-proto__top">
        <CharacterPortrait name="Ana" size="sm" />
        <div><h1>Ana</h1><p>Afterme Interactive UI · contrato v2</p></div>
        <IconButton size="sm" label={theme === "light" ? "Usar tema escuro" : "Usar tema claro"} icon={theme === "light" ? <Moon size={15} /> : <Sun size={15} />} onClick={() => applyTheme(theme === "light" ? "dark" : "light")} />
      </div>
      </header>

      <main className="aiui-proto__main">
        <ol className="aiui-proto__thread" aria-label="Conversa com a Ana">
          {CASH_MESSAGE.map((message) => <Message key={message.id} message={message} />)}
          {collection.map((message) => <Message key={message.id} message={message} />)}
          <li className="aiui-proto__events" aria-label="Eventos do runtime">
            <div className="aiui-proto__events-head">
              <strong>Eventos ilustrativos do runtime</strong>
              <span>
                <Button size="sm" variant="secondary" onClick={play}>{playing ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}{playing ? "Pausar" : log.length ? "Continuar" : "Reproduzir"}</Button>
                <Button size="sm" variant="ghost" onClick={reset} disabled={log.length === 0}><RotateCcw size={13} aria-hidden="true" />Recomeçar</Button>
              </span>
            </div>
            <p>No produto, estes eventos chegam do runtime (tasks, task_steps, approvals, integration_actions). Aqui são fixos e servem para mostrar a atualização progressiva da tarefa acima.</p>
            {log.length > 0 && (
              <ol className="aiui-proto__log" aria-live="polite">
                {log.map((entry) => <li key={entry.seq} data-outcome={entry.outcome}><span>#{entry.seq} {entry.label}</span><Badge tone={entry.outcome === "applied" ? "success" : entry.outcome === "refused" ? "danger" : "neutral"}>{entry.outcome === "applied" ? "aplicado" : entry.outcome === "refused" ? "recusado" : "ignorado"}</Badge>{entry.reason && <small>{entry.reason}</small>}</li>)}
              </ol>
            )}
          </li>
          {TOOLS_MESSAGE.map((message) => <Message key={message.id} message={message} />)}
          <Message message={STATES_MESSAGE} />
          <li className="aiui-proto__events" aria-label="Validação da saída do modelo">
            <strong>Saída do modelo, depois do filtro</strong>
            <p>{RAW_MODEL_OUTPUT.length} blocos recebidos, {filtered.parts.length} aceito(s), {filtered.rejected.length} descartado(s).</p>
            <ul className="aiui-proto__log">
              {filtered.rejected.map((entry) => <li key={entry.index} data-outcome="refused"><span>Bloco {entry.index + 1}</span><Badge tone="danger">descartado</Badge><small>{entry.reason}</small></li>)}
            </ul>
          </li>
        </ol>
      </main>
    </ThemeRoot>
  );
}
