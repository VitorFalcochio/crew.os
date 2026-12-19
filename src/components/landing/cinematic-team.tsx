import Image from "next/image";
import { Check } from "lucide-react";
import { BRAND_ASSETS } from "@/features/landing/brand-assets";
import { BENEFITS, SECTION_IDS } from "@/features/landing/content";

/** Arte de ambiente futura substitui a composição sem alterar o layout ou gerar novos personagens. */
export function CinematicTeam() {
  const scene = BRAND_ASSETS.teamOffice;
  const team = BRAND_ASSETS.teamGroup;
  return <section className="am-lp-cinema" id={SECTION_IDS.benefits} aria-labelledby="am-lp-benefits-title">
    <div className="am-lp-container">
      <header className="am-lp-cinema__heading" data-reveal><div><p className="am-lp-eyebrow">Você à frente. A equipe ao lado.</p><h2 id="am-lp-benefits-title">Seu tempo é para decidir.<span>O próximo passo, você delega.</span></h2></div><p>Uma equipe com responsabilidades próprias para organizar a operação. Você dá o contexto e mantém as decisões importantes nas suas mãos.</p></header>
      <figure className="am-lp-office" data-reveal data-scene={scene ? "asset" : "composition"}>
        {scene ? <Image className="am-lp-office__scene" src={scene.src} alt={scene.alt} width={scene.width} height={scene.height} sizes="(max-width: 900px) 100vw, 1200px" /> : <>
          <div className="am-lp-office__windows" aria-hidden="true"><i /><i /><i /><i /></div>
          <div className="am-lp-office__shelf" aria-hidden="true"><i /><i /><i /></div>
          <div className="am-lp-office__desk" aria-hidden="true" />
          <span className="am-lp-office__wordmark" aria-hidden="true">afterme</span>
          {team && <Image className="am-lp-office__team" src={team.src} alt={team.alt} width={team.width} height={team.height} sizes="(max-width: 700px) 110vw, 1100px" />}
        </>}
        <figcaption><span><span className="am-lp-office__dot" aria-hidden="true" />Uma equipe. Várias especialidades.</span><small>Uma identidade. Continuidade em cada detalhe.</small></figcaption>
      </figure>
      <ul className="am-lp-cinema__benefits" data-reveal>{BENEFITS.map((benefit) => <li key={benefit.title}><Check size={15} aria-hidden="true" /><div><h3>{benefit.title}</h3><p>{benefit.text}</p></div></li>)}</ul>
    </div>
  </section>;
}
