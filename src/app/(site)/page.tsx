import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { ContinuityManifesto, UnifiedTeam } from "@/components/landing/continuity-manifesto";
import { ThemeRoot } from "@/design-system/theme-root";
import {
  CONTROLS, FAQ, INTEGRATIONS, LANDING_EMPLOYEES, SECTION_IDS, SITE_ROUTES, STAGE_LABEL, STEPS,
  capabilitiesOf,
} from "@/features/landing/content";
import { SiteHeader } from "@/components/landing/site-header";
import { SiteFooter } from "@/components/landing/site-footer";
import { LandingMotion } from "@/components/landing/landing-motion";
import { EmployeeShowcase } from "@/components/landing/employee-showcase";
import { ProductDemo } from "@/components/landing/product-demo";
import { UseCaseBento } from "@/components/landing/use-case-bento";
import { ImmersiveIntegrations } from "@/components/landing/immersive-integrations";
import { CinematicTeam } from "@/components/landing/cinematic-team";
import { HeroWorkScene, TeamSignature, RoutineWorkshop, CompanyDossier, ApprovalStudio, FinalInvitation } from "@/components/landing/art-directed-sections";
import { landingFontVariables } from "@/components/landing/fonts";
import "@/components/conversation/conversation.css";
import "@/components/landing/landing.css";
import "@/components/landing/immersive.css";
import "@/components/landing/art-direction.css";
import "@/components/interactive-ui/aiui.css";

const TITLE = "Afterme · Você pode parar. O trabalho continua.";
const OG_IMAGE = { url: "/brand/mascot/hero.webp", width: 1536, height: 1024, alt: "Afterme. Você pode parar. O trabalho continua." };
const DESCRIPTION = "Funcionários digitais com inteligência artificial para o financeiro, o comercial, o atendimento, as compras, o marketing e o fiscal da sua empresa. Em desenvolvimento, com acesso antecipado aberto.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  // Arquivo estático (scripts/generate-og-image.tsx): o proxy de sessão não intercepta .png.
  openGraph: { type: "website", locale: "pt_BR", siteName: "Afterme", title: TITLE, description: DESCRIPTION, url: "/", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [OG_IMAGE] },
};

const ROOT_ID = "am-lp";

/* Números da barra de estatísticas: todos calculados do catálogo do produto, nenhum inventado. */
const ALL_CAPABILITIES = LANDING_EMPLOYEES.map((employee) => capabilitiesOf(employee).byStage);
const CAPABILITY_TOTAL = ALL_CAPABILITIES.reduce((sum, stages) => sum + stages.available.length + stages.validation.length + stages.planned.length, 0);
const CAPABILITY_VALIDATION = ALL_CAPABILITIES.reduce((sum, stages) => sum + stages.validation.length, 0);
const STATS = [
  { value: LANDING_EMPLOYEES.length, label: ["funcionários digitais,", "um para cada área"] },
  { value: CAPABILITY_TOTAL, label: ["competências no", "catálogo do produto"] },
  { value: CAPABILITY_VALIDATION, label: ["competências já", "em validação"] },
  { value: INTEGRATIONS.length, label: ["integrações em", "validação ou planejadas"] },
  { value: CONTROLS.filter((control) => control.stage === "implemented").length, label: ["controles de segurança", "já implementados"] },
];

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="am-lp-eyebrow">{children}</p>;
}

function SectionHeading({ eyebrow, title, children, id, align = "center" }: { eyebrow?: string; title: React.ReactNode; children?: React.ReactNode; id: string; align?: "center" | "start" }) {
  return (
    <header className="am-lp-heading" data-align={align} data-reveal>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <h2 id={id}>{title}</h2>
      {children && <p className="am-lp-heading__lead">{children}</p>}
    </header>
  );
}

function StageTag({ stage }: { stage: "available" | "validation" | "planned" }) {
  return <span className="am-lp-stage"><span className="am-lp-stage-dot" data-stage={stage} aria-hidden="true" />{STAGE_LABEL[stage]}</span>;
}

/** Faixa contínua: nomes das integrações com o estágio de cada uma. */
function IntegrationMarquee() {
  const row = (hidden?: boolean) => (
    <ul className="am-lp-marquee__row" aria-hidden={hidden || undefined}>
      {INTEGRATIONS.map((item) => (
        <li key={item.name}>
          <span className="am-lp-marquee__name">{item.name}</span>
          <StageTag stage={item.stage} />
        </li>
      ))}
    </ul>
  );
  return (
    <div className="am-lp-marquee" aria-label="Integrações a caminho">
      {/* TODO: logo — quando houver clientes ou parceiros reais (com autorização), os logotipos entram nesta faixa. */}
      <div className="am-lp-marquee__track">{row()}{row(true)}</div>
    </div>
  );
}

export default function LandingPage() {
  return (
    <ThemeRoot theme="light" surface="marketing" className={`am-lp ${landingFontVariables}`} id={ROOT_ID}>
      <a href="#conteudo" className="am-lp-skip">Pular para o conteúdo</a>
      <SiteHeader />
      <LandingMotion rootId={ROOT_ID} />

      <main id="conteudo">
        {/* 1 · Hero */}
        <section className="am-lp-hero" aria-labelledby="am-lp-hero-title">
          <div className="am-lp-hero__inner">
            <div className="am-lp-hero__copy">
              <Eyebrow>AFTERME / SUA PRÓXIMA FORMA DE TRABALHAR</Eyebrow>
              <h1 id="am-lp-hero-title">Você pode parar. <span className="am-lp-muted">O trabalho<br />continua.</span></h1>
              <p className="am-lp-hero__lead">Uma equipe digital para a sua empresa. Você dá a direção. Cada especialista cuida do próximo passo.</p>
              <Link href={SITE_ROUTES.earlyAccess} className="am-lp-pill am-lp-pill--hero">Quero acesso antecipado <ArrowRight size={18} aria-hidden="true" /></Link>
              <p className="am-lp-hero__note"><span className="am-lp-stage-dot" data-stage="validation" aria-hidden="true" />Em desenvolvimento · acesso antecipado aberto</p>
            </div>
            <HeroWorkScene />
          </div>
          <IntegrationMarquee />
        </section>

        {/* 2 · Estatísticas (todas vindas do catálogo do produto) */}
        <TeamSignature stats={STATS} />
        <ContinuityManifesto />

        {/* 3 · Rotina (dor) */}
        <RoutineWorkshop />

        {/* 4 · Carrossel de funcionários */}
        <section className="am-lp-section am-lp-showcase" id={SECTION_IDS.employees} aria-labelledby="am-lp-showcase-title">
          <SectionHeading id="am-lp-showcase-title" eyebrow="Funcionários digitais" title={<>Encontre o funcionário certo <span className="am-lp-muted">para cada área.</span></>}>
            Cada funcionário cuida de uma área da sua operação, trabalha a partir de uma conversa e pede a sua aprovação antes de qualquer decisão sensível.
          </SectionHeading>
          <div data-reveal><EmployeeShowcase /></div>
          <div className="am-lp-center">
            <Link href={SITE_ROUTES.earlyAccess} className="am-lp-pill">Conhecer a equipe <ArrowRight size={18} aria-hidden="true" /></Link>
          </div>
        </section>

        {/* 5 · Pedidos (automação) */}
        <UseCaseBento />

        {/* 6 · Como funciona */}
        <section className="am-lp-section" id={SECTION_IDS.how} aria-labelledby="am-lp-how-title">
          <div className="am-lp-container">
            <SectionHeading id="am-lp-how-title" eyebrow="Como funciona" title={<>Da apresentação <span className="am-lp-muted">à primeira entrega.</span></>}>
              Não é preciso aprender outro sistema. Pergunte e receba gráficos e tabelas, delegue e acompanhe, aprove o que é sensível.
            </SectionHeading>
            <div id={SECTION_IDS.demo} className="am-lp-demo-frame" data-reveal><ProductDemo /></div>
            <ol className="am-lp-steps" data-reveal>
              {STEPS.map((step, index) => (
                <li key={step.title}>
                  <span className="am-lp-steps__number" aria-hidden="true">{index + 1}</span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 7 · Blocos de recurso */}
        <ImmersiveIntegrations />

        <CompanyDossier />

        <ApprovalStudio />

        {/* 8 · Benefícios */}
        <CinematicTeam />
        <UnifiedTeam />

        {/* 9 · Convite final */}
        <FinalInvitation />

        {/* 10 · Perguntas */}
        <section className="am-lp-section" id={SECTION_IDS.faq} aria-labelledby="am-lp-faq-title">
          <div className="am-lp-container am-lp-faq">
            <SectionHeading id="am-lp-faq-title" align="start" eyebrow="Perguntas frequentes" title={<>O que você <span className="am-lp-muted">precisa saber.</span></>} />
            <div className="am-lp-faq__list" data-reveal>
              {FAQ.map((item) => (
                <details key={item.question} className="am-lp-faq__item">
                  <summary><span>{item.question}</span><Plus size={18} aria-hidden="true" /></summary>
                  <p>{item.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* 11 · Rodapé */}
      <SiteFooter home />
    </ThemeRoot>
  );
}
