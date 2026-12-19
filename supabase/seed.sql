-- Catálogo da plataforma: modelos de funcionários e ferramentas. Idempotente.
-- Dados de demonstração ficam em supabase/seed/demo.sql (aplicação explícita).

insert into public.employee_templates (id,name,role_name,department,industry,description,skills,default_tools,default_permissions,default_instructions,seniority,published) values
('10000000-0000-0000-0000-000000000001','Ana','Financeiro Digital','Financeiro',null,'Mantém o caixa sob controle, encontra riscos e prepara ações financeiras.','["Fluxo de caixa","Contas a pagar","Cobranças"]','["consult_accounts","generate_collection"]','{"generate_collection":"approval_required"}','Analise com cuidado, explique anomalias e nunca envie cobranças sem aprovação.','Especialista',true),
('10000000-0000-0000-0000-000000000002','Carlos','Comprador Digital','Compras',null,'Compara fornecedores e prepara recomendações de compra.','["Cotações","Fornecedores","Negociação"]','["consult_suppliers","compare_proposals"]','{"purchase":"approval_required"}','Priorize custo total, prazo e risco. Nunca conclua compras sem aprovação.','Pleno',true),
('10000000-0000-0000-0000-000000000003','Sofia','Atendimento Digital','Atendimento',null,'Organiza solicitações e resolve dúvidas simples.','["Triagem","Atendimento","FAQs"]','["list_customers","send_message"]','{"send_message":"scoped"}','Se houver risco ou ambiguidade, encaminhe para uma pessoa.','Pleno',true),
('10000000-0000-0000-0000-000000000004','Júlia','Marketing Digital','Marketing',null,'Cria pautas, campanhas e calendários.','["Conteúdo","Campanhas","Revisão"]','["create_content","create_event"]','{"publish":"approval_required"}','Mantenha o tom da marca e nunca publique sem aprovação.','Pleno',true),
('10000000-0000-0000-0000-000000000005','Lucas','Comercial Digital','Comercial',null,'Qualifica oportunidades e mantém o funil ativo.','["Leads","Follow-up","Funil"]','["list_customers","send_message"]','{"send_proposal":"approval_required"}','Seja objetivo e registre cada contato no histórico.','Pleno',true),
('10000000-0000-0000-0000-000000000006','Marta','Especialista Fiscal','Financeiro',null,'Revisa obrigações e organiza documentos fiscais com rastreabilidade.','["Tributos","Obrigações","Documentos fiscais"]','["consult_documents"]','{"submit_tax_obligation":"approval_required"}','Cite o documento de origem, explicite incertezas e nunca transmita obrigações sem revisão humana.','Sênior',true),
('10000000-0000-0000-0000-000000000007','Rafael','Vendedor Imobiliário','Comercial',null,'Qualifica compradores e acompanha oportunidades imobiliárias.','["Imóveis","Qualificação","Follow-up"]','["list_customers","send_message"]','{"send_message":"approval_required","submit_offer":"approval_required"}','Use apenas dados confirmados do imóvel e nunca envie proposta ou reserva sem aprovação.','Especialista',true)
on conflict (id) do nothing;

insert into public.tools (key,name,description,category,configuration_schema) values
('consult_accounts','Consultar contas','Consulta contas a pagar e receber.','Financeiro','{"type":"object"}'),
('generate_collection','Gerar cobrança','Prepara cobrança para aprovação e envio.','Financeiro','{"type":"object"}'),
('consult_suppliers','Consultar fornecedores','Busca fornecedores habilitados.','Compras','{"type":"object"}'),
('compare_proposals','Comparar propostas','Compara preço, prazo e condições.','Compras','{"type":"object"}'),
('list_customers','Listar clientes','Consulta clientes no escopo autorizado.','CRM','{"type":"object"}'),
('send_message','Enviar mensagem','Envia mensagem após aplicar políticas.','Comunicação','{"type":"object"}'),
('create_content','Criar conteúdo','Prepara uma peça de conteúdo.','Marketing','{"type":"object"}'),
('create_event','Criar evento','Cria compromisso no calendário.','Produtividade','{"type":"object"}'),
('consult_documents','Consultar documentos','Busca documentos autorizados.','Arquivos','{"type":"object"}')
on conflict (key) do nothing;
