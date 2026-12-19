import { NextResponse } from "next/server";
import { requireEngineAccess } from "@/agents/engine/access";
import { loadEmployee } from "@/agents/engine/employee-directory";
import { openConversation, saveEmployeeMessage, saveUserMessage } from "@/agents/engine/conversation-store";
import { engineError } from "@/agents/engine/responses";
import { ToolInputError } from "@/agents/engine/contracts";
import { normalizedDocument } from "@/agents/documents/extract";
import { saveArtifact } from "@/agents/artifacts/store";
import { documentTool } from "@/agents/tools/document-tools";
import { executeRuntimeTask, ExecutionBusyError, type RuntimeTask } from "@/agents/runtime/execute";
import { LocalExecutionStore, SupabaseExecutionStore } from "@/agents/runtime/store";
import { documentReviewSchema } from "@/features/documents/contracts";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const access = await requireEngineAccess({ write: true });
    if (!rateLimit(`document:${access.actor}`, 5).allowed) return NextResponse.json({ error: "Aguarde um minuto antes de ler outro documento." }, { status: 429 });
    const form = await request.formData();
    const files = form.getAll("files");
    const employee = await loadEmployee(access, String(form.get("employeeId") ?? ""));
    if (!employee || employee.brain?.key !== "ana-financeiro") throw new ToolInputError("Selecione a Ana do Financeiro para ler o boleto.");
    if (files.length !== 1 || !(files[0] instanceof File)) throw new ToolInputError("Envie um PDF ou imagem por vez.");
    const file = files[0];
    if (file.size > 10 * 1024 * 1024 || !file.size) throw new ToolInputError("Arquivo vazio ou maior que 10 MB.");
    const store = access.mode === "connected" ? new SupabaseExecutionStore(access) : new LocalExecutionStore();
    const task: RuntimeTask = { id: crypto.randomUUID(), organizationId: access.mode === "connected" ? access.organizationId : "local", actorId: access.mode === "connected" ? access.userId : access.actor, employeeId: employee.id, skillId: "processar_documento", skillVersion: "1.0.0", input: {} };
    await store.authorize(task);
    let normalized;
    try { normalized = await normalizedDocument(new Uint8Array(await file.arrayBuffer())); }
    catch { throw new ToolInputError("Arquivo inválido. Envie PDF, PNG ou JPEG de até 10 MB e imagem de até 20 megapixels."); }
    const conversationId = access.mode === "connected" ? await openConversation(access, employee, "direct") : undefined;
    const original = await saveArtifact(access, { ...normalized, name: file.name.replace(/\.[^.]+$/, ""), employeeId: employee.id, conversationId });
    task.input = { documentId: original.fileId };
    if (access.mode === "connected") {
      const { error } = await access.db.from("tasks").insert({ id: task.id, organization_id: task.organizationId, employee_id: employee.id, created_by: access.userId, title: "Leitura de documento", description: "Extração para conferência; não cria lançamento", priority: "media", requires_approval: false, skill_id: task.skillId, skill_version: task.skillVersion, skill_input: task.input });
      if (error) throw error;
      await saveUserMessage(access, conversationId!, `Anexo: ${original.name}`);
    }
    try {
      const delivery = await executeRuntimeTask(store, task, "chat", async () => documentTool(access, request.signal), { step: async (_label, run) => run() });
      const review = documentReviewSchema.parse((delivery.input.output as { document: unknown }).document);
      if (access.mode === "connected") await saveEmployeeMessage(access, conversationId!, employee.id, "Confira os dados extraídos antes de aprovar o lançamento.", { documentReview: review }, task.id);
      return NextResponse.json({ documents: [review] }, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
      if (error instanceof ExecutionBusyError) return NextResponse.json({ taskId: task.id }, { status: 202, headers: { "Cache-Control": "private, no-store" } });
      throw error;
    }
  } catch (error) {
    if (error instanceof ToolInputError) return NextResponse.json({ error: error.message }, { status: 400, headers: { "Cache-Control": "private, no-store" } });
    return engineError(error);
  }
}
