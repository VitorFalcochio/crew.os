import Image from "next/image";
import { characterAssetPath } from "@/design-system/components/character";
import { cn } from "@/lib/utils";

// Elenco oficial. Rafael ainda não tem arte nova e mantém a foto antiga.
const employeePortraits: Record<string, string> = {
  AN: characterAssetPath("ana", "avatar"),
  A: characterAssetPath("ana", "avatar"),
  CA: characterAssetPath("carlos", "avatar"),
  C: characterAssetPath("carlos", "avatar"),
  SO: characterAssetPath("sofia", "avatar"),
  S: characterAssetPath("sofia", "avatar"),
  JU: characterAssetPath("julia", "avatar"),
  J: characterAssetPath("julia", "avatar"),
  LU: characterAssetPath("lucas", "avatar"),
  L: characterAssetPath("lucas", "avatar"),
  MA: characterAssetPath("marta", "avatar"),
  M: characterAssetPath("marta", "avatar"),
  
  
};

export function Avatar({ initials, color, size = "md", status }: { initials: string; color: string; size?: "xs" | "sm" | "md" | "lg" | "xl"; status?: string }) {
  const portraitKey = initials.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  const portrait = employeePortraits[portraitKey];
  return <div className={cn("avatar", portrait && "avatar-with-photo", `avatar-${size}`)} style={{ "--avatar-color": color } as React.CSSProperties} aria-label={`Avatar ${initials}`}>
    {portrait ? <Image className="avatar-image" src={portrait} alt="" fill sizes={size === "xl" ? "76px" : size === "lg" ? "52px" : size === "md" ? "38px" : size === "sm" ? "28px" : "25px"} /> : <span>{initials}</span>}
    {status && <i className={cn("avatar-status", status === "trabalhando" ? "active" : status === "aguardando aprovação" ? "waiting" : "idle")} />}
  </div>;
}
