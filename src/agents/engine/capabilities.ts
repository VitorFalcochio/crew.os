import "server-only";
import type { ChatCapabilities, SkillRequirement } from "@/features/skills/registry";
import type { MessagePartInput } from "@/features/interactive-ui/contracts";
import { getLocalGoogleConnection } from "@/integrations/providers/google/local-credential-store";
import { imageModel } from "../providers/model-router";
import { isAIConfigured } from "../providers/provider-registry";
import type { EngineAccess } from "./access";

/** O que está configurado agora no servidor. Só booleanos: nenhum nome de conta, chave ou modelo sai daqui. */
export async function chatCapabilities(access: EngineAccess): Promise<ChatCapabilities> {
  const ai = isAIConfigured();
  return { ai, image: ai && Boolean(imageModel()), email: (await gmailStatus(access)) === "connected" };
}

/** O envio real pela conversa existe só no modo local; no conectado o gateway ainda usa adaptadores simulados. */
async function gmailStatus(access: EngineAccess): Promise<"connected" | "disconnected" | "requires_reauth" | "unsupported"> {
  if (access.mode === "connected" || process.env.NODE_ENV === "production") return "unsupported";
  const connection = await getLocalGoogleConnection();
  if (!connection) return "disconnected";
  return connection.capabilities.includes("email.send") ? "connected" : "requires_reauth";
}

const CONFIGURE: Record<Exclude<SkillRequirement, "email">, string> = {
  ai: "Configure o Provedor por API em Configurações no desenvolvimento local, ou a chave do provedor no servidor.",
  image: "Configure OPENAI_MODEL_IMAGE no servidor para gerar imagens.",
};

/** Aviso, dentro da conversa, do que precisa ser conectado ou configurado. */
export async function missingPart(access: EngineAccess, requirement: SkillRequirement): Promise<MessagePartInput> {
  const id = crypto.randomUUID();
  if (requirement !== "email") return { id, state: "unavailable", kind: "text", reason: CONFIGURE[requirement] };
  const status = await gmailStatus(access);
  if (status === "unsupported" || status === "connected") return { id, state: "unavailable", kind: "integration", reason: "O envio de e-mails pela conversa ainda não existe neste ambiente." };
  return {
    id, state: "ready",
    block: {
      kind: "integration", provider: "google-workspace", label: "Gmail", status, reconnectHref: "/configuracoes?tab=integracoes",
      detail: status === "disconnected" ? "Conecte o Google Workspace para preparar e enviar e-mails. Cada envio continua dependendo da sua aprovação." : "A conexão atual não permite enviar e-mails. Reconecte e autorize o envio.",
    },
  };
}
