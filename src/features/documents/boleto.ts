import { parseMoney } from "@/lib/money";
import type { z } from "zod";
import { boletoFieldsSchema } from "./contracts";

/** Extract only printed content. Never infer dates/amounts from a barcode or file name. */
export function extractBoleto(text: string): { type: "boleto" | "unknown"; fields: z.infer<typeof boletoFieldsSchema>; warnings: string[] } {
  const warnings: string[] = [];
  const type = /boleto|linha digit[aá]vel|cedente|nosso n[uú]mero/i.test(text) ? "boleto" : "unknown";
  const labels = "pagador|sacado|benefici[aá]rio|cedente|cpf|cnpj|valor|vencimento|banco|institui[cç][aã]o|documento|nosso n[uú]mero|linha digit[aá]vel|endere[cç]o";
  const named = (label: string) => {
    const matches = [...text.matchAll(new RegExp(`(?:${label})\\s*[:\\-]?\\s*([^\\n|;]{2,180}?)(?=\\s+(?:${labels})\\b|[\\n|;]|$)`, "gi"))].map((match) => match[1].trim());
    return [...new Set(matches)];
  };
  const pick = (items: string[], name: string) => { if (items.length > 1) { warnings.push(`${name}: valores divergentes no documento; confira o original.`); return null; } return items[0] ?? null; };
  const beneficiary = pick(named("benefici[aá]rio|cedente"), "Beneficiário");
  const payer = pick(named("pagador|sacado"), "Pagador");
  const bank = pick(named("institui[cç][aã]o financeira|banco"), "Instituição financeira");
  const documentNumber = pick([...text.matchAll(/(?:n[uú]mero do documento|n[º°o]\.?\s*do documento|nosso n[uú]mero|(?:^|\n)documento)\s*[:\-]?\s*([A-Z0-9][A-Z0-9./-]{1,99})/gi)].map((match) => match[1]), "Número do documento");
  const values = [...text.matchAll(/(?:valor\s*(?:do documento|cobrado|total|a pagar)?|total a pagar)\s*[:\-]?\s*(?:R\$\s*)?([\d.,]+)/gi)].flatMap((match) => {
    const parsed = parseMoney(match[1]); return parsed.ok && parsed.value > 0 ? [parsed.value] : [];
  });
  const uniqueValues = [...new Set(values)]; const amount = uniqueValues.length === 1 ? uniqueValues[0] : null;
  if (uniqueValues.length > 1) warnings.push("Há mais de um valor no boleto; confirme o valor correto no original.");
  const dates = [...text.matchAll(/(?:vencimento|vence em)\s*[:\-]?\s*(\d{2}\/\d{2}\/\d{4})\b/gi)].flatMap((match) => {
    const [day, month, year] = match[1].split("/").map(Number); const date = new Date(Date.UTC(year,month-1,day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month-1 || date.getUTCDate() !== day) { warnings.push("Data de vencimento inválida no texto extraído."); return []; }
    return [date.toISOString().slice(0,10)];
  });
  const dueDate = pick([...new Set(dates)], "Vencimento");
  const lines = [...text.matchAll(/(?:linha digit[aá]vel)\s*[:\-]?\s*([\d. \t-]{40,100})/gi)].map((match) => match[1].replace(/\D/g,""));
  const formatted = text.match(/\b\d{5}\.\d{5}\s+\d{5}\.\d{6}\s+\d{5}\.\d{6}\s+\d\s+\d{14}\b/g) ?? [];
  lines.push(...formatted.map((value) => value.replace(/\D/g,"")));
  const digitLine = pick([...new Set(lines.filter((value) => value.length === 47 || value.length === 48))], "Linha digitável");
  const fields = boletoFieldsSchema.parse({ beneficiary, payer, amount, dueDate, digitLine, documentNumber, bank });
  const names: Record<keyof typeof fields,string> = {beneficiary:"Beneficiário",payer:"Pagador",amount:"Valor",dueDate:"Vencimento",digitLine:"Linha digitável",documentNumber:"Número do documento",bank:"Instituição financeira"};
  for (const key of Object.keys(names) as (keyof typeof fields)[]) if (fields[key] === null) warnings.push(`${names[key]} não identificado com segurança.`);
  if (digitLine) warnings.push("Confira a linha digitável no original: a extração não comprova autenticidade nem autorização para pagamento.");
  if (type === "unknown") warnings.unshift("O conteúdo não foi identificado como boleto; nenhum campo deve ser assumido como correto.");
  return { type, fields: type === "boleto" ? fields : {beneficiary:null,payer:null,amount:null,dueDate:null,digitLine:null,documentNumber:null,bank:null}, warnings };
}
