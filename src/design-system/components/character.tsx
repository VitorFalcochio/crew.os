import { Avatar, type AvatarProps, type AvatarStatus } from "./identity";

/**
 * Elenco oficial da Afterme: um personagem 3D por funcionário do catálogo.
 *
 * As imagens são produzidas externamente e ainda não foram adicionadas ao projeto. Quando um
 * arquivo chegar, coloque-o em `public/characters/<id>/<arquivo>` (nomes em CHARACTER_FILES) e
 * registre o caminho em `assets` (use `characterAssetPath`). Todos os pontos que usam
 * CharacterPortrait ou CharacterFigure passam a exibi-lo. Nada é gerado aqui: sem arquivo,
 * o componente mostra um espaço reservado identificado (ou nada, no caso de figuras).
 */
export type CharacterPose = "avatar" | "portrait" | "fullBody" | "waving" | "showcase";

/**
 * Arquivo esperado para cada pose (WebP; avatar e retrato 1:1, corpo inteiro e aceno em pé 3:4,
 * showcase vertical 9:16 e cinematográfica, para o carrossel do site).
 */
export const CHARACTER_FILES: Record<CharacterPose, string> = {
  avatar: "avatar.webp",
  portrait: "portrait.webp",
  fullBody: "full-body.webp",
  waving: "waving.webp",
  showcase: "showcase.webp",
};

export function characterAssetPath(id: string, pose: CharacterPose) {
  return `/characters/${id}/${CHARACTER_FILES[pose]}`;
}

export interface AftermeCharacter {
  name: string;
  /** Área de atuação do funcionário. */
  area: string;
  /** Imagens oficiais entregues, por pose. Vazio até a entrega. */
  assets: Partial<Record<CharacterPose, string>>;
  /**
   * Identidade cromática, tirada do figurino oficial (nunca inventada): `solid` é a cor da roupa,
   * `soft` o fundo claro derivado e `text` a versão legível sobre fundo claro (contraste AA).
   * Fica vazia até as imagens oficiais do personagem chegarem; sem ela, as telas usam neutros.
   */
  tone?: { solid: string; soft: string; text: string };
}

export const AFTERME_CHARACTERS: Record<string, AftermeCharacter> = {
  ana: {
    name: "Ana",
    area: "Financeiro",
    assets: {
      avatar: characterAssetPath("ana", "avatar"),
      portrait: characterAssetPath("ana", "portrait"),
      fullBody: characterAssetPath("ana", "fullBody"),
      waving: characterAssetPath("ana", "waving"),
    },
    // Suéter verde do figurino oficial (amostra de portrait.webp: rgb(38 111 68)).
    tone: { solid: "#266f44", soft: "#edf5f0", text: "#1d5a37" },
  },
  // Tons abaixo: cor do figurino oficial (Lucas e Sofia das artes individuais; Carlos, Júlia e Marta
  // da foto institucional da equipe), com `text` escurecido até contraste ≥ 5:1 sobre `soft`.
  lucas: {
    name: "Lucas",
    area: "Comercial",
    assets: {
      avatar: characterAssetPath("lucas", "avatar"),
      portrait: characterAssetPath("lucas", "portrait"),
      fullBody: characterAssetPath("lucas", "fullBody"),
    },
    tone: { solid: "#273b6e", soft: "#e9ebf1", text: "#273b6e" },
  },
  sofia: {
    name: "Sofia",
    area: "Atendimento",
    assets: {
      avatar: characterAssetPath("sofia", "avatar"),
      portrait: characterAssetPath("sofia", "portrait"),
      fullBody: characterAssetPath("sofia", "fullBody"),
    },
    tone: { solid: "#9874b1", soft: "#f5f1f7", text: "#765a8a" },
  },
  carlos: { name: "Carlos", area: "Compras", assets: {}, tone: { solid: "#2a262c", soft: "#eae9ea", text: "#2a262c" } },
  julia: { name: "Júlia", area: "Marketing", assets: {}, tone: { solid: "#c55431", soft: "#f9eeea", text: "#a74729" } },
  marta: { name: "Marta", area: "Fiscal e tributário", assets: {}, tone: { solid: "#601825", soft: "#efe8e9", text: "#601825" } },
};

/** Imagem oficial de uma pose, se já entregue. Avatar e retrato substituem um ao outro. */
export function characterAsset(id: string | undefined, pose: CharacterPose) {
  const assets = id ? AFTERME_CHARACTERS[id]?.assets : undefined;
  if (!assets) return undefined;
  if (pose === "avatar") return assets.avatar ?? assets.portrait;
  if (pose === "portrait") return assets.portrait ?? assets.avatar;
  return assets[pose];
}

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
  /** "avatar" (padrão) para tamanhos pequenos; "portrait" para destaque. */
  pose?: "avatar" | "portrait";
}

export function CharacterPortrait({ name, characterId, employeeStatus, pose = "avatar", ...props }: CharacterPortraitProps) {
  const image = characterAsset(characterId ?? characterIdFor(name), pose);
  return (
    <Avatar
      {...props}
      name={name}
      src={image}
      status={avatarStatusFor(employeeStatus)}
      placeholder={image ? undefined : `Retrato oficial de ${name.split(/\s+/)[0]} em produção`}
    />
  );
}

/**
 * Figura de corpo inteiro ou acenando. Sem a imagem oficial não renderiza nada:
 * figura é decorativa e não deve virar um espaço vazio na interface.
 */
export function CharacterFigure({ name, characterId, pose, className, height = 200 }: { name: string; characterId?: string; pose: "fullBody" | "waving"; className?: string; height?: number }) {
  const image = characterAsset(characterId ?? characterIdFor(name), pose);
  if (!image) return null;
  // eslint-disable-next-line @next/next/no-img-element -- proporção livre por personagem; arquivo local e leve (WebP)
  return <img className={className} src={image} alt="" height={height} style={{ height, width: "auto" }} />;
}
