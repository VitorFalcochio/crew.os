import type { MessagePart } from "@/features/interactive-ui/contracts";
import type { Skill, SkillValues } from "@/features/skills/registry";
import type { StoredChatMessage } from "./chat-store";

/** Pedido do que falta para começar. `values`: volta preenchido quando algo precisa ser corrigido. */
export function skillFormMessage(employee: { id: string }, skill: Skill, values?: SkillValues, extra: Partial<StoredChatMessage> = {}): StoredChatMessage {
  const part: MessagePart = {
    id: `form:${skill.id}`, state: "ready",
    block: {
      kind: "form", title: skill.title, submitLabel: values ? "Tentar de novo" : "Começar", submit: { type: "skill.run", employeeId: employee.id, skillId: skill.id },
      fields: (skill.form ?? []).map((field) => ({ name: field.name, label: field.label, type: field.type, required: field.required ?? false, hint: field.hint, placeholder: field.placeholder, defaultValue: values?.[field.name], options: field.options?.map((option) => ({ value: option, label: option })) })),
    },
  };
  return { id: crypto.randomUUID(), from: "employee", at: new Date().toISOString(), text: values ? "Corrija o que for preciso e envie de novo." : `Posso fazer isso agora. ${skill.description} Preciso destas informações:`, ...extra, parts: [part], localOnly: true };
}

