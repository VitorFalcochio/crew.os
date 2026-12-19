import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { AFTERME_CHARACTERS, CharacterPortrait } from "@/design-system/components/character";
import { ProductMessageBlocks as MessageBlocks } from "./product-message-blocks";
import { MessageParts } from "@/components/interactive-ui/message-parts";
import { ART_ASSETS } from "@/features/landing/art-assets";
import { BENTO_CASES, caseStage } from "@/features/landing/immersive-content";
import { SECTION_IDS, SITE_ROUTES, STAGE_LABEL } from "@/features/landing/content";

function BentoOutcome({ item }: { item: (typeof BENTO_CASES)[number] }) {
  switch (item.kind) {
    case "finance": return <div className="am-ad-ledger"><span className="am-ad-ledger__caption">DESPESAS EM ABERTO / EXEMPLO</span><strong className="am-ad-ledger__total">R$ 3.450<span>,00</span></strong><MessageBlocks blocks={[{ kind: "table", title: item.result, columns: [{ key: "name", label: "Categoria" }, { key: "amount", label: "Em aberto", numeric: true }], rows: [{ name: "Fornecedores", amount: "R$ 2.100,00" }, { name: "Aluguel", amount: "R$ 1.000,00" }, { name: "Serviços", amount: "R$ 350,00" }] }]} /><small>Valores fictícios · relatório conferível no chat.</small></div>;
    case "quotes": return <div className="am-ad-quotes"><p>{item.result}</p><MessageParts parts={[{ id: "demo-comparison", state: "ready", block: { kind: "comparison", title: "Custo total e prazo", source: { kind: "illustrative", label: "Propostas fictícias" }, options: [{ id: "a", label: "Fornecedor A", facts: { total: 3180, days: 2 } }, { id: "b", label: "Fornecedor B", facts: { total: 3100, days: 5 } }], rows: [{ key: "total", label: "Total com frete", type: "currency" }, { key: "days", label: "Prazo", type: "days" }] } }]} /><small>Você escolhe. Nenhum pedido é realizado aqui.</small></div>;
    case "support": return <div className="am-ad-support"><div className="am-ad-support__message">“Meu pedido não chegou. Podem conferir?”</div><MessageParts parts={[{ id: "demo-support", state: "ready", block: { kind: "checklist", title: item.result, items: [{ id: "delivery", label: "Entrega: conferir o pedido com a operação", done: false, checkable: false }, { id: "hours", label: "Horário da loja: responder com a informação confirmada", done: false, checkable: false }] } }]} /><span className="am-ad-support__tag">Triagem ilustrativa · requer IA configurada</span></div>;
    case "calendar": {
      const art = ART_ASSETS.juliaCampaign;
      return <div className="am-ad-campaign"><Image src={art.src} alt={art.alt} width={art.width} height={art.height} sizes="(max-width: 700px) 320px, 420px" /><div className="am-ad-campaign__week"><p>{item.result}</p>{[["SEG", "Como funciona a instalação"], ["QUA", "Dúvidas antes de contratar o serviço"], ["SEX", "Como solicitar um orçamento"]].map(([day, theme]) => <div key={day}><strong>{day}</strong><span>{theme}</span></div>)}<small>Prévia ilustrativa · nada foi publicado.</small></div></div>;
    }
    case "sales": return <div className="am-ad-pipeline"><p>{item.result}</p><div className="am-ad-pipeline__lanes"><div><h4>Qualificado<span>01</span></h4><article><strong>Empresa B</strong><p>Contato há 2 dias</p><small>Conversa recente</small></article></div><div><h4>Proposta<span>01</span></h4><article><strong>Empresa A</strong><p>Contato há 12 dias</p><small>Retomar contato</small></article></div></div><small>Dados fictícios · nenhum CRM foi acessado.</small></div>;
    case "tax": return <div className="am-ad-fiscal-paper"><span>DOCUMENTO B / PRÉVIA</span><h4>{item.result}</h4><dl><div><dt>Emitente</dt><dd>Dados do documento</dd></div><div><dt>CNPJ</dt><dd><mark>A conferir</mark></dd></div><div><dt>Número</dt><dd><mark>A conferir</mark></dd></div></dl><p>Campos ausentes identificados para revisão humana.</p><small>Documento fictício · não é validação tributária.</small></div>;
  }
}

/** Casos editoriais: os resultados fictícios usam o mesmo conteúdo das páginas de soluções. */
export function UseCaseBento() {
  return <section className="am-lp-section am-lp-bento-section" id={SECTION_IDS.automation} aria-labelledby="am-lp-requests-title">
    <div className="am-lp-container">
      <header className="am-lp-heading" data-reveal><p className="am-lp-eyebrow">Delegue em uma frase</p><h2 id="am-lp-requests-title">Uma conversa.<span className="am-lp-muted">Muitas coisas saindo do papel.</span></h2><p className="am-lp-heading__lead">Veja como um pedido pode virar uma entrega. Exemplos ilustrativos com dados fictícios, acompanhados do estágio de cada recurso.</p></header>
      <ul className="am-lp-bento">
        {BENTO_CASES.map((item) => {
          const character = AFTERME_CHARACTERS[item.employeeId];
          const stage = caseStage(item);
          const tone = { "--case-solid": character.tone?.solid, "--case-soft": character.tone?.soft, "--case-text": character.tone?.text } as CSSProperties;
          return <li className={`am-lp-bento-card am-lp-bento-card--${item.size}`} key={item.employeeId} style={tone} data-character={item.employeeId} data-kind={item.kind} data-reveal>
            <article>
              <div className="am-lp-bento-card__copy"><div className="am-lp-bento-card__who"><CharacterPortrait name={character.name} characterId={item.employeeId} size="sm" /><span>{character.name}<small>{character.area}</small></span><span className="am-lp-demo-stage" data-stage={stage}>{STAGE_LABEL[stage]}</span></div>
                <h3>“{item.request}”</h3><p>{item.benefit}</p>
              </div>
              <div className="am-lp-bento-card__scene"><BentoOutcome item={item} /></div>
              <p className="am-lp-bento-card__note">{stage === "planned" ? "Prévia de recurso em desenvolvimento." : "Execução em validação, sujeita a dados e configuração."} {item.employeeId === "sofia" || item.employeeId === "julia" ? "Requer IA. " : ""}Dados fictícios.</p>
            </article>
          </li>;
        })}
      </ul>
      <div className="am-lp-center"><Link href={SITE_ROUTES.solutions} className="am-lp-link">Explorar todas as soluções <ArrowUpRight size={16} aria-hidden="true" /></Link></div>
    </div>
  </section>;
}
