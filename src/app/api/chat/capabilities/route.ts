import { requireEngineAccess } from "@/agents/engine/access";
import { chatCapabilities } from "@/agents/engine/capabilities";
import { engineError } from "@/agents/engine/responses";

/** O que a conversa pode fazer agora (IA, imagem, e-mail), para não oferecer o que não funciona. */
export async function GET() {
  try {
    return Response.json(await chatCapabilities(await requireEngineAccess({ write: false })), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return engineError(error);
  }
}
