"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { AFTERME_CHARACTERS, characterAsset } from "@/design-system/components/character";
import { LANDING_EMPLOYEES, STAGE_LABEL, capabilitiesOf, type LandingEmployee } from "@/features/landing/content";
import type { CapabilityStage } from "@/features/crew/capabilities";

/** Estágio mais avançado entre as competências do funcionário (nunca acima do que o catálogo diz). */
function leadStage(employee: LandingEmployee): CapabilityStage {
  const { byStage } = capabilitiesOf(employee);
  return byStage.available.length ? "available" : byStage.validation.length ? "validation" : "planned";
}

const STAGE_NOTE: Record<CapabilityStage, string> = {
  available: STAGE_LABEL.available,
  validation: STAGE_LABEL.validation,
  planned: "Planejado · ainda não disponível",
};

/**
 * Arte 9:16 do carrossel. Enquanto `showcase.webp` não chega, mostra a arte de corpo inteiro já
 * entregue (recortada na mesma moldura) ou, sem nenhuma arte, a inicial. Em ambos os casos com o
 * aviso de que a imagem do carrossel está em produção.
 */
function ShowcaseArt({ employee }: { employee: LandingEmployee }) {
  const showcase = characterAsset(employee.id, "showcase");
  const fallback = showcase ? undefined : characterAsset(employee.id, "fullBody");
  const src = showcase ?? fallback;
  return (
    <div className="am-lp-showcase__frame" data-placeholder={showcase ? undefined : ""}>
      {src ? (
        <Image src={src} alt="" fill sizes="(max-width: 640px) 76vw, (max-width: 1080px) 42vw, 360px" className="am-lp-showcase__image" />
      ) : (
        <span className="am-lp-showcase__initial" aria-hidden="true">{employee.name[0]}</span>
      )}
      {!showcase && <span className="am-lp-showcase__pending">Imagem do carrossel em produção</span>}
    </div>
  );
}

export function EmployeeShowcase() {
  const track = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const measure = useCallback(() => {
    const node = track.current;
    if (!node) return;
    setEdges({ start: node.scrollLeft <= 4, end: node.scrollLeft + node.clientWidth >= node.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    const node = track.current;
    if (!node) return;
    const id = window.setTimeout(measure, 0);
    node.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => { window.clearTimeout(id); node.removeEventListener("scroll", measure); window.removeEventListener("resize", measure); };
  }, [measure]);

  const go = (direction: 1 | -1) => {
    const node = track.current;
    const card = node?.querySelector<HTMLElement>(".am-lp-showcase__card");
    if (!node || !card) return;
    const gap = parseFloat(getComputedStyle(node).columnGap) || 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.scrollBy({ left: direction * (card.offsetWidth + gap), behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <div className="am-lp-showcase__body">
      <div className="am-lp-showcase__viewport">
        <ul ref={track} id="am-lp-showcase-track" className="am-lp-showcase__track" aria-label="Os seis funcionários digitais" tabIndex={0}>
          {LANDING_EMPLOYEES.map((employee) => {
            const stage = leadStage(employee);
            const tone = AFTERME_CHARACTERS[employee.id]?.tone;
            return (
              <li key={employee.id} className="am-lp-showcase__card" style={tone ? ({ "--am-lp-tone": tone.solid } as React.CSSProperties) : undefined}>
                <ShowcaseArt employee={employee} />
                <div className="am-lp-showcase__text">
                  <h3>{employee.name}</h3>
                  <p className="am-lp-showcase__area">{employee.area}</p>
                  <p className="am-lp-showcase__pitch">{employee.pitch}</p>
                  <p className="am-lp-showcase__stage"><span className="am-lp-stage-dot" data-stage={stage} aria-hidden="true" />{STAGE_NOTE[stage]}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="am-lp-showcase__controls">
        <button type="button" className="am-lp-showcase__nav" onClick={() => go(-1)} disabled={edges.start} aria-controls="am-lp-showcase-track" aria-label="Funcionário anterior">
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <button type="button" className="am-lp-showcase__nav" onClick={() => go(1)} disabled={edges.end} aria-controls="am-lp-showcase-track" aria-label="Próximo funcionário">
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
