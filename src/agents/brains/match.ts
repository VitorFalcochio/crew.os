/** Qual cérebro atende cada funcionário, pelo cargo. Sem os prompts, para poder ser usado no navegador. */
const ROLE_MATCHERS: Array<[RegExp, string]> = [
  [/diretor|direção|orquestra/i, "diretor-crew"],
  // Fiscal antes de financeiro: a Marta é "Especialista Fiscal" do departamento Financeiro.
  [/fiscal|tribut/i, "marta-fiscal"],
  [/financ|controlador/i, "ana-financeiro"], [/compr|suprimento/i, "carlos-compras"], [/atendimento|suporte|customer/i, "sofia-atendimento"],
  [/marketing|conteúdo/i, "julia-marketing"], [/imobili|corretor/i, "rafael-imobiliario"], [/comercial|vendas/i, "lucas-comercial"],
];

export function brainKeyFor(input: { role: string; department?: string; name?: string }) {
  const searchable = [input.role, input.department, input.name].filter(Boolean).join(" ");
  return ROLE_MATCHERS.find(([pattern]) => pattern.test(searchable))?.[1];
}
