import Image from "next/image";
import Link from "next/link";
import { ART_ASSETS } from "@/features/landing/art-assets";
import { CONTROLS, CONTROL_STAGE_LABEL, LANDING_EMPLOYEES, SECTION_IDS, SITE_ROUTES } from "@/features/landing/content";
import { CharacterPortrait } from "@/design-system/components/character";
import { ProductMessageBlocks as MessageBlocks } from "./product-message-blocks";

export function HeroWorkScene() {
 return <figure className="am-ad-hero-scene" aria-label="O trabalho continua com a Afterme">
  <Image className="am-ad-hero-scene__art" src="/brand/mascot/tablet.webp" alt="O mascote da Afterme, em formas de cerâmica fosca, trabalha com seu tablet." width={900} height={985} preload sizes="(max-width: 800px) 100vw, 50vw" />
 </figure>;
}

export function TeamSignature({ stats }: { stats: { value: number; label: string[] }[] }) {
  return <section className="am-lp-section am-ad-signature" aria-labelledby="am-lp-stats-title">
    <div className="am-lp-container"><div className="am-ad-signature__heading"><p className="am-lp-eyebrow">Uma empresa tem várias frentes</p><h2 id="am-lp-stats-title">Cada área tem um nome.<span>E uma responsabilidade.</span></h2></div>
      <ol className="am-ad-roster">{LANDING_EMPLOYEES.map((employee, index) => <li key={employee.id}><span className="am-ad-roster__index">0{index + 1}</span><CharacterPortrait name={employee.name} characterId={employee.id} size="lg" /><strong>{employee.name}</strong><small>{employee.area}</small></li>)}</ol>
      <p className="am-ad-catalog-note">No catálogo Afterme: {stats.map((stat) => `${stat.value} ${stat.label.join(" ")}`).join(" · ")}. Estágios de desenvolvimento indicados em cada recurso.</p>
    </div>
  </section>;
}

export function RoutineWorkshop() {
  const art = ART_ASSETS.carlosQuotes;
  return <section className="am-lp-section am-ad-routine" id={SECTION_IDS.problem} aria-labelledby="am-lp-problem-title"><div className="am-lp-container am-ad-routine__grid">
    <div className="am-ad-routine__copy" data-reveal><p className="am-lp-eyebrow">Do que chegou ao que precisa de você</p><h2 id="am-lp-problem-title" className="am-lp-h2">A rotina não precisa<span className="am-lp-muted">morar na sua cabeça.</span></h2><p className="am-lp-lead">Propostas, mensagens, documentos. Dê o contexto à equipe e receba uma entrega que você consegue conferir.</p>
      <ol className="am-ad-routine__steps"><li><span>01</span><p>Você traz o contexto.<small>Os dados e os critérios vêm da sua empresa.</small></p></li><li><span>02</span><p>O funcionário organiza.<small>Cada especialidade tem responsabilidades próprias.</small></p></li><li><span>03</span><p>A decisão volta para você.<small>Envios e ações sensíveis exigem aprovação.</small></p></li></ol>
    </div>
    <figure className="am-ad-workbench" data-reveal><span className="am-ad-workbench__stamp">CONTEXTO → AÇÃO → ENTREGA</span><Image src={art.src} alt={art.alt} width={art.width} height={art.height} sizes="(max-width: 900px) 100vw, 700px" />
      <div className="am-ad-workbench__message"><CharacterPortrait name="Carlos" size="sm" /><p>“Compare as propostas com frete e prazo.”<small>Pedido ilustrativo · comparação em validação</small></p></div>
      <figcaption>Propostas recebidas → comparação → sua escolha.</figcaption>
    </figure>
  </div></section>;
}

export function CompanyDossier() {
  return <section className="am-lp-section am-ad-memory" id={SECTION_IDS.memory} aria-labelledby="am-lp-memory-title"><div className="am-lp-container am-ad-memory__grid">
    <div className="am-ad-memory__copy" data-reveal><p className="am-lp-eyebrow">Memória empresarial · em desenvolvimento</p><h2 id="am-lp-memory-title" className="am-lp-h2">O jeito da sua empresa.<span className="am-lp-muted">Em contexto, não no improviso.</span></h2><p className="am-lp-lead">Hoje, a equipe usa o perfil cadastrado e o contexto da conversa. A próxima etapa é guardar procedimentos, preferências e decisões que você possa ver e corrigir.</p><p className="am-ad-memory__limit">Memória persistente e editável ainda não disponível.</p></div>
    <figure className="am-ad-dossier" data-reveal><div className="am-ad-dossier__cover" aria-hidden="true"><span>afterme</span><span>EMPRESA<br />EM CONTEXTO</span><small>PROCEDIMENTOS / PREFERÊNCIAS / DECISÕES</small></div><div className="am-ad-dossier__page"><div className="am-ad-dossier__author"><CharacterPortrait name="Ana" size="sm" /><span>Contexto da Ana<small>Prévia ilustrativa</small></span></div><dl><div><dt>01 / Procedimento</dt><dd>Conferir os documentos antes de preparar o relatório.</dd></div><div><dt>02 / Preferência</dt><dd>Usar um tom cordial nas mensagens aos clientes.</dd></div><div><dt>03 / Decisão</dt><dd>Revisar as condições antes de escolher um fornecedor.</dd></div></dl><span className="am-ad-dossier__status">EM DESENVOLVIMENTO</span></div><figcaption>Exemplo ilustrativo de contexto empresarial. Nenhuma memória é gravada nesta página.</figcaption></figure>
  </div></section>;
}

export function ApprovalStudio() {
  return <section className="am-lp-section am-ad-approval" id={SECTION_IDS.security} aria-labelledby="am-lp-security-title"><div className="am-lp-container">
    <div className="am-ad-approval__grid"><header data-reveal><p className="am-lp-eyebrow">Segurança e controle</p><h2 id="am-lp-security-title" className="am-lp-h2">O trabalho avança.<span>A assinatura final é sua.</span></h2><p>Preparar uma mensagem não significa enviá-la. Você acompanha o contexto antes de autorizar o próximo passo.</p><span className="am-ad-approval__signature">A SUA DECISÃO TEM LUGAR NO FLUXO.</span></header>
      <figure className="am-ad-approval__proof" data-reveal><figcaption><CharacterPortrait name="Carlos" size="sm" /><span>Carlos preparou. Você revisa.<small>Exemplo ilustrativo · envio depende de integração e aprovação</small></span></figcaption><MessageBlocks blocks={[{ kind: "approval", approvalId: "marketing-demo-quote", title: "Enviar pedido de cotação", description: "Revisar os itens, o destinatário e as condições antes de autorizar a mensagem.", impact: "Um e-mail para o fornecedor informado", risk: "baixo", status: "pendente" }]} /><p>A interface de revisão é a mesma do produto. Esta demonstração é somente leitura e não envia mensagens.</p></figure>
    </div>
    <ol className="am-ad-control-ledger">{CONTROLS.map((control, index) => <li key={control.title}><span>0{index + 1}</span><h3>{control.title}</h3><p>{control.text.replace("na conversa e na central de pendências", "na própria conversa")}</p><small data-stage={control.stage}>{CONTROL_STAGE_LABEL[control.stage]}</small></li>)}</ol>
  </div></section>;
}

export function FinalInvitation() {
  return <section className="am-ad-invitation" aria-labelledby="am-lp-final-title"><div className="am-lp-container"><div className="am-ad-invitation__meta"><span>AFTERME / ACESSO ANTECIPADO</span><span>CONSTRUINDO A PRÓXIMA FORMA DE TRABALHAR</span></div><h2 id="am-lp-final-title">Sua empresa tem planos.<span>Vamos tirar o próximo do papel?</span></h2><div className="am-ad-invitation__bottom"><p>A Afterme está em desenvolvimento. Conheça a equipe e acompanhe a evolução das soluções para sua rotina.</p><div><Link href={SITE_ROUTES.earlyAccess} className="am-lp-pill">Quero acesso antecipado</Link><Link href={SITE_ROUTES.signIn} className="am-lp-link">Já tenho conta</Link></div></div></div></section>;
}
