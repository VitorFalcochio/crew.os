"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check } from "lucide-react";
import { Badge } from "@/design-system/components/badge";
import { CharacterPortrait } from "@/design-system/components/character";
import { LANDING_EMPLOYEES, PROBLEMS, STAGE_LABEL, capabilityOf } from "@/features/landing/content";

const ROTATE_MS = 4200;
const STAGE_TONE = { available: "success", validation: "info", planned: "neutral" } as const;

/**
 * Situações da rotina, cada uma ligada ao funcionário que a assumiria. Gira sozinha até a pessoa
 * interagir (ou nunca, com movimento reduzido). Padrão de abas: setas navegam, a aba ativa mostra o par.
 */
export function ProblemBoard() {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(false);
  const [paused, setPaused] = useState(false);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const id = window.setTimeout(() => setAuto(!window.matchMedia("(prefers-reduced-motion: reduce)").matches), 0);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!auto || paused) return;
    const id = window.setInterval(() => setActive((value) => (value + 1) % PROBLEMS.length), ROTATE_MS);
    return () => window.clearInterval(id);
  }, [auto, paused]);

  const choose = (index: number, focus = false) => {
    setAuto(false);
    setActive(index);
    if (focus) tabs.current[index]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const last = PROBLEMS.length - 1;
    const next = { ArrowDown: active + 1, ArrowRight: active + 1, ArrowUp: active - 1, ArrowLeft: active - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    choose(next < 0 ? last : next > last ? 0 : next, true);
  };

  const problem = PROBLEMS[active];
  const employee = LANDING_EMPLOYEES.find((item) => item.id === problem.employeeId)!;
  const capability = capabilityOf(problem.capability.catalogId, problem.capability.key);

  return (
    <div className="am-lp-problems" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="am-lp-problems__list" role="tablist" aria-label="Situações da rotina" aria-orientation="vertical" onKeyDown={onKeyDown}>
        {PROBLEMS.map((item, index) => (
          <button
            key={item.situation}
            ref={(node) => { tabs.current[index] = node; }}
            type="button"
            role="tab"
            id={`am-lp-problem-${index}`}
            aria-selected={index === active}
            aria-controls="am-lp-problem-panel"
            tabIndex={index === active ? 0 : -1}
            className="am-lp-problems__item"
            onClick={() => choose(index)}
          >
            <span className="am-lp-problems__situation">{item.situation}</span>
            <span className="am-lp-problems__detail">{item.detail}</span>
            {index === active && auto && !paused && <span className="am-lp-problems__timer" aria-hidden="true" key={active} />}
          </button>
        ))}
      </div>

      <div className="am-lp-problems__panel" role="tabpanel" id="am-lp-problem-panel" aria-labelledby={`am-lp-problem-${active}`} key={active}>
        <p className="am-lp-eyebrow">Quem assume</p>
        <div className="am-lp-problems__who">
          <CharacterPortrait name={employee.name} characterId={employee.id} size="lg" />
          <div>
            <strong>{employee.name}</strong>
            <span>{employee.area}</span>
          </div>
        </div>
        <div className="am-lp-problems__capability">
          <div className="am-lp-problems__capability-head">
            <h3>{capability.title}</h3>
            <Badge tone={STAGE_TONE[capability.stage]}>{STAGE_LABEL[capability.stage]}</Badge>
          </div>
          <p>{capability.description}</p>
          <ul>
            {capability.actions.map((action) => <li key={action}><Check size={14} aria-hidden="true" />{action}</li>)}
          </ul>
        </div>
      </div>
    </div>
  );
}
