import { SOLUTION_LINKS } from "./solution-links";

interface CopyItem { title: string; text: string }
export interface SolutionContent {
  slug: string;
  label: string;
  employeeId: string;
  brainKey: string;
  seoTitle: string;
  description: string;
  headline: string;
  emphasis: string;
  intro: string;
  employeeIntro: string;
  pains: CopyItem[];
  help: (CopyItem & { skillId: string })[];
  requests: string[];
  benefits: CopyItem[];
  limits: string;
  demo: { request: string; activity: string; answer: string; title: string; columns: string[]; rows: string[][]; file: string; note: string };
}

type Content = Omit<SolutionContent, "slug" | "label" | "employeeId" | "brainKey">;
const CONTENT: Record<(typeof SOLUTION_LINKS)[number]["slug"], Content> = {
  "gestao-financeira": {
    seoTitle: "Gestão financeira com a Ana",
    description: "Organize contas, consulte despesas e acompanhe o caixa com a Ana, funcionária digital da Afterme. Conheça as funções em validação e peça acesso antecipado.",
    headline: "Contas espalhadas.", emphasis: "Decisões sem clareza do caixa.",
    intro: "Boletos no e-mail, recebimentos na planilha e vencimentos na cabeça. Reúna o que precisa conferir em uma conversa com a Ana.",
    employeeIntro: "A Ana cuida da organização financeira: consulta os dados cadastrados, calcula os totais e prepara relatórios para apoiar suas decisões.",
    pains: [
      { title: "Vencimentos em lugares diferentes", text: "Aluguel, fornecedores e contas recorrentes chegam em formatos diferentes e dificultam a conferência da semana." },
      { title: "Entradas e saídas sem uma visão conjunta", text: "Uma venda a prazo não significa dinheiro disponível hoje. É preciso olhar também o que vence antes do recebimento." },
      { title: "Despesas difíceis de explicar", text: "Sem organizar os lançamentos por categoria, entender onde o dinheiro foi gasto vira uma conferência manual." },
    ],
    help: [
      { skillId: "ana-fluxo-caixa", title: "Enxergue o caixa previsto", text: "Compare entradas e saídas cadastradas em diferentes períodos. Sem saldo informado, a Ana sinaliza essa ausência." },
      { skillId: "ana-despesas", title: "Confira as despesas", text: "Consulte gastos por categoria, com valores pagos e em aberto calculados sobre os registros disponíveis." },
      { skillId: "ana-relatorio", title: "Leve os dados para a decisão", text: "Peça um relatório financeiro em PDF e Excel para conferir e compartilhar com sua equipe." },
    ],
    requests: ["Ana, analise o fluxo de caixa dos próximos 30 dias com os dados cadastrados.", "Quais despesas estão em aberto por categoria?", "Gere um relatório financeiro em PDF e Excel para eu conferir."],
    benefits: [
      { title: "Prioridades mais claras", text: "Veja os compromissos próximos antes de decidir como usar os recursos da empresa." },
      { title: "Uma base para conversar", text: "Use os mesmos números ao alinhar o financeiro com sócios e responsáveis pela operação." },
      { title: "Conferência com contexto", text: "Tenha dados, origem e arquivos na conversa em que pediu a análise." },
    ],
    limits: "A análise depende dos dados cadastrados ou sincronizados. A Ana não executa pagamentos. Cobranças por e-mail exigem conexão disponível, configuração e aprovação; integrações estão em validação.",
    demo: { request: "Ana, mostre as despesas em aberto por categoria.", activity: "Consultando os lançamentos e agrupando as despesas", answer: "Neste exemplo, há R$ 3.450,00 em aberto nos lançamentos informados. Separei por categoria para você conferir.", title: "Despesas em aberto", columns: ["Categoria", "Em aberto"], rows: [["Fornecedores", "R$ 2.100,00"], ["Aluguel", "R$ 1.000,00"], ["Serviços", "R$ 350,00"]], file: "Despesas por categoria.xlsx", note: "Valores fictícios. A análise real usa somente os dados disponíveis da sua empresa." },
  },
  "compras-e-fornecedores": {
    seoTitle: "Compras e fornecedores com o Carlos",
    description: "Compare propostas de fornecedores por preço, frete e prazo com o Carlos, da Afterme. Veja uma demonstração e conheça o acesso antecipado.",
    headline: "O menor preço nem sempre", emphasis: "é a melhor compra.",
    intro: "Propostas chegam por mensagem, PDF e e-mail. O Carlos ajuda a organizar o que você recebeu para comparar custo total, prazo e condições antes de decidir.",
    employeeIntro: "O Carlos é o funcionário digital de compras. Ele coloca propostas lado a lado e aponta dados ausentes, sem escolher ou fechar um pedido por você.",
    pains: [
      { title: "Propostas que não se comparam", text: "Um fornecedor inclui frete; outro cobra à parte. Quantidade, prazo e condição de pagamento também mudam a decisão." },
      { title: "Compras com urgência", text: "Material para uma obra ou insumo para a operação precisa chegar na data certa, além de caber no orçamento." },
      { title: "Condições perdidas nas mensagens", text: "Reconstruir o que cada fornecedor ofereceu toma tempo quando as informações não estão organizadas." },
    ],
    help: [
      { skillId: "carlos-cotacoes", title: "Compare pelo custo total", text: "Informe as propostas e receba uma tabela com preço, frete, prazo e condição de pagamento, além da planilha." },
      { skillId: "carlos-cotacoes", title: "Identifique o que falta", text: "Frete ou prazo não informado aparece como uma pendência de conferência, sem inventar condições." },
      { skillId: "carlos-pedir-cotacao", title: "Prepare o pedido de cotação", text: "Com o e-mail configurado, prepare uma mensagem ao fornecedor para revisar antes de autorizar o envio." },
    ],
    requests: ["Carlos, compare estas propostas de 100 sacos de cimento, incluindo frete e prazo.", "Mostre quais fornecedores não informaram o frete.", "Prepare um pedido de cotação de embalagens para eu revisar antes do envio."],
    benefits: [
      { title: "Critérios visíveis", text: "Avalie custo e prazo na mesma comparação, com as condições que você recebeu." },
      { title: "Conferência mais organizada", text: "Guarde a comparação em uma planilha para discutir a compra com a equipe." },
      { title: "Decisão sob seu controle", text: "Você decide o fornecedor e revisa qualquer comunicação externa." },
    ],
    limits: "A comparação usa propostas informadas por você. Pedir cotação por e-mail depende da conexão e aprovação. Emissão e acompanhamento de pedidos no ERP ainda estão planejados.",
    demo: { request: "Carlos, compare as duas propostas de cimento que informei.", activity: "Comparando preço, frete e prazo", answer: "A proposta B tem o menor custo total neste exemplo. A proposta A oferece o menor prazo. A escolha continua com você.", title: "Comparação de cotações", columns: ["Fornecedor", "Preço", "Frete", "Total", "Prazo"], rows: [["Fornecedor A", "R$ 3.000,00", "R$ 180,00", "R$ 3.180,00", "2 dias"], ["Fornecedor B", "R$ 2.900,00", "R$ 200,00", "R$ 3.100,00", "5 dias"]], file: "Comparação de cotações.xlsx", note: "Propostas fictícias. Nenhum fornecedor foi contatado e nenhum pedido foi realizado." },
  },
  "atendimento-ao-cliente": {
    seoTitle: "Atendimento ao cliente com a Sofia",
    description: "Organize solicitações e prepare respostas aos clientes com a Sofia, da Afterme. Conheça os limites, exemplos de uso e o acesso antecipado.",
    headline: "Cada mensagem tem um cliente", emphasis: "esperando uma resposta.",
    intro: "Dúvidas de entrega, pedidos de orçamento e reclamações se misturam. A Sofia ajuda a organizar as mensagens que você compartilha e a preparar respostas com contexto.",
    employeeIntro: "A Sofia atua no atendimento. Com a IA configurada, classifica solicitações e redige respostas a partir das mensagens e orientações que você informa.",
    pains: [
      { title: "Urgências misturadas às dúvidas", text: "Uma reclamação sobre um pedido em atraso pode ficar no meio de perguntas sobre horários e formas de pagamento." },
      { title: "Respostas sem contexto", text: "Quem atende precisa saber o que foi combinado para não prometer um prazo ou uma condição incorreta." },
      { title: "Mensagens sem encaminhamento", text: "Sem organizar o assunto e o próximo passo, fica difícil saber quem precisa resolver cada solicitação." },
    ],
    help: [
      { skillId: "sofia-organizar", title: "Organize o que chegou", text: "Cole as solicitações para classificá-las por assunto e urgência, com o motivo e uma planilha para conferência." },
      { skillId: "sofia-responder", title: "Prepare respostas com orientação", text: "Informe o que pode ser dito. A Sofia prepara um texto sem criar prazos, valores ou soluções que você não autorizou." },
      { skillId: "sofia-responder", title: "Revise antes de enviar", text: "O texto pode ser entregue na conversa. O envio por e-mail depende da conexão disponível e da sua aprovação." },
    ],
    requests: ["Sofia, organize estas mensagens por assunto e urgência e explique os critérios.", "Escreva uma resposta informando que vamos conferir o pedido, sem prometer prazo.", "Transforme estas solicitações em uma planilha com o próximo passo sugerido."],
    benefits: [
      { title: "Triagem mais clara", text: "Diferencie o que precisa de atenção do que pode seguir o fluxo normal de atendimento." },
      { title: "Comunicação alinhada", text: "Prepare respostas com as orientações e o tom que você definiu." },
      { title: "Próximos passos explícitos", text: "Leve uma lista organizada para quem vai resolver as solicitações." },
    ],
    limits: "Essas habilidades exigem IA configurada e mensagens fornecidas no chat. A leitura automática da caixa de atendimento está planejada. A integração com WhatsApp ainda não está disponível.",
    demo: { request: "Sofia, organize estas mensagens que colei na conversa.", activity: "Classificando as solicitações informadas", answer: "A solicitação sobre entrega precisa de conferência do pedido. A dúvida sobre horário pode seguir para uma resposta informativa.", title: "Triagem de solicitações", columns: ["Solicitação", "Assunto", "Próximo passo"], rows: [["Pedido não recebido", "Entrega", "Conferir pedido com a operação"], ["Horário da loja", "Informação", "Responder com o horário informado"]], file: "Solicitações de atendimento.xlsx", note: "Mensagens fictícias. Demonstração da organização de textos fornecidos no chat, sem leitura de WhatsApp." },
  },
  marketing: {
    seoTitle: "Marketing com a Júlia",
    description: "Planeje campanhas e conteúdos com a Júlia, funcionária digital de marketing da Afterme. Veja exemplos e participe do acesso antecipado.",
    headline: "A semana começa.", emphasis: "O conteúdo ainda não tem plano.",
    intro: "Entre cuidar da operação e atender clientes, o marketing acaba ficando para depois. A Júlia ajuda a transformar objetivos e ofertas em um plano para sua revisão.",
    employeeIntro: "A Júlia organiza campanhas, mensagens e calendários de conteúdo com IA. Ela parte do seu público, da sua oferta e dos limites que você definir.",
    pains: [
      { title: "Publicações decididas na hora", text: "Sem uma pauta, cada publicação começa do zero e pode perder a ligação com a oferta da empresa." },
      { title: "Campanhas sem um direcionamento", text: "Objetivo, público, canais e período precisam conversar entre si antes de produzir as peças." },
      { title: "Ideias que não viram calendário", text: "Uma lista de temas ajuda pouco quando ninguém sabe o formato, a mensagem e a data de cada conteúdo." },
    ],
    help: [
      { skillId: "julia-campanha", title: "Estruture sua campanha", text: "Receba um documento com conceito, mensagens por canal e cronograma a partir do briefing informado." },
      { skillId: "julia-conteudo", title: "Planeje os conteúdos", text: "Monte um calendário em Excel com datas, canais, formatos, temas e chamadas para revisar com sua equipe." },
      { skillId: "julia-imagem", title: "Prepare uma imagem original", text: "A geração de imagem depende de configuração específica. A arte precisa ser revisada antes de qualquer uso." },
    ],
    requests: ["Júlia, planeje quatro semanas de conteúdo para uma loja de materiais de construção.", "Crie uma campanha para divulgar nosso serviço de instalação, com o público e a verba que informei.", "Organize estas ideias em um calendário com canal, formato e chamada."],
    benefits: [
      { title: "Objetivo antes da peça", text: "Alinhe a comunicação ao que sua empresa precisa divulgar." },
      { title: "Planejamento compartilhável", text: "Leve o documento e a planilha para quem vai revisar e produzir." },
      { title: "Mais contexto na criação", text: "Parta da sua oferta e do seu público, com hipóteses identificadas para conferência." },
    ],
    limits: "Planejamento e conteúdo exigem IA configurada. Imagens exigem também um modelo de imagem. Publicação e agendamento nas redes sociais ainda estão planejados. A Afterme não garante alcance, vendas ou retorno de campanha.",
    demo: { request: "Júlia, organize uma semana de conteúdo sobre nosso serviço de instalação.", activity: "Organizando temas, formatos e chamadas", answer: "Preparei uma pauta ilustrativa para revisão. Confirme os detalhes do serviço antes de produzir e publicar.", title: "Calendário de conteúdo", columns: ["Dia", "Canal", "Formato", "Tema"], rows: [["Segunda", "Instagram", "Carrossel", "Como funciona a instalação"], ["Quarta", "Instagram", "Vídeo", "Dúvidas antes de contratar o serviço"], ["Sexta", "LinkedIn", "Texto", "Como solicitar um orçamento"]], file: "Calendário de conteúdo.xlsx", note: "Pauta fictícia. Nenhum conteúdo foi publicado, agendado ou enviado a uma rede social." },
  },
  "comercial-e-vendas": {
    seoTitle: "Comercial e vendas com o Lucas",
    description: "Organize oportunidades, identifique contatos parados e prepare a retomada comercial com o Lucas, da Afterme. Conheça o acesso antecipado.",
    headline: "O orçamento foi enviado.", emphasis: "E a conversa ficou parada?",
    intro: "Propostas abertas, contatos sem retorno e informações espalhadas dificultam o acompanhamento comercial. O Lucas ajuda a organizar os negócios que você informar.",
    employeeIntro: "O Lucas é o funcionário digital do comercial. Organiza oportunidades e apoia a qualificação e a preparação de follow-ups, sem negociar condições por conta própria.",
    pains: [
      { title: "Oportunidades sem próximo contato", text: "Depois de enviar o orçamento, fica fácil perder de vista quais conversas precisam de retomada." },
      { title: "Informações incompletas", text: "Necessidade, verba, momento e responsável pela decisão nem sempre estão claros na primeira conversa." },
      { title: "Funil espalhado", text: "Planilhas e anotações separadas dificultam uma leitura conjunta das etapas e dos valores em aberto." },
    ],
    help: [
      { skillId: "lucas-oportunidades", title: "Organize o funil informado", text: "Reúna etapa, valor e último contato das oportunidades e receba uma planilha com os negócios que pedem atenção." },
      { skillId: "lucas-qualificar", title: "Veja o que falta perguntar", text: "Com IA configurada, avalie as informações do contato sem completar o que ainda é desconhecido." },
      { skillId: "lucas-followup", title: "Prepare a retomada", text: "Escreva um follow-up com contexto para revisar. O envio exige IA, conexão de e-mail e aprovação." },
    ],
    requests: ["Lucas, organize estas oportunidades e mostre quais estão há mais de uma semana sem contato.", "Com o que já sabemos deste cliente, o que falta perguntar antes de montar a proposta?", "Prepare uma retomada deste orçamento sem oferecer desconto nem criar urgência falsa."],
    benefits: [
      { title: "Acompanhamento visível", text: "Encontre os contatos que precisam de atenção em uma lista organizada." },
      { title: "Conversa mais preparada", text: "Identifique lacunas antes de fazer promessas ou apresentar uma proposta." },
      { title: "Histórico para a equipe", text: "Compartilhe as oportunidades informadas em uma planilha para conferência." },
    ],
    limits: "O acompanhamento usa os dados fornecidos no chat. Qualificação e redação de follow-up exigem IA; envio depende também de e-mail e aprovação. A atualização automática de CRM está planejada. Não há garantia de conversão ou vendas.",
    demo: { request: "Lucas, organize estas oportunidades e destaque os contatos parados.", activity: "Conferindo etapas e datas de último contato", answer: "A proposta da Empresa A está há 12 dias sem contato no exemplo. A Empresa B teve contato recente. Separei as duas para conferência.", title: "Oportunidades informadas", columns: ["Empresa", "Etapa", "Sem contato", "Próximo passo"], rows: [["Empresa A", "Proposta", "12 dias", "Retomar contato"], ["Empresa B", "Qualificado", "2 dias", "Em dia"]], file: "Oportunidades comerciais.xlsx", note: "Empresas e períodos fictícios. Nenhum CRM foi acessado e nenhuma mensagem foi enviada." },
  },
  "gestao-fiscal": {
    seoTitle: "Gestão fiscal com a Marta",
    description: "Organize documentos processados e obrigações informadas com a Marta, da Afterme. Apoio à conferência fiscal, com limites claros e acesso antecipado.",
    headline: "Documento faltando.", emphasis: "Prazo chegando.",
    intro: "Notas, comprovantes e listas de obrigações precisam chegar organizados a quem cuida da contabilidade. A Marta ajuda a preparar essa conferência.",
    employeeIntro: "A Marta atua na organização fiscal: reúne os documentos já processados, aponta campos ausentes e ordena as obrigações que você informar.",
    pains: [
      { title: "Documentos incompletos", text: "Número, CNPJ, emissão e valor precisam estar legíveis para a equipe conferir os registros." },
      { title: "Prazos sem uma lista conjunta", text: "Quando obrigações e responsáveis ficam em mensagens separadas, fica mais difícil acompanhar a preparação." },
      { title: "Retrabalho com a contabilidade", text: "Arquivos sem identificação e informações faltantes exigem novas perguntas antes da conferência." },
    ],
    help: [
      { skillId: "marta-documentos", title: "Organize documentos processados", text: "Receba uma planilha com tipo, identificação e campos ausentes dos documentos já registrados." },
      { skillId: "marta-documentos", title: "Separe o que pede conferência", text: "Veja os registros com informação incompleta ou possível duplicidade para revisão humana." },
      { skillId: "marta-obrigacoes", title: "Ordene os prazos informados", text: "Liste obrigação, vencimento e responsável. A Marta organiza a sequência sem inventar o calendário fiscal da empresa." },
    ],
    requests: ["Marta, organize os documentos processados e mostre quais estão com campos faltando.", "Gere uma planilha para eu conferir os documentos com a contabilidade.", "Ordene estas obrigações pelos vencimentos que informei e mantenha os responsáveis."],
    benefits: [
      { title: "Pendências identificadas", text: "Veja o que precisa de revisão antes de encaminhar os registros." },
      { title: "Prazos organizados", text: "Consulte a sequência das obrigações que sua empresa informou." },
      { title: "Apoio à contabilidade", text: "Prepare uma base de conferência para os profissionais responsáveis." },
    ],
    limits: "A organização não substitui a conferência do contador nem determina quais tributos ou obrigações se aplicam à empresa. Transmissão fiscal e integrações com portais ainda estão planejadas; nenhum documento é enviado ao Fisco.",
    demo: { request: "Marta, mostre quais documentos processados precisam de conferência.", activity: "Conferindo os campos dos documentos registrados", answer: "O documento B está sem CNPJ e número no exemplo. Separei os campos ausentes para revisão, sem validar o tratamento tributário.", title: "Conferência documental", columns: ["Documento", "Situação", "Conferir"], rows: [["Documento A", "Campos preenchidos", "Revisão contábil"], ["Documento B", "Informação incompleta", "CNPJ e número"]], file: "Documentos para conferência.xlsx", note: "Documentos fictícios. Não representa validação tributária, cálculo de impostos ou transmissão fiscal." },
  },
};

export const SOLUTIONS: SolutionContent[] = SOLUTION_LINKS.map((link) => ({ ...link, ...CONTENT[link.slug] }));
export const findSolution = (slug: string) => SOLUTIONS.find((solution) => solution.slug === slug);
