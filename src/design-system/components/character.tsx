import { Avatar, type AvatarProps, type AvatarStatus } from "./identity";

/**
 * Elenco oficial da Afterme: um personagem 3D por funcionário do catálogo.
 *
 * Os retratos oficiais ainda não foram entregues. Quando chegarem, preencha `portrait` com o
 * caminho do arquivo em /public (WebP/AVIF, rosto 1:1, ver o briefing em
 * docs/design/DESIGN_SYSTEM.md) e todos os pontos que usam CharacterPortrait passam a exibi-lo.
 * Enquanto `portrait` estiver vazio, o componente mostra um espaço reservado identificado.
 */
export interface AftermeCharacter {
  name: string;
  /** Caminho do retrato oficial (rosto 1:1). Vazio até a entrega. */
  portrait?: string;
}

export const AFTERME_CHARACTERS: Record<string, AftermeCharacter> = {
  ana: { name: "Ana" },
  carlos: { name: "Carlos" },
  sofia: { name: "Sofia" },
  julia: { name: "Júlia" },
  lucas: { name: "Lucas" },
};

/** Identifica o personagem pelo primeiro nome do funcionário (os ids do backend são UUIDs). */
export function characterIdFor(name: string) {
  const first = name.trim().split(/\s+/)[0]?.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() ?? "";
  return first in AFTERME_CHARACTERS ? first : undefined;
}

/** Converte o status do funcionário digital (enum do domínio) no indicador do avatar. */
export function avatarStatusFor(status?: string): AvatarStatus | undefined {
  if (!status) return undefined;
  if (status === "trabalhando") return "working";
  if (status === "aguardando aprovação") return "waiting";
  if (status === "com erro") return "blocked";
  return "idle";
}

export interface CharacterPortraitProps extends Omit<AvatarProps, "src" | "placeholder" | "status"> {
  /** Status do funcionário digital, como vem do domínio ("trabalhando", "disponível"...). */
  employeeStatus?: string;
  characterId?: string;
}

export function CharacterPortrait({ name, characterId, employeeStatus, ...props }: CharacterPortraitProps) {
  const id = characterId ?? characterIdFor(name);
  const portrait = id ? AFTERME_CHARACTERS[id]?.portrait : undefined;
  return (
    <Avatar
      {...props}
      name={name}
      src={portrait}
      status={avatarStatusFor(employeeStatus)}
      placeholder={portrait ? undefined : `Retrato oficial de ${name.split(/\s+/)[0]} em produção`}
    />
  );
}
