import Image from "next/image";
import { clsx } from "clsx";
import { BRAND_ASSETS } from "@/features/landing/brand-assets";
import { LANDING_EMPLOYEES } from "@/features/landing/content";
import { characterAsset } from "@/design-system/components/character";
import { CharacterArt } from "./character-art";

/** Ana no centro do grupo: é a única com arte entregue e a primeira funcionária do produto. */
const ORDER = ["lucas", "sofia", "ana", "carlos", "julia", "marta"];

/**
 * A equipe oficial: a foto institucional quando existir; até lá, a fileira com as artes
 * individuais entregues e espaços reservados identificados para as que faltam.
 */
export function TeamLineup({ variant, priority }: { variant: "hero" | "closing"; priority?: boolean }) {
  const photo = variant === "closing" ? BRAND_ASSETS.teamGroupClosing ?? BRAND_ASSETS.teamGroup : BRAND_ASSETS.teamGroup;
  if (photo) {
    return (
      <div className={clsx("am-lp-lineup", "am-lp-lineup--photo", `am-lp-lineup--${variant}`)}>
        <Image src={photo.src} alt={variant === "hero" ? photo.alt : ""} width={photo.width} height={photo.height} priority={priority} sizes="(max-width: 900px) 100vw, 1200px" className="am-lp-lineup__photo" />
      </div>
    );
  }
  const team = ORDER.map((id) => LANDING_EMPLOYEES.find((employee) => employee.id === id)!);
  const missing = team.filter((employee) => !characterAsset(employee.id, "fullBody")).length;
  return (
    <figure className={clsx("am-lp-lineup", `am-lp-lineup--${variant}`)}>
      {/* No mobile a fileira rola na horizontal: precisa ser alcançável pelo teclado. */}
      <ul className="am-lp-lineup__row" aria-label="A equipe oficial da Afterme" tabIndex={0}>
        {team.map((employee, index) => (
          <li key={employee.id} className="am-lp-lineup__member" style={{ "--i": index } as React.CSSProperties}>
            <CharacterArt id={employee.id} pose="fullBody" sizes="(max-width: 700px) 30vw, 200px" priority={priority && employee.id === "ana"} decorative />
            <span className="am-lp-lineup__tag"><strong>{employee.name}</strong> {employee.area}</span>
          </li>
        ))}
      </ul>
      {missing > 0 && (
        <figcaption className="am-lp-lineup__note">
          Foto institucional da equipe em produção. {missing === 1 ? "Uma arte individual ainda não foi entregue." : `${missing} das 6 artes individuais ainda não foram entregues.`}
        </figcaption>
      )}
    </figure>
  );
}
