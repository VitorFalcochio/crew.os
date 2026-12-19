"use client";

/** Habilidades sugeridas abaixo do campo de mensagem em conversas novas. */
import { CharacterPortrait } from "@/design-system/components/character";
import { REQUIREMENT_LABEL, missingRequirement, type ChatCapabilities, type Skill } from "@/features/skills/registry";

export interface SkillSuggestion { skill: Skill; employee?: { id: string; name: string } }

export function SkillChips({ items, capabilities, disabled, onPick }: { items: SkillSuggestion[]; capabilities: ChatCapabilities; disabled?: boolean; onPick: (item: SkillSuggestion) => void }) {
  if (!items.length) return null;
  return (
    <ul className="am-chat-chips" aria-label="Sugestões do que pedir">
      {items.map((item) => {
        const missing = missingRequirement(item.skill, capabilities);
        return (
          <li key={item.skill.id}>
            <button type="button" title={item.skill.description} disabled={disabled} onClick={() => onPick(item)}>
              {item.employee && <><CharacterPortrait name={item.employee.name} size="xs" /><span className="am-sr-only">{item.employee.name}:</span></>}
              {item.skill.title}{missing && <small>{REQUIREMENT_LABEL[missing]}</small>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
