import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { ThemeRoot } from "@/design-system/theme-root";
import { Logo } from "@/design-system/components/identity";
import { Badge } from "@/design-system/components/badge";
import { buttonClassName } from "@/design-system/components/button";
import { CONTROLS, CONTROL_STAGE_LABEL, FAQ, INTEGRATIONS, LANDING_EMPLOYEES, NAV_LINKS, SECTION_IDS, SITE_ROUTES, STAGE_LABEL, type IntegrationStage } from "@/features/landing/content";
import { SiteHeader } from "@/components/landing/site-header";
import { LandingMotion } from "@/components/landing/landing-motion";
import { TeamLineup } from "@/components/landing/team-lineup";
import { ProblemBoard } from "@/components/landing/problem-board";
import { TeamExplorer } from "@/components/landing/team-explorer";
import { EmployeeShowcase } from "@/components/landing/employee-showcase";
import { ProductDemo } from "@/components/landing/product-demo";
import { HowItWorks } from "@/components/landing/how-it-works";
import "@/components/conversation/conversation.css";
import "@/components/landing/landing.css";

const TITLE = "Afterme · Você pode parar. O trabalho continua.";
const OG_IMAGE = { url: "/brand/og-afterme.png", width: 1200, height: 630, alt: "Afterme. Você pode parar. O trabalho continua." };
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
const CONTROL_TONE = { implemented: "success", validation: "info", planned: "neutral" } as const;
const INTEGRATION_STAGES: IntegrationStage[] = ["available", "validation", "planned"];

function SectionHeading({ eyebrow, title, children, id }: { eyebrow: string; title: React.ReactNode; children?: React.ReactNode; id: string }) {
  return (
    <header className="am-lp-heading" data-reveal>
      <p className="am-lp-eyebrow">{eyebrow}</p>
      <h2 id={id}>{title}</h2>
      {children && <p className="am-lp-heading__lead">{children}</p>}
    </header>
  );
}

export default function LandingPage() {
  return (
    <ThemeRoot theme="light" surface="marketing" className="am-lp" id={ROOT_ID}>
      <a href="#conteudo" className="am-lp-skip">Pular para o conteúdo</a>
      <SiteHeader />
      <LandingMotion rootId={ROOT_ID} />

      <main id="conteudo">
        {/* 1 · Hero */}
        <section className="am-lp-hero" aria-labelledby="am-lp-hero-title">
          <div className="am-lp-hero__copy">
            <p className="am-lp-hero__eyebrow"><span className="am-lp-stage-dot" data-stage="validation" aria-hidden="true" />Funcionários digitais · acesso antecipado</p>
            <h1 id="am-lp-hero-title">Você pode parar. <em>O trabalho continua.</em></h1>
            <p className="am-lp-hero__lead">Conheça uma nova geração de funcionários digitais, criada para trabalhar ao lado da sua empresa.</p>
            <div className="am-lp-hero__actions">
              <Link href={SITE_ROUTES.earlyAccess} className={buttonClassName({ size: "lg" })}>Conheça sua próxima equipe <ArrowRight aria-hidden="true" /></Link>
              <a href={`#${SECTION_IDS.demo}`} className="am-lp-link">Ver uma conversa</a>
            </div>
          </div>
          <TeamLineup variant="hero" priority />
        </section>

        {/* 2 · Problema */}
        <section className="am-lp-section am-lp-section--tinted" aria-labelledby="am-lp-problem-title">
          <div className="am-lp-container">
            <SectionHeading id="am-lp-problem-title" eyebrow="A rotina de hoje" title={<>Você não deveria precisar <em>cuidar de tudo.</em></>}>
              Escolha uma situação e veja quem da equipe assumiria. O estágio de cada competência é o mesmo que aparece dentro do produto.
            </SectionHeading>
            <div data-reveal><ProblemBoard /></div>
          </div>
        </section>

        {/* 3 · Vitrine da equipe (carrossel) */}
        <section className="am-lp-showcase" id={SECTION_IDS.showcase} aria-labelledby="am-lp-showcase-title">
          <header className="am-lp-showcase__heading" data-reveal>
            <h2 id="am-lp-showcase-title">Toda empresa precisa de uma <em>grande equipe.</em></h2>
            <p>Cada funcionário digital cuida de uma área da sua operação, trabalha a partir de uma conversa e pede a sua aprovação antes de qualquer decisão sensível.</p>
          </header>
          <div data-reveal><EmployeeShowcase /></div>
        </section>

        {/* 4 · Funcionários (exploração detalhada) */}
        <section className="am-lp-section" id={SECTION_IDS.employees} aria-labelledby="am-lp-team-title">
          <div className="am-lp-container">
            <SectionHeading id="am-lp-team-title" eyebrow="Funcionários digitais" title={<>Uma equipe para <em>cada desafio.</em></>}>
              Seis especialistas, cada um com uma área, responsabilidades e limites próprios. Conheça o que cada um faz hoje e o que vem a seguir.
            </SectionHeading>
            <div data-reveal><TeamExplorer /></div>
          </div>
        </section>

        {/* 4 · Demonstração */}
        <section className="am-lp-section am-lp-section--tinted" id={SECTION_IDS.demo} aria-labelledby="am-lp-demo-title">
          <div className="am-lp-container">
            <SectionHeading id="am-lp-demo-title" eyebrow="Chat First" title={<>Não aprenda outro sistema. <em>Apenas converse.</em></>}>
              Pergunte e receba gráficos e tabelas na conversa. Delegue e acompanhe o progresso. Aprove o que é sensível e veja a evidência do que foi feito.
            </SectionHeading>
            <div data-reveal><ProductDemo /></div>
          </div>
        </section>

        {/* 5 · Como funciona */}
        <section className="am-lp-section" id={SECTION_IDS.how} aria-labelledby="am-lp-how-title">
          <div className="am-lp-container">
            <SectionHeading id="am-lp-how-title" eyebrow="Como funciona" title={<>Do primeiro olá à <em>primeira entrega.</em></>} />
            <HowItWorks />
          </div>
        </section>

        {/* 6 · Memória empresarial */}
        <section className="am-lp-section am-lp-section--ink" id={SECTION_IDS.memory} aria-labelledby="am-lp-memory-title">
          <div className="am-lp-container am-lp-memory">
            <div data-reveal>
              <p className="am-lp-eyebrow">Memória empresarial · em desenvolvimento</p>
              <h2 id="am-lp-memory-title">Funcionários que aprendem <em>como a sua empresa trabalha.</em></h2>
              <p className="am-lp-memory__lead">A visão: cada funcionário lembra os procedimentos, as preferências e as decisões da sua empresa, e você vê e corrige tudo o que ele guardou.</p>
              <dl className="am-lp-memory__status">
                <div><dt><Badge tone="success">Hoje</Badge></dt><dd>Cada funcionário usa o perfil da empresa, informado no cadastro, e o contexto da conversa.</dd></div>
                <div><dt><Badge>Em desenvolvimento</Badge></dt><dd>Memória de procedimentos, preferências e decisões, visível e editável. Ainda não disponível.</dd></div>
              </dl>
            </div>
            <figure className="am-lp-memory__card" data-reveal aria-label="Exemplo ilustrativo de memória de um funcionário">
              <figcaption><span>O que a Ana sabe sobre a sua empresa</span><small>Exemplo ilustrativo</small></figcaption>
              <ul>
                <li><strong>Procedimento</strong>Pagamentos a fornecedores saem às sextas-feiras.</li>
                <li><strong>Preferência</strong>Cobranças com tom cordial, sem mencionar juros no primeiro contato.</li>
                <li><strong>Decisão</strong>Fornecedor de embalagens aprovado até R$ 5.000 sem nova cotação.</li>
              </ul>
            </figure>
          </div>
        </section>

        {/* 7 · Integrações */}
        <section className="am-lp-section" id={SECTION_IDS.integrations} aria-labelledby="am-lp-integrations-title">
          <div className="am-lp-container">
            <SectionHeading id="am-lp-integrations-title" eyebrow="Integrações" title={<>Seus sistemas continuam. <em>A equipe se conecta a eles.</em></>}>
              Um ponto único de conexão, com permissão por funcionário. As credenciais ficam cifradas no servidor e os funcionários nunca recebem a sua senha.
            </SectionHeading>
            <div className="am-lp-integrations" data-reveal>
              {INTEGRATION_STAGES.map((stage) => {
                const items = INTEGRATIONS.filter((item) => item.stage === stage);
                return (
                  <section key={stage} className="am-lp-integrations__column" aria-labelledby={`am-lp-int-${stage}`}>
                    <header><span className="am-lp-stage-dot" data-stage={stage} aria-hidden="true" /><h3 id={`am-lp-int-${stage}`}>{STAGE_LABEL[stage]}</h3></header>
                    {items.length === 0 ? (
                      <p className="am-lp-integrations__empty">Nenhuma conexão está liberada para uso geral ainda.</p>
                    ) : (
                      <ul>{items.map((item) => <li key={item.name}><strong>{item.name}</strong><span>{item.detail}</span></li>)}</ul>
                    )}
                  </section>
                );
              })}
            </div>
            <p className="am-lp-footnote">Os nomes indicam compatibilidade em desenvolvimento. Não representam parceria oficial com as empresas citadas.</p>
          </div>
        </section>

        {/* 8 · Segurança */}
        <section className="am-lp-section am-lp-section--tinted" id={SECTION_IDS.security} aria-labelledby="am-lp-security-title">
          <div className="am-lp-container">
            <SectionHeading id="am-lp-security-title" eyebrow="Segurança e controle" title={<>Você continua <em>no comando.</em></>}>
              Cada funcionário trabalha dentro de limites claros. O que já funciona e o que ainda está a caminho, sem rodeios:
            </SectionHeading>
            <ul className="am-lp-controls" data-reveal>
              {CONTROLS.map((control) => (
                <li key={control.title}>
                  <div className="am-lp-controls__head"><h3>{control.title}</h3><Badge tone={CONTROL_TONE[control.stage]}>{CONTROL_STAGE_LABEL[control.stage]}</Badge></div>
                  <p>{control.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 9 · Perguntas */}
        <section className="am-lp-section" id={SECTION_IDS.faq} aria-labelledby="am-lp-faq-title">
          <div className="am-lp-container am-lp-faq">
            <SectionHeading id="am-lp-faq-title" eyebrow="Perguntas frequentes" title={<>O que você <em>precisa saber.</em></>} />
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

        {/* 10 · Convite final */}
        <section className="am-lp-final" aria-labelledby="am-lp-final-title">
          <div className="am-lp-container am-lp-final__inner" data-reveal>
            <h2 id="am-lp-final-title">Sua próxima equipe <em>começa aqui.</em></h2>
            <p>A Afterme está em desenvolvimento. Entre para o acesso antecipado e acompanhe cada funcionário chegar.</p>
            <div className="am-lp-hero__actions am-lp-final__actions">
              <Link href={SITE_ROUTES.earlyAccess} className={buttonClassName({ size: "lg" })}>Quero acesso antecipado <ArrowRight aria-hidden="true" /></Link>
              <Link href={SITE_ROUTES.signIn} className="am-lp-link">Já tenho conta</Link>
            </div>
          </div>
          <TeamLineup variant="closing" />
        </section>
      </main>

      {/* 11 · Rodapé */}
      <footer className="am-lp-footer">
        <div className="am-lp-container am-lp-footer__grid">
          <div className="am-lp-footer__brand">
            <Logo href={SITE_ROUTES.home} />
            <p>O trabalho continua.</p>
          </div>
          <nav aria-label="Produto">
            <h2>Produto</h2>
            <ul>
              {NAV_LINKS.map((link) => <li key={link.href}><a href={link.href}>{link.label}</a></li>)}
              <li><a href={`#${SECTION_IDS.demo}`}>Demonstração</a></li>
              <li><a href={`#${SECTION_IDS.security}`}>Segurança</a></li>
            </ul>
          </nav>
          <nav aria-label="Funcionários">
            <h2>Funcionários</h2>
            <ul>{LANDING_EMPLOYEES.map((employee) => <li key={employee.id}><a href={`#funcionario-${employee.id}`}>{employee.name} · {employee.area}</a></li>)}</ul>
          </nav>
          <nav aria-label="Suporte">
            <h2>Suporte</h2>
            <ul>
              <li><a href={`#${SECTION_IDS.faq}`}>Perguntas frequentes</a></li>
              <li><Link href={SITE_ROUTES.earlyAccess}>Acesso antecipado</Link></li>
              <li><Link href={SITE_ROUTES.signIn}>Entrar</Link></li>
            </ul>
          </nav>
          <nav aria-label="Legal">
            <h2>Legal</h2>
            <ul>
              <li><Link href={SITE_ROUTES.terms}>Termos de uso</Link></li>
              <li><Link href={SITE_ROUTES.privacy}>Privacidade</Link></li>
            </ul>
          </nav>
        </div>
        <div className="am-lp-container am-lp-footer__base">
          <small>© 2026 Afterme. Em desenvolvimento.</small>
          <small>Personagens e marca em produção: imagens ausentes aparecem como espaços reservados.</small>
        </div>
      </footer>
    </ThemeRoot>
  );
}
