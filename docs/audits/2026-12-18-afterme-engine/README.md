# Afterme — auditoria técnica e plano da infraestrutura central

**Data:** 18/12/2026. **Escopo:** diagnóstico e planejamento; nenhuma funcionalidade implementada. A identidade visual e o código de aplicação foram preservados nesta auditoria.

**Conclusão:** a Afterme já tem um motor compartilhado de conversa com ferramentas e uma infraestrutura separada de jobs. O próximo passo é tornar uma trilha operacional verificável, com Ana e atividades de leitura, corrigindo as fronteiras de autorização e persistência. Recomeçar a arquitetura ou criar onze serviços independentes desperdiçaria a base existente.

Há código real para cálculos, arquivos PDF/XLSX, OAuth, sincronização financeira, RLS e execução supervisionada. Isso **não comprova operação em produção**: os testes usam providers falsos e banco efêmero; o envio pela conversa é local; o runtime genérico de integrações só registra adapters simulados. Nenhuma integração externa foi acionada nesta auditoria.

## Entregáveis

**Autorização mais recente:** desenvolvimento local da Fase 1 liberado sem staging; [primeiro incremento do Runtime](FASE_1_IMPLEMENTACAO_LOCAL.md). Staging continua pendente obrigatório antes de produção. Nenhuma migration ao Supabase remoto e nenhuma implementação da Fase 2.

Atualização: [validação de staging da Fase 0](STAGING_FASE_0.md) organizada e pendente de ambiente dedicado; [arquitetura da Fase 1 — Afterme Runtime](PLANO_FASE_1_RUNTIME.md) aprovada e primeiro incremento implementado localmente. Inclui exclusividade chat/worker, snapshot imutável, rastreabilidade e prioridade para leitura determinística. Staging é obrigatório antes de produção; Fase 2 depende da apresentação de resultados e riscos da Fase 1.

1. [Diagnóstico, mapa da arquitetura, matriz funcional e notas de maturidade](DIAGNOSTICO.md).
2. [Riscos técnicos e de segurança, com evidências e prioridades](RISCOS.md).
3. [Arquitetura recomendada, fluxo de tarefa, roadmap e primeira fase](ARQUITETURA_E_ROADMAP.md).
4. [Verificações executadas, resultados e limitações](VERIFICACOES.md).
5. [Inventário: 59 rotas de API, 11 migrations, tabelas e arquivos de teste](INVENTARIO.md).

## Decisões propostas

- Manter um monólito modular Next.js/TypeScript e Supabase/Postgres; reaproveitar `agents/engine`, `agents/tools`, `services/job-queue` e `integrations`.
- Fechar primeiro três fronteiras: papel `viewer`, integridade de referências entre empresas e histórico local entre contas do mesmo navegador.
- Usar os tools determinísticos da Ana como fonte dos valores; IA explica e escolhe ferramentas, sem SQL livre nem acesso direto a credenciais.
- Fazer chat e worker consumirem os mesmos executores, permissões, estados e evidências. Um plano ou uma aprovação não é uma entrega.
- Adiar pagamentos, escrita em ERP, transmissão fiscal e envio multi-tenant até existir execução durável, aprovação vinculada ao payload e reconciliação.
- Preservar o contrato `AIProvider`; a segunda implementação entra depois de testes de conformidade, orçamento de uso e avaliação de qualidade.

## Validação

Typecheck e build aprovados; lint sem erros, com um aviso preexistente; **219 testes da aplicação e 25 testes de banco aprovados**. `npm audit` reportou zero vulnerabilidades conhecidas naquele instante. Verificações adicionais em PGlite confirmaram duas falhas de autorização/integridade; uma verificação da função de merge confirmou a retenção de histórico local diante de histórico remoto vazio. Detalhes e limites estão em [VERIFICACOES.md](VERIFICACOES.md).

**Atualização após a aprovação:** arquitetura de monólito modular/Supabase aprovada; somente a Fase 0 foi autorizada para implementação. Veja [Fase 0: alterações, regressões e limites](FASE_0_SEGURANCA.md) e as diretrizes incorporadas ao [roadmap](ARQUITETURA_E_ROADMAP.md). Os números acima registram o baseline da auditoria original.
