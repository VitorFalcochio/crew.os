import type { EmployeeBrain } from "./brain";
import { brainKeyFor } from "./match";
import { anaFinanceiroBrain } from "./ana-financeiro";
import { carlosComprasBrain } from "./carlos-compras";
import { juliaMarketingBrain } from "./julia-marketing";
import { lucasComercialBrain } from "./lucas-comercial";
import { martaFiscalBrain } from "./marta-fiscal";
import { rafaelImobiliarioBrain } from "./rafael-imobiliario";
import { sofiaAtendimentoBrain } from "./sofia-atendimento";
import { diretorCrewBrain } from "./diretor-crew";

export const employeeBrains = [diretorCrewBrain, anaFinanceiroBrain, carlosComprasBrain, sofiaAtendimentoBrain, juliaMarketingBrain, lucasComercialBrain, martaFiscalBrain, rafaelImobiliarioBrain] as const;
const brainsByKey = new Map<string, EmployeeBrain>(employeeBrains.map((brain) => [brain.key, brain]));
export function getBrain(key: string) { return brainsByKey.get(key); }
export function resolveEmployeeBrain(input: { brainKey?: unknown; role: string; department?: string; name?: string }) {
  if (typeof input.brainKey === "string") { const configured = getBrain(input.brainKey); if (configured) return configured; }
  return brainsByKey.get(brainKeyFor(input) ?? "");
}
