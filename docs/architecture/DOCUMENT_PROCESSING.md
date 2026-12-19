# Documentos e apresentação das respostas

Incremento local da Fase 1. Nenhuma migration foi aplicada ao Supabase remoto. Staging dedicado, matriz de segurança, backup/restauração e aprovação de produção continuam obrigatórios.

## Fluxo entregue

Na conversa com Ana, o usuário anexa **um PDF, PNG ou JPEG**. `POST /api/documents` autentica, limita frequência, valida tamanho e conteúdo real do arquivo e verifica funcionário/capabilities antes de armazenar ou extrair. JPEG é convertido em PNG para reutilizar o armazenamento privado existente; o link de conferência abre essa cópia. PDFs são preservados.

`processar_documento@1.0.0` está nos registries de skills e Runtime e reutiliza `artifacts`, `LocalExecutionStore`/`SupabaseExecutionStore`, propriedade exclusiva e contratos de resultado. Chat e worker disputam o mesmo claim; quem perde consulta o resultado, sem repetir OCR. O resultado do worker também pode ser recuperado e persistido na conversa. A skill não cria contas, paga ou chama um modelo externo.

O adapter PDF usa PDF.js para texto nativo. Páginas sem texto suficiente são renderizadas com `@napi-rs/canvas` e lidas pelo Tesseract em português. Imagens usam o mesmo OCR. Limites: 10 MB, seis páginas, imagem de até 20 megapixels e 10.000 pixels por lado, janela de 90 segundos para processamento assíncrono. Arquivos acima dos limites são recusados; não se apresenta extração silenciosamente truncada. Processamento ocorre no servidor; no primeiro uso o Tesseract pode baixar o pacote de idioma para `.crewos-data/ocr`. Disponibilidade desse download precisa ser validada ou o idioma deve ser pré-carregado no deploy.

A extração determinística considera o conteúdo, nunca o nome do arquivo para preencher dados do boleto. Retorna beneficiário, pagador, valor, vencimento, linha digitável, número e banco. Valores ou datas conflitantes tornam o campo ausente e geram aviso. Datas de calendário, valores positivos e formato da linha são verificados. **Não valida autenticidade bancária ou todos os dígitos verificadores**; exige conferência no original. OCR sempre inclui aviso de possível confusão de caracteres. Documento não reconhecido mantém campos nulos. Conteúdo extraído é dado não confiável, não instrução para o agente.

O contrato compartilhado e a lista de adapters permitem ampliar formatos sem acoplar o processamento à Ana. Texto simples já é aceito pelo importador financeiro existente, usando seu decoder. Planilhas e XML de NF-e têm formatos reservados na infraestrutura, **sem parser fiscal/contábil implementado neste incremento**. O chat informa que aceita PDF e imagens, sem prometer leitura desses formatos futuros.

## Conferência e aprovação

O cartão da conversa apresenta os sete campos, ausências, avisos, fonte e formulário de revisão. O usuário confirma beneficiário, valor, vencimento e categoria, marca que conferiu o original e só então usa **Aprovar e criar lançamento**. Nenhum pagamento é autorizado por esse gesto.

No modo conectado, `POST /api/documents/[taskId]` aceita apenas campos revisados, recupera a execução pelo usuário/organização e verifica novamente acesso ao arquivo. A RPC `approve_document_entry` revalida associação atual, papel owner/admin/manager, capacidades e ausência de aprovações pendentes. Grava aprovação resolvida, conta a pagar interna e atividade correlacionada na mesma transação. Repetição do mesmo conteúdo/revisão retorna a conta existente; uma revisão diferente exige resolução explícita, sem sobrescrever o lançamento. Lock por hash/organização e índice único impedem duplicidade entre uploads do mesmo conteúdo.

O organizador financeiro legado também deixa de criar lançamentos ou marcar comprovantes como pagos na importação. Classificação, relação entre documentos, detecção de duplicidade e confirmação manual permanecem disponíveis. No modo local, a confirmação reutiliza `confirmFinancialDocument` e a persistência da área financeira no navegador; não escreve no Supabase.

## Privacidade e rastreamento

O arquivo usa bucket privado e leitura por dono + organização, inclusive antes de qualquer download administrativo. A execução mantém ator, tarefa, skill/version/input imutáveis, token proprietário, duração, ferramentas, resultado/falha e correlação do Runtime. Resultados detalhados permanecem em `skill_executions` (RLS por ator) e na conversa privada; `tasks.output_data`, compartilhado dentro da organização, recebe somente referência e necessidade de aprovação. Aprovar explicitamente torna os dados revisados parte do financeiro da organização.

`GET /api/documents/[taskId]` nunca procura uma execução de outro ator/tenant. Respostas de leitura e aprovação usam `private, no-store`. Histórico conectado persiste o cartão em metadata validada; histórico local usa o mesmo componente e contrato. Retornos de upload/aprovação e polling revalidam a geração de sessão antes de alterar o navegador, preservando a Fase 0.

O modo sem Supabase é um ambiente de desenvolvimento de um único operador, não uma instalação multiusuário: o armazenamento privado usa o principal local do servidor e a exclusividade do Runtime é em memória. Para uso multi-tenant real, usar o modo conectado e validar RLS/Auth/Storage em staging.

## Renderização e instruções

`MessageMarkdown` utiliza `react-markdown` + GFM, com lista explícita de elementos, HTML desativado, imagens remotas desativadas e URLs limitadas a HTTP(S), caminhos internos e âncoras. O mesmo componente recebe prefixos de streaming e mensagens recuperadas. Asteriscos literais escapados ou em código permanecem intactos. Tabelas têm rolagem própria. O cartão de documento mostra os dados sem HTML e com avisos/aprovação separados.

As instruções compartilhadas orientam respostas profissionais, curtas, com parágrafos e Markdown moderado, sem repetir nome/apresentação, dados já exibidos em componentes ou execução não confirmada. O provedor NVIDIA existente é preservado; a extração não depende de sua configuração.

## Validação e operação

Migration nova: `supabase/migrations/202612210001_document_processing.sql`, aplicada somente aos bancos efêmeros dos testes. Preserva as migrations da Fase 0 e anteriores do Runtime. Não fazer rollback isolado do schema de Runtime/artefatos; manter registros de auditoria e ensaiar restauração coordenada.

- `tests/documents.test.ts`: PDF nativo real, PNG e PDF escaneado com OCR real, validações, conflitos, campos ausentes, limites e leitura pelo Runtime; arquivo recusado para outro principal.
- `tests/db/documents.test.ts`: migrations reais no PGlite, dois tenants, referência a arquivo de outro tenant/dono, viewer, revogação de capabilities, propriedade exclusiva, saída insuficiente recusada, aprovação humana e deduplicação por conteúdo. Não substitui concorrência entre conexões independentes de PostgreSQL/PostgREST.
- `tests/message-markdown.test.tsx`: elementos suportados, caracteres literais, prefixos incompletos e tentativas de HTML/XSS/URLs executáveis.
- `tests/browser/documents.test.mjs`: uploads PDF/imagem pela API real, cartão, aprovação explícita, recarga, streaming, histórico e ausência de overflow no celular. Somente interpretação/geração de texto são simuladas; não chama modelo externo.

Evidências: `.tmp/documents-{tests,db,typecheck,lint,build,browser}.log` e `.tmp/documents-browser/{desktop,mobile}.png`. Rodar as suítes pelos scripts de `package.json`; E2E usa `PHASE0_BASE_URL` e, opcionalmente, `PLAYWRIGHT_CHROMIUM_EXECUTABLE`.

Resultados locais: **283 testes de aplicação/UI aprovados**, **36 testes de banco aprovados**, **3 cenários de navegador aprovados** (documentos/Markdown, Coordinator e segurança de sessão). Typecheck e build aprovados. Lint sem erros, com somente o aviso preexistente do reset local usando `window.location.assign`. A validação de OCR utilizou arquivos sintéticos reais; não envolveu modelo de IA ou integração financeira externa.

Antes de produção: testar Storage privado, Auth/PostgREST reais, disputas entre chat/worker em conexões independentes, OCR com boletos representativos, capacidade/tempo/memória do servidor e idioma pré-carregado. Limites assíncronos não substituem isolamento de processo contra PDFs hostis; avaliar execução isolada conforme escala. Definir retenção/remoção dos arquivos financeiros. Fase 2 não iniciada.
