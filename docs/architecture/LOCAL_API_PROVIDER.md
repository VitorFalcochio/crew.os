# Provedor por API no desenvolvimento local

Em `/configuracoes?tab=provedor`, a seção **Provedor por API** permite escolher **OpenAI** ou **NVIDIA / Nemotron**. Informe a chave do serviço e o identificador de modelo, use **Testar conexão** e **Salvar provedor**. O mesmo modelo será usado nas rotas de conversa, interpretação e planejamento das próximas requisições; não é necessário editar `.env.local` nem reiniciar para trocar esta configuração. Campos de chave vazios mantêm a chave atual somente quando o provedor é o mesmo; nunca encaminham a chave do outro serviço.

Para OpenAI, o teste consulta metadados pelo [endpoint oficial de consulta de modelo](https://developers.openai.com/api/reference/resources/models/methods/retrieve). Para NVIDIA, consulta `/v1/models`, catálogo público: encontrar um modelo **não comprova autenticação, quota ou direito de inferência**. Nenhum teste de conexão gera resposta; após salvar, envie uma mensagem para validar a chave e a geração. Os testes automatizados utilizam fixtures, sem credenciais reais. Apenas o catálogo público NVIDIA foi consultado sem chave para conferir o modelo sugerido.

## NVIDIA / Nemotron

Selecione NVIDIA / Nemotron, use uma chave NVIDIA API Catalog (`nvapi-…`) e o identificador completo, por exemplo `nvidia/nemotron-3.5-super-vl-120b-a12b`, sugerido na tela e editável. A confirmação do usuário foi NVIDIA, sem OpenRouter. O contrato segue a [API oficial NVIDIA de Chat Completions](https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3_5-super-vl-120b-a12b-infer), com texto, JSON Schema, mensagens de ferramentas e SSE. O adapter usa o modo documentado `reasoning_effort: none`, para que o orçamento curto de interpretação não seja consumido por raciocínio intermediário.

`NvidiaChatProvider` implementa `AIProvider`, preservando o engine e Runtime existentes. Reconstitui argumentos fragmentados de ferramentas, valida todas as chamadas antes de liberá-las e só emite chamadas após encerramento completo. Streams truncados/interrompidos não liberam ferramentas incompletas. A autorização de ferramentas permanece no servidor. `reasoning_content` não aparece como fala do funcionário. Erros HTTP não repassam corpos com dados sensíveis; deadline e cancelamento são propagados; redirects são bloqueados. Resposta assíncrona HTTP 202 não é tratada como conclusão.

Destino fixo: `https://integrate.api.nvidia.com/v1/chat/completions`. Sem URLs de proxy arbitrárias nem fallback automático para outra empresa. Geração de imagem não é anunciada para NVIDIA/Nemotron. Configuração via servidor também aceita `AI_PROVIDER=nvidia`, `NVIDIA_API_KEY`, `NVIDIA_MODEL` e overrides `NVIDIA_MODEL_CHAT/FAST/STANDARD/COMPLEX`, sem reutilizar os modelos OpenAI.

## Escopo e proteção

- Disponível somente em `next dev`, sem Supabase e com `AFTERME_ACCESS_PASSWORD` configurada. A API exige cookie de acesso local válido; mutations exigem Origin correspondente e validação de entrada. Teste/salvamento têm limite de frequência.
- Conexão fixa com a API oficial do provedor selecionado, sem URL arbitrária ou redirecionamento de credenciais. O novo adapter NVIDIA não adiciona SDK nem altera o Runtime ou suas permissões.
- Chave criptografada pelo `CredentialVault` existente em `.crewos-data/ai-provider.json`, com chave de armazenamento local separada em `ai-provider.key`. Diretório ignorado pelo Git; arquivos criados com permissões restritas quando suportadas pelo sistema. A proteção não substitui segurança da conta/máquina que pode ler ambos os arquivos.
- Chave nunca é devolvida por GET, incluída em mensagens de erro, persistida no navegador ou exposta em variável pública. O campo password é esvaziado após salvar/trocar provedor. O status **Chave configurada** não significa que o provedor já foi testado. Há uma configuração ativa por ambiente; trocar o provedor e salvar substitui esse registro.
- Configuração pertence ao ambiente local de desenvolvimento, não à conta local do navegador. Não reutilizar esse armazenamento para tenants. Em produção ou Supabase conectado, a edição é bloqueada e as variáveis de ambiente existentes continuam a definir o provider. Credenciais por organização exigem implementação própria com escopo e políticas adequados.
- **Remover configuração local** apaga somente o registro de configuração. Variáveis do servidor, se existentes, voltam a ser utilizadas; o arquivo local de proteção permanece. Não modifica `.env.local`, integrações, dados financeiros ou conversas.
- Suites Node ignoram a configuração persistida do desenvolvedor para não consumir sua chave. Testes de armazenamento usam diretórios temporários isolados.

## Verificações

- `npm test`: **261 testes aprovados**, incluindo armazenamento criptografado, validação, destinos fixos, autorização/Origin, não exposição, não reutilização cruzada de credenciais, NVIDIA JSON Schema/streaming/tools e integração com o motor real (HTTP falso, ferramenta executada realmente).
- `npm run test:e2e:provider`: aprovado em `next dev` com configurações sintéticas OpenAI e NVIDIA; trocar/salvar, ativar capabilities, recarregar sem expor chave, remover e capturas desktop/mobile. O teste recusa sobrescrever configuração local já existente e remove a própria fixture ao terminar.
- Typecheck e build aprovados. Lint sem erros, com aviso preexistente no reset local do MVP.
- Nenhuma migration foi criada ou aplicada para esta opção; NVIDIA foi adicionada a pedido do usuário, sem execução de efeitos externos ou novas permissões.

Logs iniciais em `.tmp/api-provider-*.log` e atualização NVIDIA em `.tmp/nvidia-*.log`; capturas em `.tmp/api-provider-browser/`. O teste de conexão externa usa fetch falso na suíte; sua consulta real na aplicação ocorre quando o usuário escolhe **Testar conexão**. Não executar o E2E de configuração enquanto estiver usando uma chave real neste ambiente.
