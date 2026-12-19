"use client";

import { useState } from "react";
import Image from "next/image";
import { ArrowUpRight, Building2, ChevronRight, LockKeyhole, Plug, Settings, ShieldCheck } from "lucide-react";
import { AftermeMark } from "@/design-system/components/identity";
import { INTEGRATIONS, SECTION_IDS, STAGE_LABEL } from "@/features/landing/content";
import { INTEGRATION_LOGOS, integrationStage } from "@/features/landing/immersive-content";

const VIEWS = ["Google Workspace", "Conta Azul", "Planejadas"] as const;

/** Prévia editorial da tela web de Configurações, sem conectar ou acessar contas. */
export function ImmersiveIntegrations() {
  const [selected, setSelected] = useState<(typeof VIEWS)[number]>("Google Workspace");
  const current = INTEGRATIONS.find((item) => item.name === selected);
  return <section className="am-lp-immersive" id={SECTION_IDS.integrations} aria-labelledby="am-lp-integrations-title">
    <div className="am-lp-container">
      <header className="am-lp-immersive__heading" data-reveal>
        <p className="am-lp-eyebrow">Integrações · cada conexão tem seu estágio</p>
        <h2 id="am-lp-integrations-title">Seu trabalho já está lá.<span>A equipe se conecta.</span></h2>
        <p>Seus sistemas, no mesmo fluxo. Você autoriza o acesso e acompanha os limites de cada conexão.</p>
      </header>
      <ul className="am-lp-logo-row" aria-label="Ferramentas e estágio das integrações" data-reveal>
        {INTEGRATION_LOGOS.map((logo) => <li key={logo.name}>
          <span className="am-lp-logo-row__mark"><Image src={logo.src} alt={logo.name} width={38} height={38} className={logo.name === "Conta Azul" ? "am-lp-logo-symbol" : undefined} /></span>
          <span>{logo.name}<small>{STAGE_LABEL[integrationStage(logo.integration)]}</small></span>
        </li>)}
      </ul>
      <figure className="am-lp-integration-window" data-reveal>
        <figcaption className="am-lp-integration-window__chrome"><span className="am-lp-window-dots" aria-hidden="true"><i /><i /><i /></span><span><LockKeyhole size={11} aria-hidden="true" />Afterme / Configurações</span><small>Aplicação web · exemplo ilustrativo</small></figcaption>
        <div className="am-lp-integration-window__app">
          <aside aria-label="Contexto da prévia"><div className="am-lp-integration-window__brand"><AftermeMark size={24} />afterme</div><p>Seu espaço de trabalho</p><span><Building2 size={15} aria-hidden="true" />Empresa</span><span><ShieldCheck size={15} aria-hidden="true" />Segurança</span><strong><Plug size={15} aria-hidden="true" />Integrações</strong><span><Settings size={15} aria-hidden="true" />Preferências</span></aside>
          <div className="am-lp-integration-window__content">
            <p className="am-lp-integration-window__crumb">Configurações <ChevronRight size={12} aria-hidden="true" /> Integrações</p>
            <div className="am-lp-integration-window__title"><div><h3>Conecte as ferramentas da sua empresa.</h3><p>Uma visão das conexões e do que cada uma permite.</p></div><span>Prévia da interface</span></div>
            <div className="am-lp-integration-window__tabs" role="group" aria-label="Explorar a prévia das integrações">
              {VIEWS.map((view) => <button key={view} type="button" aria-pressed={selected === view} onClick={() => setSelected(view)}>{view}</button>)}
            </div>
            <div className="am-lp-integration-window__panel" aria-live="polite" aria-atomic="true">
              {current ? <>
                <div className="am-lp-integration-window__provider"><div className="am-lp-integration-window__provider-logos">{INTEGRATION_LOGOS.filter((logo) => logo.integration === current.name).map((logo) => <Image key={logo.name} src={logo.src} alt={logo.name} width={32} height={32} className={logo.name === "Conta Azul" ? "am-lp-logo-symbol" : undefined} />)}</div><span className="am-lp-demo-stage" data-stage={current.stage}>{STAGE_LABEL[current.stage]}</span></div>
                <h4>{current.name}</h4><p>{current.detail}</p>
                <dl><div><dt>Conexão neste exemplo</dt><dd>Não conectada</dd></div><div><dt>Acesso</dt><dd>Depende de autorização e permissões</dd></div></dl>
                <p className="am-lp-integration-window__boundary"><LockKeyhole size={13} aria-hidden="true" />A demonstração não conecta contas.</p>
              </> : <><h4>A caminho da sua operação</h4><p>Estas conexões estão planejadas. Ainda não estão disponíveis.</p><ul className="am-lp-integration-window__planned">{INTEGRATIONS.filter((item) => item.stage === "planned").map((item) => <li key={item.name}><span>{item.name}<small>{item.detail}</small></span><span className="am-lp-demo-stage" data-stage={item.stage}>{STAGE_LABEL[item.stage]}</span></li>)}</ul></>}
            </div>
          </div>
        </div>
      </figure>
      <div className="am-lp-immersive__footer"><p>Google Workspace e Conta Azul em validação. As demais conexões estão planejadas.</p><a href="#seguranca">Conheça os controles <ArrowUpRight size={15} aria-hidden="true" /></a></div>
      <p className="am-lp-immersive__legal">Não representam parceria oficial. Marcas pertencem aos respectivos titulares. Nenhuma conexão está liberada para uso geral ainda.</p>
    </div>
  </section>;
}
