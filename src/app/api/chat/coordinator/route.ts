import { z } from "zod";
import { recorderFor, requireEngineAccess } from "@/agents/engine/access";
import { engineError } from "@/agents/engine/responses";
import { loadEmployee } from "@/agents/engine/employee-directory";
import { coordinateRequest } from "@/agents/coordination/coordinator";
import { createModelProvider } from "@/agents/providers/model-router";
import { isAIConfigured } from "@/agents/providers/provider-registry";
import { runtimeSkills } from "@/agents/runtime/registry";
import { skillsOf } from "@/features/skills/registry";
import { parseMentions } from "@/features/conversation/understanding";
import { rateLimit } from "@/lib/rate-limit";

export const maxDuration = 120;
const schema = z.object({
  message: z.string().trim().min(1).max(4000), teamIds: z.array(z.string().min(1).max(80)).min(1).max(30),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(600) }).strict()).max(6).default([]),
}).strict();
const headers = { "Cache-Control": "private, no-store" };

export async function POST(request: Request) {
  try {
    const access = await requireEngineAccess({ write: true });
    if (!rateLimit(`coordinator:${access.actor}`, 30).allowed) return Response.json({ error: "Muitas solicitações. Aguarde um minuto." }, { status: 429, headers });
    const raw = await request.text();
    if (raw.length > 20_000) return Response.json({ error: "Pedido muito extenso" }, { status: 413, headers });
    const input = schema.parse(JSON.parse(raw));
    // Read only authenticated tenant identities; browser-supplied names/roles/capabilities are never accepted.
    const identities = await Promise.all([...new Set(input.teamIds)].map((id) => loadEmployee(access, id)));
    if (identities.some((member) => !member)) return Response.json({ error: "Equipe indisponível nesta organização" }, { status: 403, headers });
    const members = identities.map((member) => ({ id: member!.id, name: member!.name, specialty: member!.role,
      skills: skillsOf(member!.brain?.key).map((skill) => {
        const runtime = runtimeSkills.find((item) => item.id === skill.tool && item.brainKey === member!.brain?.key);
        return { id: skill.id, title: skill.title, stage: skill.stage, ...(runtime && { runtime: { id: runtime.id, version: runtime.version } }) };
      }),
    }));
    const mentions = parseMentions(input.message, members);
    const team = mentions.ids.length && !mentions.everyone ? members.filter((member) => mentions.ids.includes(member.id)) : members;
    const result = await coordinateRequest({ message: input.message, team, history: input.history,
      provider: isAIConfigured() ? createModelProvider("fast") : undefined,
      recorder: recorderFor(access, { operation: "interpret", route: "coordinator" }), actor: access.actor, signal: request.signal,
    });
    return Response.json(result, { headers });
  } catch (error) { return engineError(error); }
}
