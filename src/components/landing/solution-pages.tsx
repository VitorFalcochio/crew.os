import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, ShieldCheck } from "lucide-react";
import { CharacterPortrait } from "@/design-system/components/character";
import { LANDING_EMPLOYEES, SITE_ROUTES } from "@/features/landing/content";
import { SOLUTIONS, type SolutionContent } from "@/features/landing/solutions";
import { solutionHref } from "@/features/landing/solution-links";
import { skillsOf, REQUIREMENT_LABEL } from "@/features/skills/registry";
import { CharacterArt } from "./character-art";
import { SiteFrame } from "./site-frame";
import { SolutionDemo } from "./solution-demo";

function Heading({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return <header className="am-sol-heading"><p className="am-lp-eyebrow">{eyebrow}</p><h2 className="am-lp-h2">{title}</h2>{children && <p className="am-lp-lead">{children}</p>}</header>;
}

function AccessCta({ label = "Sua equipe começa por uma conversa." }: { label?: string }) {
  return <section className="am-lp-section am-sol-cta" aria-labelledby="solution-cta">
    <div className="am-lp-container"><div className="am-sol-cta__inner">
      <p className="am-lp-eyebrow">Acesso antecipado</p>
      <h2 id="solution-cta" className="am-lp-h2">{label}</h2>
      <p className="am-lp-lead">A equipe faz parte da experiência Afterme. Comece pela área que precisa de atenção, com clareza sobre o que está em validação e o que ainda está a caminho.</p>
      <Link href={SITE_ROUTES.earlyAccess} className="am-lp-pill">Quero acesso antecipado <ArrowRight size={17} aria-hidden="true" /></Link>
      <small>Produto em desenvolvimento. Recursos e integrações sujeitos à disponibilidade no ambiente de acesso.</small>
    </div></div>
  </section>;
}

function SolutionCards({ solutions = SOLUTIONS }: { solutions?: SolutionContent[] }) {
  return <ul className="am-sol-grid">{solutions.map((solution) => {
    const employee = LANDING_EMPLOYEES.find((item) => item.id === solution.employeeId)!;
    return <li key={solution.slug}><Link href={solutionHref(solution.slug)} className="am-sol-card">
      <div className="am-sol-card__person"><CharacterPortrait name={employee.name} characterId={employee.id} size="lg" /><span>{employee.name}<small>{employee.area}</small></span><ArrowUpRight size={19} aria-hidden="true" /></div>
      <h3>{solution.label}</h3><p>{solution.headline} {solution.emphasis}</p>
      <span className="am-sol-card__link">Explorar solução <ArrowRight size={15} aria-hidden="true" /></span>
    </Link></li>;
  })}</ul>;
}

export function SolutionsIndex() {
  return <SiteFrame>
    <section className="am-sol-intro"><div className="am-lp-container">
      <nav className="am-sol-breadcrumb" aria-label="Caminho da página"><Link href={SITE_ROUTES.home}>Início</Link><span aria-hidden="true">/</span><span aria-current="page">Soluções</span></nav>
      <p className="am-lp-eyebrow">Soluções para a rotina da sua empresa</p>
      <h1>Uma equipe digital.<span className="am-lp-muted">Várias formas de tirar o trabalho do papel.</span></h1>
      <p className="am-lp-lead">Do caixa às mensagens dos clientes, encontre a área que precisa de atenção. Conheça o funcionário responsável, veja exemplos no chat e entenda os limites de cada solução.</p>
      <p className="am-sol-status"><span className="am-lp-stage-dot" data-stage="validation" aria-hidden="true" />Afterme em desenvolvimento · acesso antecipado</p>
    </div></section>
    <section className="am-lp-section am-sol-directory" aria-labelledby="solution-areas"><div className="am-lp-container">
      <h2 id="solution-areas" className="am-sr-only">Explore as seis áreas</h2><SolutionCards />
    </div></section>
    <section className="am-lp-section am-lp-section--alt"><div className="am-lp-container am-sol-principles">
      <Heading eyebrow="A mesma experiência em cada área" title="Você pede. A equipe prepara. Você decide.">As soluções se encontram na conversa: informações para conferir, arquivos para compartilhar e decisões sensíveis para sua revisão.</Heading>
      <ul className="am-sol-copy-grid">
        <li><h3>Contexto antes da execução</h3><p>O funcionário usa o que você informa e os dados permitidos no ambiente. Quando falta informação, precisa dela para avançar.</p></li>
        <li><h3>Clareza sobre os requisitos</h3><p>Algumas habilidades trabalham sobre dados cadastrados. Outras dependem de IA ou de integrações configuradas.</p></li>
        <li><h3>Supervisão nas ações externas</h3><p>Preparar uma mensagem não é enviá-la. Conexão, permissões e aprovação continuam fazendo parte do processo.</p></li>
      </ul>
    </div></section>
    <AccessCta />
  </SiteFrame>;
}

export function SolutionPage({ solution }: { solution: SolutionContent }) {
  const employee = LANDING_EMPLOYEES.find((item) => item.id === solution.employeeId)!;
  const skills = skillsOf(solution.brainKey);
  return <SiteFrame>
    <section className="am-sol-hero"><div className="am-lp-container">
      <nav className="am-sol-breadcrumb" aria-label="Caminho da página"><Link href={SITE_ROUTES.home}>Início</Link><span aria-hidden="true">/</span><Link href={SITE_ROUTES.solutions}>Soluções</Link><span aria-hidden="true">/</span><span aria-current="page">{solution.label}</span></nav>
      <div className="am-sol-hero__grid"><div className="am-sol-hero__copy">
        <p className="am-lp-eyebrow">{solution.label}</p>
        <h1>{solution.headline}<span className="am-lp-muted">{solution.emphasis}</span></h1>
        <p className="am-lp-lead">{solution.intro}</p>
        <Link href={SITE_ROUTES.earlyAccess} className="am-lp-pill">Quero acesso antecipado <ArrowRight size={17} aria-hidden="true" /></Link>
        <p className="am-sol-status"><span className="am-lp-stage-dot" data-stage="validation" aria-hidden="true" />Em validação · conheça os requisitos abaixo</p>
      </div><SolutionDemo solution={solution} employeeName={employee.name} /></div>
    </div></section>

    <section className="am-lp-section" aria-labelledby="solution-challenges"><div className="am-lp-container">
      <div id="solution-challenges"><Heading eyebrow="A rotina de quem empreende" title="Quando tudo depende de uma conferência sua." /></div>
      <ul className="am-sol-copy-grid">{solution.pains.map((pain) => <li key={pain.title}><h3>{pain.title}</h3><p>{pain.text}</p></li>)}</ul>
    </div></section>

    <section className="am-lp-section am-lp-section--alt" aria-labelledby="solution-help"><div className="am-lp-container">
      <div id="solution-help"><Heading eyebrow="Como a Afterme pode ajudar" title="Organização para o trabalho. Contexto para a decisão.">Habilidades implementadas, em validação. A execução depende dos dados e das configurações indicadas em cada caso.</Heading></div>
      <ul className="am-sol-copy-grid">{solution.help.map((item) => {
        const skill = skills.find((entry) => entry.id === item.skillId)!;
        return <li key={item.title}><h3>{item.title}</h3><p>{item.text}</p><small className="am-sol-requirement">{skill.requires.length ? skill.requires.map((requirement) => REQUIREMENT_LABEL[requirement]).join(" · ") : "Usa dados informados ou cadastrados · sem exigir IA"}</small></li>;
      })}</ul>
      <div className="am-sol-limits"><ShieldCheck size={22} aria-hidden="true" /><div><h3>O que você precisa saber</h3><p>{solution.limits}</p></div></div>
    </div></section>

    <section className="am-lp-section" aria-labelledby="solution-employee"><div className="am-lp-container am-sol-employee">
      <CharacterArt id={employee.id} pose="fullBody" sizes="(max-width: 700px) 240px, 340px" />
      <div><p className="am-lp-eyebrow">Quem cuida desta área</p><h2 id="solution-employee" className="am-lp-h2">Conheça {employee.name}.</h2><p className="am-lp-lead">{solution.employeeIntro}</p><p>Uma especialidade dentro da equipe Afterme. A equipe faz parte da experiência: você pode começar por esta área e envolver as demais conforme sua rotina.</p></div>
    </div></section>

    <section className="am-lp-section am-lp-section--alt" aria-labelledby="solution-requests"><div className="am-lp-container am-sol-requests">
      <div id="solution-requests"><Heading eyebrow="Experimente pedir assim" title="O ponto de partida é uma conversa.">Informe os dados necessários e o objetivo do pedido. Os exemplos abaixo mostram como começar, sem prometer uma execução além das habilidades descritas.</Heading></div>
      <ul>{solution.requests.map((request) => <li key={request}><span aria-hidden="true">“</span><p>{request}</p></li>)}</ul>
    </div></section>

    <section className="am-lp-section" aria-labelledby="solution-benefits"><div className="am-lp-container">
      <div id="solution-benefits"><Heading eyebrow="Para quem está à frente da empresa" title="Mais clareza para cuidar do próximo passo." /></div>
      <ul className="am-sol-copy-grid">{solution.benefits.map((benefit) => <li key={benefit.title}><Check size={20} aria-hidden="true" /><h3>{benefit.title}</h3><p>{benefit.text}</p></li>)}</ul>
    </div></section>
    <AccessCta label={`Comece uma conversa com ${employee.name}.`} />
    <section className="am-lp-section" aria-labelledby="solution-related"><div className="am-lp-container">
      <h2 id="solution-related" className="am-lp-h2">Sua operação tem outras frentes.</h2>
      <p className="am-lp-lead am-sol-related-lead">Explore as demais áreas da equipe Afterme.</p>
      <SolutionCards solutions={SOLUTIONS.filter((item) => item.slug !== solution.slug)} />
      <div className="am-lp-center"><Link href={SITE_ROUTES.solutions} className="am-lp-link">Ver todas as soluções</Link></div>
    </div></section>
  </SiteFrame>;
}
