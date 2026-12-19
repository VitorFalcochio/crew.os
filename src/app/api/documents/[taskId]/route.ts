import { NextResponse } from "next/server";
import { z } from "zod";
import { requireEngineAccess, type EngineAccess } from "@/agents/engine/access";
import { readArtifact } from "@/agents/artifacts/store";
import { openConversation, saveEmployeeMessage } from "@/agents/engine/conversation-store";
import { engineError } from "@/agents/engine/responses";
import { documentApprovalSchema, documentReviewSchema } from "@/features/documents/contracts";

type Context = { params: Promise<{ taskId: string }> };
async function ownedReview(access: EngineAccess, taskId: string) {
  if (access.mode !== "connected") return undefined;
  const { data, error } = await access.db.from("skill_executions").select("output,status,employee_id").eq("organization_id", access.organizationId).eq("actor_id", access.userId).eq("task_id", taskId).eq("skill_id", "processar_documento").order("started_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  const parsed = documentReviewSchema.safeParse(data?.output?.document);
  if (data?.status === "running") return { status: "running" as const };
  if (!parsed.success || !await readArtifact(access, parsed.data.documentId)) return undefined;
  // A worker may have won ownership. Persist its review once, without running extraction again.
  const conversation = await openConversation(access, { id: data!.employee_id, name: "Ana" }, "direct");
  await saveEmployeeMessage(access, conversation, data!.employee_id, "Confira os dados extraídos antes de aprovar o lançamento.", { documentReview: parsed.data }, taskId);
  return { status: "ready" as const, document: parsed.data };
}

export async function GET(_request: Request, context: Context) {
  try {
    const access = await requireEngineAccess({ write: false });
    const taskId = z.uuid().parse((await context.params).taskId);
    const result = await ownedReview(access, taskId);
    if (!result) return NextResponse.json({ error: "Documento indisponível." }, { status: 404 });
    let accountId: string | undefined;
    if (access.mode === "connected" && result.status === "ready") {
      const { data, error } = await access.db.from("financial_accounts").select("id").eq("organization_id", access.organizationId).eq("source", "document-review").eq("metadata->>documentHash", result.document.hash).maybeSingle();
      if (error) throw error;
      accountId = data?.id;
    }
    return NextResponse.json({ ...result, accountId }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return engineError(error); }
}

export async function POST(request: Request, context: Context) {
  try {
    const access = await requireEngineAccess({ write: true });
    const taskId = z.uuid().parse((await context.params).taskId);
    const review = documentApprovalSchema.parse(await request.json());
    const owned = await ownedReview(access, taskId);
    if (access.mode !== "connected" || owned?.status !== "ready") return NextResponse.json({ error: "Documento indisponível." }, { status: 404 });
    const { data, error } = await access.admin.rpc("approve_document_entry", { p_organization: access.organizationId, p_task: taskId, p_actor: access.userId, p_review: review });
    if (error) return NextResponse.json({ error: "Não foi possível aprovar. Confira suas permissões e se o documento já foi lançado com outros dados." }, { status: error.code === "42501" ? 403 : 409 });
    return NextResponse.json({ accountId: data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return engineError(error); }
}
