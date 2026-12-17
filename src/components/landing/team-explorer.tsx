"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { AFTERME_CHARACTERS, CharacterPortrait } from "@/design-system/components/character";
import { LANDING_EMPLOYEES, STAGE_DESCRIPTION, STAGE_LABEL, capabilitiesOf } from "@/features/landing/content";
import type { CapabilityStage } from "@/features/crew/capabilities";
import { CharacterArt } from "./character-art";

const STAGES: CapabilityStage[] = ["available", "validation", "planned"];
const VISIBLE_PER_STAGE = 5;

function toneStyle(id: string): CSSProperties | undefined {
  const tone = AFTERME_CHARACTERS[id]?.tone;
  return tone ? ({ "--am-lp-tone": tone.solid, "--am-lp-tone-soft": tone.soft, "--am-lp-tone-text": tone.text } as CSSProperties) : undefined;
}

/**
 * Exploração dos funcionários: abas com retrato, especialidade e competências por estágio.
 * O estágio vem do catálogo do produto. `#funcionario-<id>` na URL abre o funcionário (links do rodapé).
 */
export function TeamExplorer() {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const fromHash = () => {
      const match = /^#funcionario-(.+)$/.exec(window.location.hash);
      const index = match ? LANDING_EMPLOYEES.findIndex((employee) => employee.id === match[1]) : -1;
      if (index < 0) return;
      setActive(index);
      document.getElementById("funcionarios")?.scrollIntoView({ block: "start" });
    };
    const id = window.setTimeout(fromHash, 0);
    window.addEventListener("hashchange", fromHash);
    return () => { window.clearTimeout(id); window.removeEventListener("hashchange", fromHash); };
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const last = LANDING_EMPLOYEES.length - 1;
    const next = { ArrowRight: active + 1, ArrowLeft: active - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const index = next < 0 ? last : next > last ? 0 : next;
    setActive(index);
    tabs.current[index]?.focus();
  };

  const employee = LANDING_EMPLOYEES[active];
  const { summary, byStage } = capabilitiesOf(employee);
  const hasArt = Boolean(AFTERME_CHARACTERS[employee.id]?.assets.portrait);

  return (
    <div className="am-lp-team">
      <div className="am-lp-team__tabs" role="tablist" aria-label="Funcionários digitais" onKeyDown={onKeyDown}>
        {LANDING_EMPLOYEES.map((item, index) => (
          <button
            key={item.id}
            ref={(node) => { tabs.current[index] = node; }}
            type="button"
            role="tab"
            id={`am-lp-team-tab-${item.id}`}
            aria-selected={index === active}
            aria-controls="am-lp-team-panel"
            tabIndex={index === active ? 0 : -1}
            className="am-lp-team__tab"
            style={toneStyle(item.id)}
            onClick={() => setActive(index)}
          >
            <CharacterPortrait name={item.name} characterId={item.id} size="md" />
            <span><strong>{item.name}</strong><small>{item.area}</small></span>
          </button>
        ))}
      </div>

      <div
        className="am-lp-team__panel"
        role="tabpanel"
        id="am-lp-team-panel"
        aria-labelledby={`am-lp-team-tab-${employee.id}`}
        data-toned={AFTERME_CHARACTERS[employee.id]?.tone ? "" : undefined}
        style={toneStyle(employee.id)}
        key={employee.id}
      >
        <div className="am-lp-team__portrait">
          <CharacterArt id={employee.id} pose="portrait" sizes="(max-width: 900px) 80vw, 420px" />
          {!hasArt && <p className="am-lp-team__art-note">Retrato oficial de {employee.name} em produção. A cor de identidade chega com ele.</p>}
        </div>
        <div className="am-lp-team__info">
          <p className="am-lp-team__area">{employee.area}</p>
          <h3 className="am-lp-team__name">{employee.name}</h3>
          <p className="am-lp-team__pitch">{employee.pitch}</p>
          <p className="am-lp-team__summary">{summary}</p>
          <div className="am-lp-team__stages">
            {STAGES.map((stage) => {
              const items = byStage[stage];
              return (
                <section key={stage} className="am-lp-team__stage" data-stage={stage} aria-label={`${STAGE_LABEL[stage]}: ${items.length}`}>
                  <header>
                    <span className="am-lp-stage-dot" data-stage={stage} aria-hidden="true" />
                    <h4>{STAGE_LABEL[stage]}</h4>
                    <span className="am-lp-team__count">{items.length}</span>
                  </header>
                  {items.length === 0 ? (
                    <p className="am-lp-team__empty">{stage === "available" ? "Nenhuma ainda. Tudo passa por validação antes de ser liberado." : "Nenhuma nesta etapa."}</p>
                  ) : (
                    <ul>
                      {items.slice(0, VISIBLE_PER_STAGE).map((capability) => <li key={capability.key} title={capability.description}>{capability.title}</li>)}
                      {items.length > VISIBLE_PER_STAGE && <li className="am-lp-team__more">e mais {items.length - VISIBLE_PER_STAGE}</li>}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
          <p className="am-lp-team__legend">
            <strong>Em validação:</strong> {STAGE_DESCRIPTION.validation} <strong>Planejada:</strong> {STAGE_DESCRIPTION.planned}
          </p>
        </div>
      </div>
    </div>
  );
}
