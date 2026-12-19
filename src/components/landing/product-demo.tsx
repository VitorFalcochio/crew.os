"use client";

import { useMemo, useState } from "react";
import { ArrowUpDown, MessageSquarePlus, RotateCcw, UsersRound } from "lucide-react";
import { AftermeMark } from "@/design-system/components/identity";
import { Badge } from "@/design-system/components/badge";
import { CharacterPortrait } from "@/design-system/components/character";
import { MessageBlocks } from "@/components/conversation/message-blocks";
import type { MessageBlock } from "@/features/conversation/blocks";
import "./product-demo.css";

/*
 * Demonstração ILUSTRATIVA da experiência Chat First. Tudo aqui é fictício e roda só no navegador:
 * nenhuma chamada ao backend, nenhuma tarefa ou aprovação real. Os blocos usam o mesmo renderizador
 * do produto (MessageBlocks), para o site mostrar a interface de verdade e não uma imitação.
 */

type Scenario = "ask" | "delegate" | "approve";

const SCENARIOS: { id: Scenario; label: string }[] = [
  { id: "ask", label: "Perguntar" },
  { id: "delegate", label: "Pedir uma tarefa" },
  { id: "approve", label: "Aprovar" },
];

const WEEKS = [
  { week: "Semana 1", inflow: 42300, outflow: 23900 },
  { week: "Semana 2", inflow: 18700, outflow: 27900 },
  { week: "Semana 3", inflow: 15200, outflow: 18300 },
  { week: "Semana 4", inflow: 31800, outflow: 19200 },
].map((row) => ({ ...row, balance: row.inflow - row.outflow }));

const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

const SIDEBAR = [
  { id: "ana", name: "Ana", area: "Financeiro", status: "trabalhando" },
  { id: "carlos", name: "Carlos", area: "Compras", status: "disponível" },
  { id: "sofia", name: "Sofia", area: "Atendimento", status: "trabalhando" },
  { id: "lucas", name: "Lucas", area: "Comercial", status: "disponível" },
];

/** Gráfico de barras do saldo semanal: uma série, barras finas com ponta arredondada, valor no foco/hover. */
function BalanceChart() {
  const [hover, setHover] = useState<number | null>(null);
  const width = 360, height = 150, top = 16, bottom = 26;
  const max = Math.max(...WEEKS.map((row) => Math.abs(row.balance)));
  const plot = height - top - bottom;
  const hasNegative = WEEKS.some((row) => row.balance < 0);
  const zero = top + (hasNegative ? plot * (max / (max + Math.abs(Math.min(...WEEKS.map((row) => row.balance))))) : plot);
  const scale = (zero - top) / max;
  const slot = width / WEEKS.length;
  const bar = 28;
  return (
    <figure className="am-lp-chart">
      <figcaption><strong>Saldo projetado por semana</strong><span>Entradas menos saídas previstas</span></figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Saldo projetado: ${WEEKS.map((row) => `${row.week}, ${brl(row.balance)}`).join("; ")}.`}>
        <line x1="0" x2={width} y1={zero} y2={zero} className="am-lp-chart__base" />
        {WEEKS.map((row, index) => {
          const x = index * slot + (slot - bar) / 2;
          const h = Math.max(2, Math.abs(row.balance) * scale);
          const y = row.balance >= 0 ? zero - h : zero;
          const r = 4;
          // Ponta arredondada só no lado oposto à linha de base.
          const path = row.balance >= 0
            ? `M${x},${zero} V${y + r} Q${x},${y} ${x + r},${y} H${x + bar - r} Q${x + bar},${y} ${x + bar},${y + r} V${zero} Z`
            : `M${x},${zero} V${y + h - r} Q${x},${y + h} ${x + r},${y + h} H${x + bar - r} Q${x + bar},${y + h} ${x + bar},${y + h - r} V${zero} Z`;
          return (
            <g key={row.week} onMouseEnter={() => setHover(index)} onMouseLeave={() => setHover(null)}>
              <rect x={index * slot} y={0} width={slot} height={height} fill="transparent" />
              <path d={path} className="am-lp-chart__bar" data-negative={row.balance < 0 || undefined} data-active={hover === index || undefined} />
              <text x={index * slot + slot / 2} y={height - 8} textAnchor="middle" className="am-lp-chart__label">{row.week.replace("Semana ", "S")}</text>
              {(hover === index || (hover === null && index === WEEKS.length - 1)) && (
                <text x={index * slot + slot / 2} y={row.balance >= 0 ? y - 6 : y + h + 13} textAnchor="middle" className="am-lp-chart__value">{brl(row.balance)}</text>
              )}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

function SortableTable() {
  const [byBalance, setByBalance] = useState(false);
  const rows = useMemo(() => {
    const list = byBalance ? [...WEEKS].sort((a, b) => a.balance - b.balance) : WEEKS;
    return list.map((row) => ({ week: row.week, inflow: brl(row.inflow), outflow: brl(row.outflow), balance: brl(row.balance) }));
  }, [byBalance]);
  const block: MessageBlock = {
    kind: "table",
    title: "Fluxo previsto",
    columns: [{ key: "week", label: "Semana" }, { key: "inflow", label: "Entradas", numeric: true }, { key: "outflow", label: "Saídas", numeric: true }, { key: "balance", label: "Saldo", numeric: true }],
    rows,
    footer: "Semana 2 e semana 3 fecham no negativo.",
  };
  return (
    <div className="am-lp-demo__table">
      <button type="button" className="am-lp-demo__sort" aria-pressed={byBalance} onClick={() => setByBalance((value) => !value)}>
        <ArrowUpDown size={13} aria-hidden="true" /> {byBalance ? "Ordenado pelo saldo" : "Ordenar pelo saldo"}
      </button>
      <MessageBlocks blocks={[block]} />
    </div>
  );
}

function Bubble({ from, children, delay = 0 }: { from: "user" | "employee"; children: React.ReactNode; delay?: number }) {
  return <li className="am-lp-demo__msg" data-author={from} style={{ "--d": `${delay}ms` } as React.CSSProperties}>{children}</li>;
}

export function ProductDemo() {
  const [scenario, setScenario] = useState<Scenario>("ask");
  const [decision, setDecision] = useState<"pendente" | "aprovada" | "recusada" | "ajuste solicitado">("pendente");
  const [run, setRun] = useState(0);

  const pick = (next: Scenario) => { setScenario(next); setDecision("pendente"); setRun((value) => value + 1); };

  const approval: MessageBlock = {
    kind: "approval",
    approvalId: "demo-1",
    title: "Enviar 3 lembretes de cobrança",
    description: "E-mails cordiais para os clientes com faturas vencidas há mais de 10 dias.",
    impact: "3 e-mails para fora da empresa",
    risk: "médio",
    status: decision,
    amount: 9870,
  };

  return (
    <div className="am-lp-demo">
      <div className="am-lp-demo__bar">
        <div className="am-lp-demo__scenarios" role="group" aria-label="Escolha uma situação da demonstração">
          {SCENARIOS.map((item) => (
            <button key={item.id} type="button" aria-pressed={scenario === item.id} onClick={() => pick(item.id)}>{item.label}</button>
          ))}
        </div>
        <Badge tone="warning" variant="outline">Demonstração ilustrativa · dados fictícios</Badge>
      </div>

      <div className="am-laptop">
        <div className="am-laptop__lid">
          <span className="am-laptop__camera" aria-hidden="true" />
          <div className="am-lp-demo__window">
        <aside className="am-lp-demo__sidebar" aria-label="Barra lateral da demonstração">
          <div className="am-lp-demo__brand"><AftermeMark size={20} /><span>Afterme</span></div>
          <span className="am-lp-demo__nav"><MessageSquarePlus size={15} aria-hidden="true" /> Nova conversa</span>
          <span className="am-lp-demo__nav"><UsersRound size={15} aria-hidden="true" /> Geral <em>{decision === "pendente" && scenario === "approve" ? 1 : 0}</em></span>
          <p className="am-lp-demo__group">Equipe</p>
          <ul>
            {SIDEBAR.map((member) => (
              <li key={member.id} data-active={member.id === "ana" || undefined}>
                <CharacterPortrait name={member.name} characterId={member.id} employeeStatus={member.status} size="sm" />
                <span><strong>{member.name}</strong><small>{member.area}</small></span>
              </li>
            ))}
          </ul>
        </aside>

        <section className="am-lp-demo__chat" aria-label="Conversa com a Ana (demonstração)">
          <header className="am-lp-demo__head">
            <CharacterPortrait name="Ana" characterId="ana" employeeStatus="trabalhando" size="sm" />
            <div><strong>Ana</strong><span>Financeiro · trabalhando</span></div>
            <button type="button" className="am-lp-demo__replay" onClick={() => pick(scenario)} aria-label="Reproduzir a demonstração de novo"><RotateCcw size={14} aria-hidden="true" /></button>
          </header>

          <ol className="am-lp-demo__messages" key={`${scenario}-${run}`} aria-live="polite" aria-label="Mensagens da demonstração" tabIndex={0}>
            {scenario === "ask" && <>
              <Bubble from="user">Ana, como fica o caixa nas próximas quatro semanas?</Bubble>
              <Bubble from="employee" delay={500}>
                <p>O mês fecha positivo, mas as semanas 2 e 3 ficam no vermelho. Dá para cobrir antecipando dois recebimentos.</p>
                <BalanceChart />
              </Bubble>
              <Bubble from="employee" delay={900}><SortableTable /></Bubble>
            </>}

            {scenario === "delegate" && <>
              <Bubble from="user">Prepare as cobranças das faturas vencidas.</Bubble>
              <Bubble from="employee" delay={500}>
                <p>Combinado. Vou preparar e te mostro antes de enviar qualquer coisa.</p>
                <MessageBlocks blocks={[{
                  kind: "task",
                  taskId: "demo-task",
                  title: "Cobranças de faturas vencidas",
                  status: "executando",
                  steps: [
                    { label: "Consultar contas a receber", state: "done" },
                    { label: "Separar 3 faturas vencidas há mais de 10 dias", state: "done" },
                    { label: "Redigir os lembretes", state: "current" },
                    { label: "Pedir a sua aprovação", state: "pending" },
                  ],
                }]} />
              </Bubble>
            </>}

            {scenario === "approve" && <>
              <Bubble from="employee">
                <p>Os lembretes estão prontos. Nada sai sem o seu aval.</p>
                <MessageBlocks blocks={[approval]} actions={{ onApprovalDecision: (_id, value) => setDecision(value) }} />
              </Bubble>
              {decision === "aprovada" && (
                <Bubble from="employee" delay={300}>
                  <p>Enviados. Deixei o registro de cada envio.</p>
                  <MessageBlocks blocks={[{ kind: "evidence", items: [
                    { label: "Cliente A", detail: "lembrete enviado às 09:12" },
                    { label: "Cliente B", detail: "lembrete enviado às 09:12" },
                    { label: "Cliente C", detail: "lembrete enviado às 09:13" },
                  ] }]} />
                </Bubble>
              )}
              {decision !== "pendente" && decision !== "aprovada" && (
                <Bubble from="employee" delay={300}><p>{decision === "recusada" ? "Entendido, nada foi enviado." : "Certo. Me diga o que ajustar e preparo de novo."}</p></Bubble>
              )}
            </>}
          </ol>

          <div className="am-lp-demo__composer" aria-hidden="true">
            <span>Mensagem para a Ana…</span>
          </div>
        </section>
          </div>
        </div>
        <div className="am-laptop__base" aria-hidden="true"><span /></div>
        <div className="am-laptop__shadow" aria-hidden="true" />
      </div>
    </div>
  );
}
