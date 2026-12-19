import { z } from "zod";

export const delegationSchema = z.object({
  organizationId: z.uuid(),
  employeeId: z.string().min(1),
  title: z.string().min(4).max(160),
  description: z.string().min(10).max(10_000),
  priority: z.enum(["baixa", "média", "alta", "urgente"]),
  requiresApproval: z.boolean().default(true),
});

export interface TokenUsage { input: number; output: number; cachedInput?: number; reasoning?: number }
export interface RunInfo { usage?: TokenUsage; providerRequestId?: string }
export interface GenerateTextInput { system: string; prompt: string; temperature?: number; maxOutputTokens?: number; safetyIdentifier?: string; reasoningEffort?: "none" | "low" | "medium" | "high" | "xhigh" | "max"; signal?: AbortSignal; /** Consumo da chamada, também quando o método devolve só o resultado. */ onRun?: (run: RunInfo) => void }
export interface GenerateTextResult extends RunInfo { text: string }
export interface StructuredInput<T> extends GenerateTextInput { schema: z.ZodType<T>; schemaName?: string }

/* Conversa com ferramentas, sem formato de nenhum provedor. */
export interface ModelToolCall { id: string; name: string; /** JSON como veio do modelo; quem executa valida. */ arguments: string }
export interface ModelTool { name: string; description: string; parameters: Record<string, unknown> }
export type ModelMessage =
  | { role: "user" | "assistant"; content: string }
  /** Turno do modelo que pediu ferramentas. `providerState` é opaco: só o provedor que o criou o lê. */
  | { role: "tool_request"; content: string; calls: ModelToolCall[]; providerState?: unknown }
  | { role: "tool_result"; callId: string; content: string };
export interface StreamTurnInput { system: string; messages: ModelMessage[]; tools?: ModelTool[]; toolChoice?: "auto" | "none"; maxOutputTokens?: number; reasoningEffort?: GenerateTextInput["reasoningEffort"]; safetyIdentifier?: string; signal?: AbortSignal }
export type ModelStreamEvent =
  | { type: "text"; delta: string }
  | { type: "tool_call"; call: ModelToolCall }
  | { type: "completed"; usage?: TokenUsage; providerRequestId?: string; /** Parou por limite de tamanho ou filtro. */ truncated: boolean; providerState?: unknown };

export interface GenerateImageInput { prompt: string; size: "1024x1024" | "1024x1536" | "1536x1024"; safetyIdentifier?: string; signal?: AbortSignal }
export interface GenerateImageResult extends RunInfo { /** PNG. */ bytes: Buffer }

export interface AIProvider {
  readonly key: string;
  readonly model: string;
  generateText(input: GenerateTextInput): Promise<GenerateTextResult>;
  generateStructured<T>(input: StructuredInput<T>): Promise<T>;
  streamTurn(input: StreamTurnInput): AsyncIterable<ModelStreamEvent>;
  /** Ausente em provedores sem geração de imagem. */
  generateImage?(input: GenerateImageInput): Promise<GenerateImageResult>;
}

export interface ToolContext { organizationId: string; employeeId: string; taskId: string; approved: boolean; recordActivity: (title: string, metadata?: Record<string, unknown>) => Promise<void> }
export interface ToolResult<T = unknown> { ok: boolean; data?: T; error?: string }
export interface EmployeeTool<TInput = unknown, TOutput = unknown> {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly requiresApproval: boolean;
  execute(input: TInput, context: ToolContext): Promise<ToolResult<TOutput>>;
}

export interface EmployeeRuntimeContext { organizationId: string; employeeId: string; taskId: string; identityMemory: string[]; organizationMemory: string[]; operationalMemory: string[]; permissions: string[] }
