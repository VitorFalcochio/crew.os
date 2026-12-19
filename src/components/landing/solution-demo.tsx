"use client";

import { useState } from "react";
import { Check, FileSpreadsheet, MessageSquare } from "lucide-react";
import { CharacterPortrait } from "@/design-system/components/character";
import type { SolutionContent } from "@/features/landing/solutions";

/** Demonstração editorial local: nenhum dado da empresa, execução ou integração é acessado. */
export function SolutionDemo({ solution, employeeName }: { solution: SolutionContent; employeeName: string }) {
  const [showResult, setShowResult] = useState(true);
  const { demo } = solution;
  return (
    <figure className="am-sol-demo" aria-label={`Exemplo de atividade de ${employeeName}`}>
      <figcaption className="am-sol-demo__head">
        <CharacterPortrait name={employeeName} characterId={solution.employeeId} size="sm" />
        <span><strong>{employeeName}</strong><small>{solution.label}</small></span>
        <span className="am-sol-demo__tag">Exemplo ilustrativo</span>
      </figcaption>
      <div className="am-sol-demo__switch" role="group" aria-label="Etapas da demonstração">
        <button type="button" aria-pressed={!showResult} onClick={() => setShowResult(false)}>1. Seu pedido</button>
        <button type="button" aria-pressed={showResult} onClick={() => setShowResult(true)}>2. A entrega</button>
      </div>
      <div className="am-sol-demo__body">
        <p className="am-sol-demo__request"><span className="am-sr-only">Você: </span>{demo.request}</p>
        <div aria-live="polite" aria-atomic="true">
          {showResult ? <div className="am-sol-demo__result">
            <p className="am-sol-demo__activity"><Check size={14} aria-hidden="true" />{demo.activity}</p>
            <p>{demo.answer}</p>
            <div className="am-sol-demo__scroll" tabIndex={0} role="region" aria-label={`${demo.title}, tabela ilustrativa`}>
              <table><caption>{demo.title}</caption><thead><tr>{demo.columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
                <tbody>{demo.rows.map((row, index) => <tr key={index}>{row.map((cell, column) => <td key={column}>{cell}</td>)}</tr>)}</tbody>
              </table>
            </div>
            <div className="am-sol-demo__file"><FileSpreadsheet size={20} aria-hidden="true" /><span>{demo.file}<small>Exemplo de arquivo entregue no chat</small></span></div>
          </div> : <p className="am-sol-demo__explain"><MessageSquare size={18} aria-hidden="true" />Você informa o contexto e os dados necessários. Escolha “A entrega” para explorar o exemplo de resultado.</p>}
        </div>
      </div>
      <p className="am-sol-demo__note">Demonstração ilustrativa · dados fictícios. {demo.note}</p>
    </figure>
  );
}
