/**
 * DADOS ILUSTRATIVOS do protótipo Chat First. Não são lidos pelo produto e não representam
 * resultados reais. Empresas, valores e e-mails são fictícios. Os fluxos mostrados seguem
 * competências que já existem em validação (contas a receber sincronizadas do Conta Azul,
 * cobrança com aprovação); o que ainda não existe aparece como bloco "capability".
 */
import type { ConversationMessage } from "@/features/conversation/blocks";

export interface PrototypeEmployee {
  id: string;
  name: string;
  role: string;
  status: string;
}

/** Contratados no protótipo. Nomes e cargos vêm do catálogo real (supabase/seed.sql). */
export const PROTOTYPE_TEAM: PrototypeEmployee[] = [
  { id: "ana", name: "Ana", role: "Financeiro Digital", status: "aguardando aprovação" },
  { id: "carlos", name: "Carlos", role: "Comprador Digital", status: "disponível" },
];

export const PROTOTYPE_HISTORY = [
  { group: "Hoje", items: [{ id: "c1", title: "Clientes com pagamento atrasado", employeeId: "ana" }, { id: "c2", title: "Cotação de material de escritório", employeeId: "carlos" }] },
  { group: "Esta semana", items: [{ id: "c3", title: "Contas a pagar da semana", employeeId: "ana" }, { id: "c4", title: "Fornecedores de embalagem", employeeId: "carlos" }] },
];

export const ANA_CONVERSATION: ConversationMessage[] = [
  { id: "m1", author: "user", createdAt: "09:12", blocks: [{ kind: "text", text: "Quais clientes estão com pagamento atrasado?" }] },
  {
    id: "m2", author: "employee", employeeId: "ana", createdAt: "09:12",
    blocks: [
      { kind: "text", text: "Encontrei 3 contas a receber vencidas. A mais antiga está com 23 dias de atraso." },
      {
        kind: "table",
        title: "Contas a receber vencidas",
        columns: [{ key: "cliente", label: "Cliente" }, { key: "vencimento", label: "Vencimento" }, { key: "atraso", label: "Atraso", numeric: true }, { key: "valor", label: "Valor", numeric: true }],
        rows: [
          { cliente: "Metalúrgica Exemplo", vencimento: "24/11", atraso: "23 dias", valor: "R$ 9.870,00" },
          { cliente: "Padaria Modelo", vencimento: "02/12", atraso: "15 dias", valor: "R$ 5.310,00" },
          { cliente: "Studio Fictício", vencimento: "10/12", atraso: "7 dias", valor: "R$ 3.250,00" },
        ],
        footer: "Total vencido: R$ 18.430,00",
      },
      { kind: "evidence", items: [{ label: "Conta Azul · contas a receber", detail: "sincronizado hoje às 08:40" }] },
    ],
  },
  { id: "m3", author: "user", createdAt: "09:14", blocks: [{ kind: "text", text: "Prepare a cobrança da Metalúrgica Exemplo." }] },
  {
    id: "m4", author: "employee", employeeId: "ana", createdAt: "09:14",
    blocks: [
      { kind: "text", text: "Preparei o e-mail de cobrança. Ele só sai depois da sua aprovação." },
      {
        kind: "task", taskId: "t-cobranca", title: "Cobrança · Metalúrgica Exemplo", status: "aguardando aprovação",
        steps: [
          { label: "Consultar o título no Conta Azul", state: "done" },
          { label: "Redigir o e-mail de cobrança", state: "done" },
          { label: "Aguardar sua aprovação", state: "current" },
          { label: "Enviar e registrar a evidência", state: "pending" },
        ],
      },
      {
        kind: "approval", approvalId: "a-cobranca", title: "Enviar cobrança para Metalúrgica Exemplo",
        description: "Assunto: “Fatura 1048 em aberto desde 24/11”. Tom cordial, com segunda via e prazo de 5 dias úteis.",
        impact: "E-mail externo para financeiro@exemplo.com.br", risk: "médio", status: "pendente", amount: 9870,
      },
    ],
  },
  { id: "m5", author: "user", createdAt: "09:20", blocks: [{ kind: "attachment", files: [{ name: "NF-e 4821.xml", size: "18 KB" }] }, { kind: "text", text: "Lança essa nota no Conta Azul?" }] },
  {
    id: "m6", author: "employee", employeeId: "ana", createdAt: "09:20",
    blocks: [
      { kind: "text", text: "Ainda não consigo lançar notas fiscais no Conta Azul. Nada foi lançado." },
      { kind: "capability", capability: "Lançamento de notas fiscais", stage: "planned", note: "Previsto no roadmap da Ana (Fase 3). Até lá, a leitura de documentos continua na Central Financeira, em validação." },
    ],
  },
];

export const CARLOS_CONVERSATION: ConversationMessage[] = [
  { id: "k1", author: "user", createdAt: "Ontem", blocks: [{ kind: "text", text: "Preciso cotar material de escritório para o mês." }] },
  {
    id: "k2", author: "employee", employeeId: "carlos", createdAt: "Ontem",
    blocks: [
      { kind: "text", text: "Separei os fornecedores cadastrados e preparei o pedido de cotação." },
      { kind: "report", title: "Resumo da requisição", summary: "3 fornecedores cadastrados · itens e quantidades conforme a sua mensagem." },
    ],
  },
];

/** Pendências: aprovações e tarefas que precisam do gestor. */
export const PROTOTYPE_PENDING = {
  approvals: [
    { employeeId: "ana", conversation: "Clientes com pagamento atrasado", approvalId: "a-cobranca", title: "Enviar cobrança para Metalúrgica Exemplo", risk: "médio" as const, amount: 9870, impact: "E-mail externo para financeiro@exemplo.com.br" },
  ],
  failed: [
    { employeeId: "carlos", conversation: "Cotação de material de escritório", title: "Enviar pedido de cotação", reason: "Gmail não conectado: a ação precisa de uma integração ativa." },
  ],
};
