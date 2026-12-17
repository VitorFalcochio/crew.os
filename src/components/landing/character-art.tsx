import Image from "next/image";
import { clsx } from "clsx";
import { AFTERME_CHARACTERS, characterAsset, type CharacterPose } from "@/design-system/components/character";

/**
 * Arte oficial de um personagem numa moldura de estúdio. Sem o arquivo da pose, mostra um espaço
 * reservado identificado, com o nome e o aviso "arte oficial em produção". Nunca um substituto.
 * A moldura tem proporção fixa, então a troca do espaço reservado pela arte não desloca a página.
 */
export function CharacterArt({
  id,
  pose,
  sizes,
  priority,
  className,
  decorative,
}: {
  id: string;
  pose: CharacterPose;
  sizes: string;
  priority?: boolean;
  className?: string;
  /** A arte não acrescenta informação (o nome já está no texto ao lado). */
  decorative?: boolean;
}) {
  const character = AFTERME_CHARACTERS[id];
  const src = characterAsset(id, pose);
  const name = character?.name ?? id;
  const square = pose === "avatar" || pose === "portrait";
  return (
    <figure className={clsx("am-lp-art", square ? "am-lp-art--square" : "am-lp-art--tall", !src && "am-lp-art--placeholder", className)} data-character={id}>
      {src ? (
        <Image
          src={src}
          alt={decorative ? "" : `${name}, ${character?.area.toLowerCase() ?? "funcionária digital"} da Afterme`}
          fill
          sizes={sizes}
          priority={priority}
          className="am-lp-art__image"
        />
      ) : (
        <div className="am-lp-art__placeholder" role="img" aria-label={`Espaço reservado: arte oficial de ${name} em produção`}>
          <span className="am-lp-art__initial" aria-hidden="true">{name[0]}</span>
          <span className="am-lp-art__note" aria-hidden="true">Arte oficial<br />em produção</span>
        </div>
      )}
    </figure>
  );
}
