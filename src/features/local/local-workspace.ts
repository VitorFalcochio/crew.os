import { employees, integrations } from "@/features/demo/services/seed";
import type { DemoState, Employee } from "@/types/domain";

export const LOCAL_ACCOUNT_KEY = "crewos-local-account-v1";
export const LOCAL_SESSION_KEY = "crewos-local-session-v1";
export const LOCAL_WORKSPACE_KEY = "crewos-local-workspace-v1";

export interface LocalAccount {
  name: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  createdAt: string;
}

export interface LocalCompany {
  name: string;
  industry: string;
  size: string;
  departments: string;
  difficulties: string;
}

export interface LocalWorkspace {
  version: 1;
  account: Pick<LocalAccount, "name" | "email">;
  company: LocalCompany;
  state: DemoState;
  createdAt: string;
  updatedAt: string;
}

function storageAvailable() {
  return typeof window !== "undefined" && Boolean(window.localStorage);
}

async function hashPassword(password: string, salt: string) {
  const bytes = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await window.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function createLocalAccount(input: { name: string; email: string; password: string }) {
  if (!storageAvailable()) throw new Error("Armazenamento local indisponível");
  const passwordSalt = crypto.randomUUID();
  const account: LocalAccount = {
    name: input.name.trim(),
    email: input.email.trim().toLocaleLowerCase("pt-BR"),
    passwordHash: await hashPassword(input.password, passwordSalt),
    passwordSalt,
    createdAt: new Date().toISOString(),
  };
  window.localStorage.setItem(LOCAL_ACCOUNT_KEY, JSON.stringify(account));
  window.localStorage.setItem(LOCAL_SESSION_KEY, account.email);
  return account;
}

export async function authenticateLocalAccount(email: string, password: string) {
  const account = readLocalAccount();
  if (!account) return false;
  const matches = account.email === email.trim().toLocaleLowerCase("pt-BR") && account.passwordHash === await hashPassword(password, account.passwordSalt);
  if (matches) window.localStorage.setItem(LOCAL_SESSION_KEY, account.email);
  return matches;
}

export function readLocalAccount(): LocalAccount | null {
  if (!storageAvailable()) return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_ACCOUNT_KEY);
    return raw ? JSON.parse(raw) as LocalAccount : null;
  } catch {
    return null;
  }
}

export function hasLocalSession() {
  if (!storageAvailable()) return false;
  const account = readLocalAccount();
  return Boolean(account && window.localStorage.getItem(LOCAL_SESSION_KEY) === account.email);
}

export function clearLocalSession() {
  if (storageAvailable()) window.localStorage.removeItem(LOCAL_SESSION_KEY);
}

export function clearLocalMvp() {
  if (!storageAvailable()) return;
  window.localStorage.removeItem(LOCAL_ACCOUNT_KEY);
  window.localStorage.removeItem(LOCAL_SESSION_KEY);
  window.localStorage.removeItem(LOCAL_WORKSPACE_KEY);
  window.localStorage.removeItem("crewos-company-settings");
  window.localStorage.removeItem("crewos-sidebar-collapsed");
}

/** Funcionário padrão no começo do trabalho: especialidades do catálogo, sem os números de exemplo. */
const newcomer = (employee: Employee): Employee => ({ ...employee, status: "disponível", currentTask: "Sem tarefa no momento", tasksCompleted: 0, savings: 0, performance: 0, successRate: 0, averageTime: "—" });

/**
 * Toda empresa tem todos os funcionários padrão. Quem já está salvo fica como está (status, tarefas,
 * números); quem falta entra. Também limpa os campos de contratação e preço dos dados antigos.
 */
export function withDefaultTeam(stored: Employee[]): Employee[] {
  const clean = stored.map((item) => {
    const { hired, monthlyPrice, ...employee } = item as Employee & { hired?: boolean; monthlyPrice?: number };
    void monthlyPrice;
    return hired === false ? { ...employee, currentTask: "Sem tarefa no momento" } : employee;
  });
  const byId = new Map(clean.map((employee) => [employee.id, employee]));
  const known = new Set(employees.map((employee) => employee.id));
  return [...employees.map((employee) => byId.get(employee.id) ?? newcomer(employee)), ...clean.filter((employee) => !known.has(employee.id))];
}

export function createLocalWorkspace(company: LocalCompany) {
  const account = readLocalAccount();
  if (!account) throw new Error("Crie sua conta local antes de configurar a empresa");
  const now = new Date().toISOString();
  const state: DemoState = {
    employees: employees.map(newcomer),
    tasks: [],
    approvals: [],
    activities: [{ id: crypto.randomUUID(), title: "Empresa criada no MVP local", description: `${company.name} iniciou um ambiente local de validação. Nenhuma ação externa será executada.`, type: "sistema", createdAt: "Agora" }],
    integrations: integrations.map((integration) => ({ ...integration, connected: false })),
    financialAccounts: [],
    financialBalances: [],
    financialCollectionEvents: [],
    financialDocuments: [],
    financialEntries: [],
    anaAuditEvents: [],
    financialHandoffs: [],
    financialBudgets: [],
    procurementRequests: [],
    suppliers: [],
    supplierQuotes: [],
    supportCases: [],
    salesLeads: [],
  };
  const workspace: LocalWorkspace = {
    version: 1,
    account: { name: account.name, email: account.email },
    company,
    state,
    createdAt: now,
    updatedAt: now,
  };
  writeLocalWorkspace(workspace);
  return workspace;
}

/** Empresa padrão do ambiente de testes (a mesma sugerida no onboarding). */
export const DEFAULT_LOCAL_COMPANY: LocalCompany = {
  name: "Construtora Alpha",
  industry: "Construção civil",
  size: "11-50",
  departments: "Financeiro, Compras, Comercial",
  difficulties: "Acompanhar vencimentos, cobrar clientes e comparar fornecedores sem perder prazos.",
};

/**
 * Modo de testes sem Supabase: o acesso já foi validado pelo /acesso (cookie no servidor), então a
 * conta e a empresa locais são criadas automaticamente quando não existem. Leva direto ao chat, sem
 * cadastro nem onboarding. O que já existir no navegador é mantido.
 */
export async function ensureLocalDevWorkspace() {
  if (!storageAvailable()) throw new Error("Armazenamento local indisponível");
  const account = readLocalAccount();
  if (!account) await createLocalAccount({ name: "Equipe de testes", email: "teste@afterme.local", password: crypto.randomUUID() });
  else window.localStorage.setItem(LOCAL_SESSION_KEY, account.email);
  return readLocalWorkspace() ?? createLocalWorkspace(DEFAULT_LOCAL_COMPANY);
}

export function readLocalWorkspace(): LocalWorkspace | null {
  if (!storageAvailable()) return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_WORKSPACE_KEY);
    const workspace = raw ? JSON.parse(raw) as LocalWorkspace : null;
    if (workspace?.version !== 1) return null;
    return { ...workspace, state: { ...workspace.state, employees: withDefaultTeam(workspace.state.employees), financialAccounts: workspace.state.financialAccounts ?? [], financialBalances: workspace.state.financialBalances ?? [], financialCollectionEvents: workspace.state.financialCollectionEvents ?? [], financialDocuments: workspace.state.financialDocuments ?? [], financialEntries: workspace.state.financialEntries ?? [], anaAuditEvents: workspace.state.anaAuditEvents ?? [], financialHandoffs: workspace.state.financialHandoffs ?? [], financialBudgets: workspace.state.financialBudgets ?? [], procurementRequests: workspace.state.procurementRequests ?? [], suppliers: workspace.state.suppliers ?? [], supplierQuotes: workspace.state.supplierQuotes ?? [], supportCases: workspace.state.supportCases ?? [], salesLeads: workspace.state.salesLeads ?? [] } };
  } catch {
    return null;
  }
}

export function writeLocalWorkspace(workspace: LocalWorkspace) {
  if (!storageAvailable()) return;
  window.localStorage.setItem(LOCAL_WORKSPACE_KEY, JSON.stringify({ ...workspace, updatedAt: new Date().toISOString() }));
}

export function writeLocalState(state: DemoState) {
  const workspace = readLocalWorkspace();
  if (!workspace) return;
  writeLocalWorkspace({ ...workspace, state });
}
