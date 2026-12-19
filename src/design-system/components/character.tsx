import Image from "next/image";
import { Avatar, type AvatarProps, type AvatarStatus } from "./identity";


export type CharacterPose = "avatar" | "portrait" | "fullBody" | "waving" | "showcase";


export const CHARACTER_FILES: Record<CharacterPose, string> = {
  avatar: "avatar.webp",
  portrait: "portrait.webp",
  fullBody: "full-body.webp",
  waving: "waving.webp",
  showcase: "showcase.webp",
};

export function characterAssetPath(id: string, pose: CharacterPose) {
  void pose;
  return `/brand/identities/${id}.svg`;
}

export interface AftermeCharacter {
  name: string;

  area: string;

  assets: Partial<Record<CharacterPose, string>>;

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
    },
    tone: { solid: "#171715", soft: "#ECE8DF", text: "#171715" },
  },
  lucas: {
    name: "Lucas",
    area: "Comercial",
    assets: {
      avatar: characterAssetPath("lucas", "avatar"),
      portrait: characterAssetPath("lucas", "portrait"),
      fullBody: characterAssetPath("lucas", "fullBody"),
    },
    tone: { solid: "#171715", soft: "#ECE8DF", text: "#171715" },
  },
  sofia: {
    name: "Sofia",
    area: "Atendimento",
    assets: {
      avatar: characterAssetPath("sofia", "avatar"),
      portrait: characterAssetPath("sofia", "portrait"),
      fullBody: characterAssetPath("sofia", "fullBody"),
    },
    tone: { solid: "#171715", soft: "#ECE8DF", text: "#171715" },
  },
  carlos: {
    name: "Carlos",
    area: "Compras",
    assets: {
      avatar: characterAssetPath("carlos", "avatar"),
      portrait: characterAssetPath("carlos", "portrait"),
      fullBody: characterAssetPath("carlos", "fullBody"),
    },
    tone: { solid: "#171715", soft: "#ECE8DF", text: "#171715" },
  },
  julia: {
    name: "Júlia",
    area: "Marketing",
    assets: {
      avatar: characterAssetPath("julia", "avatar"),
      portrait: characterAssetPath("julia", "portrait"),
      fullBody: characterAssetPath("julia", "fullBody"),
    },
    tone: { solid: "#171715", soft: "#ECE8DF", text: "#171715" },
  },
  marta: {
    name: "Marta",
    area: "Fiscal e tributário",
    assets: {
      avatar: characterAssetPath("marta", "avatar"),
      portrait: characterAssetPath("marta", "portrait"),
      fullBody: characterAssetPath("marta", "fullBody"),
    },
    tone: { solid: "#171715", soft: "#ECE8DF", text: "#171715" },
  },
};


export function characterAsset(id: string | undefined, pose: CharacterPose) {
  const assets = id ? AFTERME_CHARACTERS[id]?.assets : undefined;
  if (!assets) return undefined;
  if (pose === "avatar") return assets.avatar ?? assets.portrait;
  if (pose === "portrait") return assets.portrait ?? assets.avatar;
  return assets[pose];
}


const INTERIM_PORTRAITS: Record<string, string> = {};


export function characterIdFor(name: string) {
  const first = name.trim().split(/\s+/)[0]?.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() ?? "";
  return first in AFTERME_CHARACTERS ? first : undefined;
}


export function avatarStatusFor(status?: string): AvatarStatus | undefined {
  if (!status) return undefined;
  if (status === "trabalhando") return "working";
  if (status === "aguardando aprovação") return "waiting";
  if (status === "com erro") return "blocked";
  return "idle";
}

export interface CharacterPortraitProps extends Omit<AvatarProps, "src" | "placeholder" | "status"> {

  employeeStatus?: string;
  characterId?: string;

  pose?: "avatar" | "portrait";
}

export function CharacterPortrait({ name, characterId, employeeStatus, pose = "avatar", ...props }: CharacterPortraitProps) {
  const image = characterAsset(characterId ?? characterIdFor(name), pose) ?? INTERIM_PORTRAITS[name.trim().split(/\s+/)[0].toLowerCase()];
  return (
    <Avatar
      {...props}
      name={name}
      src={image}
      status={avatarStatusFor(employeeStatus)}
      placeholder={image ? undefined : `Identidade de ${name.split(/\s+/)[0]}`}
    />
  );
}


export function CharacterFigure({ name, characterId, pose, className, height = 200 }: { name: string; characterId?: string; pose: "fullBody" | "waving"; className?: string; height?: number }) {
  const image = characterAsset(characterId ?? characterIdFor(name), pose);
  if (!image) return null;
  return <Image className={className} src={image} alt="" width={height} height={height} unoptimized style={{ height, width: "auto" }} />;
}
