import Link from "next/link";
import Image from "next/image";
import { AftermeMark } from "@/design-system/components/identity";
import { SECTION_IDS, SITE_ROUTES } from "@/features/landing/content";

export function ContinuityManifesto() {
  return <section className="am-continuity" aria-labelledby="continuity-title">
    <div className="am-continuity__intro"><span className="am-lp-eyebrow">O próximo passo já tem companhia.</span><h2 id="continuity-title">Menos trabalho<br />entre você<br /><span>e seus planos.</span></h2><p>Do primeiro pedido ao que precisa da sua aprovação. Uma conversa que reúne contexto, execução e entrega.</p><Link href={`#${SECTION_IDS.demo}`} className="am-lp-link">Veja como funciona ↗</Link></div>
    <div className="am-continuity__flow" aria-label="Você orienta, a equipe trabalha, você confere"><AftermeMark size={230} /><ol><li><span>01 / DIREÇÃO</span><strong>Você traz o contexto.</strong></li><li><span>02 / CONTINUIDADE</span><strong>A equipe dá sequência.</strong></li><li><span>03 / CONTROLE</span><strong>A decisão fica com você.</strong></li></ol></div>
  </section>;
}

export function UnifiedTeam() {
  return <section className="am-unified" aria-labelledby="unified-title"><div><span className="am-lp-eyebrow">Uma assinatura. A equipe inteira.</span><h2 id="unified-title">Especialidades diferentes.<br />O mesmo compromisso.</h2><p>Ana, Carlos, Sofia, Júlia, Lucas e Marta. Todos os funcionários digitais fazem parte de uma única assinatura. Você escolhe com quem conversar, de acordo com o que precisa fazer.</p><Link href={SITE_ROUTES.earlyAccess} className="am-lp-pill">Conhecer a Afterme ↗</Link><small>Acesso antecipado · funcionalidades conforme o estágio de cada recurso.</small></div><Image src="/brand/mascot/complete.webp" alt="Mascote da Afterme apresentando uma entrega concluída." width={900} height={822} sizes="(max-width: 800px) 90vw, 40vw" /></section>;
}
