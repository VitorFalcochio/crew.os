import "server-only";
import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { TokenUsage } from "../core/contracts";

/** Registro de consumo: tokens, duração e código de erro. Nunca o conteúdo da conversa. */
export interface RunResult { status: "succeeded" | "failed"; usage?: TokenUsage; providerRequestId?: string; errorCode?: string }
export interface UsageRecorder { start(run: { provider: string; model: string }): Promise<{ finish(result: RunResult): Promise<void> }> }
export interface RunContext { operation: "chat" | "interpret" | "image"; route: string; employeeId?: string; conversationId?: string }

const report = (error: unknown) => console.error("[engine] consumo não registrado", error instanceof Error ? error.message : error);

/** Modo conectado: tabela provider_runs, gravada só pelo servidor. Falha de registro não derruba a resposta. */
export function supabaseRecorder(db: ReturnType<typeof createAdminClient>, context: RunContext & { organizationId: string; userId: string }): UsageRecorder {
  return {
    async start({ provider, model }) {
      const id = crypto.randomUUID();
      const started = Date.now();
      const { error } = await db.from("provider_runs").insert({ id, organization_id: context.organizationId, employee_id: context.employeeId ?? null, conversation_id: context.conversationId ?? null, user_id: context.userId, operation: context.operation, provider, model, model_route: context.route, status: "running" });
      if (error) report(error);
      return {
        async finish(result) {
          const { error: updateError } = await db.from("provider_runs").update({
            status: result.status, input_tokens: result.usage?.input ?? null, output_tokens: result.usage?.output ?? null, cached_input_tokens: result.usage?.cachedInput ?? null, reasoning_tokens: result.usage?.reasoning ?? null,
            provider_request_id: result.providerRequestId ?? null, error_code: result.errorCode ?? null, duration_ms: Date.now() - started, completed_at: new Date().toISOString(),
          }).eq("id", id);
          if (updateError) report(updateError);
        },
      };
    },
  };
}

/** Modo local: uma linha JSON por chamada em .crewos-data/ai-usage.jsonl (fora do git). */
export function localRecorder(context: RunContext, directory = path.join(/* turbopackIgnore: true */ process.cwd(), ".crewos-data")): UsageRecorder {
  return {
    async start({ provider, model }) {
      const at = new Date().toISOString();
      const started = Date.now();
      return {
        async finish(result) {
          try {
            await mkdir(directory, { recursive: true });
            await appendFile(path.join(directory, "ai-usage.jsonl"), `${JSON.stringify({ at, ...context, provider, model, ...result, durationMs: Date.now() - started })}\n`, { encoding: "utf8", mode: 0o600 });
          } catch (error) {
            report(error);
          }
        },
      };
    },
  };
}
