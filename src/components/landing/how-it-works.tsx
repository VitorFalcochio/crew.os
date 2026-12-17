"use client";

import { useEffect, useRef, useState } from "react";
import { CharacterPortrait } from "@/design-system/components/character";
import { LANDING_EMPLOYEES, STEPS } from "@/features/landing/content";
import { CharacterArt } from "./character-art";

/** Ilustração de cada etapa: a pose da Ana (única com artes entregues) ou a equipe, na etapa de escolha. */
function StepVisual({ pose }: { pose: (typeof STEPS)[number]["pose"] }) {
  if (pose === "team") {
    return (
      <ul className="am-lp-how__team" aria-label="Os seis funcionários disponíveis para escolha">
        {LANDING_EMPLOYEES.map((employee) => (
          <li key={employee.id}><CharacterPortrait name={employee.name} characterId={employee.id} size="xl" /><span>{employee.name}</span></li>
        ))}
      </ul>
    );
  }
  return <CharacterArt id="ana" pose={pose} sizes="(max-width: 900px) 70vw, 380px" decorative />;
}

/**
 * Quatro etapas. No desktop a ilustração fica fixa e troca conforme a etapa em foco na rolagem;
 * no mobile cada etapa traz a própria ilustração.
 */
export function HowItWorks() {
  const [active, setActive] = useState(0);
  const items = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.index));
    }, { rootMargin: "-45% 0px -45% 0px" });
    items.current.forEach((item) => item && observer.observe(item));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="am-lp-how">
      <div className="am-lp-how__stage" aria-hidden="true">
        {STEPS.map((step, index) => (
          <div key={step.title} className="am-lp-how__visual" data-active={index === active || undefined}><StepVisual pose={step.pose} /></div>
        ))}
      </div>
      <ol className="am-lp-how__steps">
        {STEPS.map((step, index) => (
          <li key={step.title} ref={(node) => { items.current[index] = node; }} data-index={index} data-active={index === active || undefined} className="am-lp-how__step">
            <span className="am-lp-how__number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
            <div>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </div>
            <div className="am-lp-how__inline"><StepVisual pose={step.pose} /></div>
          </li>
        ))}
      </ol>
    </div>
  );
}
