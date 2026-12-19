import "server-only";
import { z } from "zod";
import { employees as catalog } from "@/features/demo/services/seed";
import { accountsToEntries, todayInBrazil, type FinanceSnapshot } from "@/features/finance/finance-snapshot";
import type { FinancialAccount } from "@/types/domain";
import type { EmployeeBrain } from "../brains/brain";
import { resolveEmployeeBrain } from "../brains/registry";
import { financeTools, type FinanceArea, type FinanceSource } from "../tools/finance-tools";
import { saveArtifact } from "../artifacts/store";
import { createProvider } from "../providers/provider-registry";
import { imageModel } from "../providers/model-router";
import { fileTools, imageTool, workTool } from "../tools/common-tools";
import { collectionTool, followupEmailTool, quoteRequestTool, supportEmailTool } from "../tools/email-tools";
import { financeDeliveryTools } from "../tools/finance-delivery-tools";
import { purchasingTools, salesTools, taxTools } from "../tools/operations-tools";
import type { Workbench } from "../tools/workbench";
import { recorderFor, type EngineAccess } from "./access";
import { chatCapabilities, missingPart } from "./capabilities";
import type { ChatTool } from "./contracts";
import type { EmployeeIdentity } from "./identity";
import { runtimeTool } from "../runtime/tool-adapter";
import { documentTool } from "../tools/document-tools";

type Connected = Extract<EngineAccess, { mode: "connected" }>;
export interface LoadedEmployee extends Omit<EmployeeIdentity, "brain"> { brain?: EmployeeBrain; organization?: { name?: string; industry?: string } }

const list = (value: unknown) => Array.isArray(value) ? value.map(String) : [];

/** Identidade do funcionário, sempre do servidor: banco (da empresa da sessão) ou catálogo local. */
export async function loadEmployee(access: EngineAccess, id: string): Promise<LoadedEmployee | undefined> {
  if (access.mode === "local") {
    const found = catalog.find((employee) => employee.id === id);
    if (!found) return undefined;
    return {
      id, name: found.name, role: found.role, department: found.department, skills: found.skills,
      instructions: found.responsibilities.length ? `Responsabilidades: ${found.responsibilities.join("; ")}.` : undefined,
      brain: resolveEmployeeBrain({ role: found.role, department: found.department, name: found.name }),
    };
  }
  if (!z.uuid().safeParse(id).success) return undefined;
  const [employee, organization] = await Promise.all([
    access.db.from("digital_employees").select("id,name,role_name,department,configuration").eq("id", id).eq("organization_id", access.organizationId).maybeSingle(),
    access.db.from("organizations").select("name,industry").eq("id", access.organizationId).maybeSingle(),
  ]);
  if (employee.error) throw employee.error;
  if (organization.error) throw organization.error;
  const row = employee.data;
  if (!row) return undefined;
  const configuration = (row.configuration ?? {}) as Record<string, unknown>;
  return {
    id: String(row.id), name: String(row.name), role: String(row.role_name), department: String(row.department), skills: list(configuration.skills),
    instructions: typeof configuration.instructions === "string" ? configuration.instructions : undefined,
    brain: resolveEmployeeBrain({ brainKey: configuration.brainKey, role: String(row.role_name), department: String(row.department), name: String(row.name) }),
    organization: { name: organization.data?.name ?? undefined, industry: organization.data?.industry ?? undefined },
  };
}

/* ------------------------------------------------------------------ ferramentas */

const AREA_CAPABILITY: Record<string, FinanceArea> = {
  "finance.accountsPayable.list": "payable",
  "finance.accountsReceivable.list": "receivable",
  "finance.cashFlow.read": "cash_flow",
  "finance.balance.read": "balance",
};
const PAGE = 1_000;
const MAX_ACCOUNTS = 20_000;

/** Todas as contas da empresa. O PostgREST corta em 1.000 linhas, e um total parcial seria um total errado. */
async function allAccounts(access: Connected) {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await access.db.from("financial_accounts").select("id,customer_name,document,amount,due_date,direction,status").eq("organization_id", access.organizationId).order("id").range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return rows;
    if (rows.length >= MAX_ACCOUNTS) throw new Error(`Mais de ${MAX_ACCOUNTS} contas: total não calculado`);
  }
}

async function loadConnectedSnapshot(access: Connected, employeeId: string, today: string): Promise<FinanceSnapshot> {
  const [accounts, balances, tasks, approvals] = await Promise.all([
    allAccounts(access),
    access.db.from("financial_balances").select("account_name,balance,balance_at").eq("organization_id", access.organizationId).eq("active", true).limit(200),
    access.db.from("tasks").select("title,status").eq("organization_id", access.organizationId).eq("employee_id", employeeId).order("created_at", { ascending: false }).limit(20),
    access.db.from("approvals").select("title,status,impact").eq("organization_id", access.organizationId).eq("employee_id", employeeId).order("requested_at", { ascending: false }).limit(20),
  ]);
  for (const result of [balances, tasks, approvals]) if (result.error) throw result.error;
  return {
    entries: accountsToEntries(accounts.map((row) => ({
      id: String(row.id), customerName: String(row.customer_name), document: String(row.document ?? "Sem documento"), amount: Number(row.amount), dueDate: String(row.due_date),
      direction: row.direction as FinancialAccount["direction"], status: row.status as FinancialAccount["status"], createdAt: "",
    })), today),
    balances: (balances.data ?? []).map((row) => ({ accountName: String(row.account_name), balance: Number(row.balance), balanceAt: String(row.balance_at) })),
    documents: [],
    tasks: (tasks.data ?? []).map((row) => ({ title: String(row.title), status: String(row.status) })),
    approvals: (approvals.data ?? []).map((row) => ({ title: String(row.title), status: String(row.status), impact: String(row.impact ?? "") })),
  };
}

const EMPTY: FinanceSnapshot = { entries: [], balances: [], documents: [], tasks: [], approvals: [] };

/** Ferramentas do funcionário para esta conversa, já com as permissões aplicadas. */
export async function toolsFor(access: EngineAccess, employee: LoadedEmployee & { brain: EmployeeBrain }, localSnapshot: FinanceSnapshot = EMPTY, options: { conversationId?: string; signal?: AbortSignal; rawRuntimeTools?: boolean } = {}): Promise<ChatTool[]> {
  const today = todayInBrazil();
  let loading: Promise<FinanceSnapshot> | undefined;
  // Uma leitura por resposta: os números de várias consultas seguidas batem entre si.
  const load = () => loading ??= access.mode === "connected" ? loadConnectedSnapshot(access, employee.id, today) : Promise.resolve(localSnapshot);
  const bench: Workbench = {
    today,
    company: access.mode === "connected" ? employee.organization?.name : localSnapshot.company,
    employee: { id: employee.id, name: employee.name },
    save: (file) => saveArtifact(access, { ...file, employeeId: employee.id, conversationId: options.conversationId }),
    missing: async (requirement) => (await chatCapabilities(access))[requirement] ? undefined : missingPart(access, requirement),
  };
  const common = [workTool(load), ...fileTools(bench)];
  switch (employee.brain.key) {
    case "ana-financeiro": {
      const source = await financeSource(access, employee.id, today, load);
      const reading = financeTools(source, employee.brain);
      const delivery = [...financeDeliveryTools(source, employee.brain, bench), ...(!source.denied.has("payable") ? [documentTool(access, options.signal)] : [])];
      return [...reading, ...(options.rawRuntimeTools ? delivery : delivery.map((tool) => runtimeTool(access, employee.id, tool))), ...(reading.length && !source.denied.has("receivable") ? [collectionTool(bench, load)] : []), ...common];
    }
    case "carlos-compras": return [...purchasingTools(bench), quoteRequestTool(bench), ...common];
    case "sofia-atendimento": return [supportEmailTool(bench), ...common];
    case "lucas-comercial": return [...salesTools(bench), followupEmailTool(bench), ...common];
    case "marta-fiscal": return [...taxTools(bench, load), ...common];
    case "julia-marketing": {
      const model = imageModel();
      const image = model && (await chatCapabilities(access)).image
        ? [imageTool(bench, { provider: createProvider(model), recorder: recorderFor(access, { operation: "image", route: "image", employeeId: employee.id, conversationId: options.conversationId }), safetyIdentifier: access.actor, signal: options.signal })]
        : [];
      return [...image, ...common];
    }
    default: return common;
  }
}

async function financeSource(access: EngineAccess, employeeId: string, today: string, load: () => Promise<FinanceSnapshot>): Promise<FinanceSource> {
  const denied = new Set<FinanceArea>();
  if (access.mode === "connected") {
    const { data, error } = await access.db.from("employee_permissions").select("capability,allowed").eq("organization_id", access.organizationId).eq("employee_id", employeeId).in("capability", Object.keys(AREA_CAPABILITY));
    // Sem conseguir ler as permissões, não se consulta nada.
    if (error) throw error;
    for (const row of data ?? []) if (row.allowed === false) denied.add(AREA_CAPABILITY[String(row.capability)]);
  }
  return { denied, today, load, label: access.mode === "connected" ? "contas sincronizadas da empresa" : "dados locais do navegador (ambiente de teste)" };
}
