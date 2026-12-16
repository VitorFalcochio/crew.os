"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bell, BookOpen, Bot, Briefcase, CalendarClock, Check, CheckCircle2, ClipboardCheck, FileText, Headphones, Inbox,
  LayoutDashboard, LineChart, Mail, Moon, Plus, Search, Settings, ShoppingCart, Sun, Users, Wallet,
} from "lucide-react";
import {
  Avatar, Badge, Breadcrumbs, Button, Card, CardBody, CardFooter, CardHeader, Checkbox, EmptyState, Field, IconButton, Input,
  Logo, AftermeMark, Modal, Select, SideNav, SiteHeader, StatusBadge, Table, TableBody, TableCell, TableEmpty, TableHead,
  TableHeaderCell, TableRow, Tabs, Textarea, ThemeRoot, buttonClassName, tokenGroups, type AftermeTheme, type SortDirection,
} from "@/design-system";
import { radiusScale, shadowScale, spaceScale, typeScale } from "@/design-system/tokens";
import styles from "./showcase.module.css";

const SECTIONS = [
  ["marca", "Marca"], ["cores", "Cores"], ["tipografia", "Tipografia"], ["espacamento", "Espaço, bordas e sombras"],
  ["botoes", "Botões"], ["campos", "Campos"], ["cards", "Cards"], ["tabelas", "Tabelas"], ["badges", "Badges"],
  ["modais", "Modais"], ["navegacao", "Navegação"], ["composicoes", "Composições"],
] as const;

/* Catálogo real (supabase/seed.sql). Sem métricas: o produto não deve exibir números inventados. */
const EMPLOYEES = [
  { name: "Ana", role: "Financeiro Digital", department: "Financeiro", skills: ["Fluxo de caixa", "Contas a pagar", "Cobranças"] },
  { name: "Carlos", role: "Comprador Digital", department: "Compras", skills: ["Cotações", "Fornecedores", "Negociação"] },
  { name: "Sofia", role: "Atendimento Digital", department: "Atendimento", skills: ["Triagem", "Atendimento", "FAQs"] },
  { name: "Júlia", role: "Marketing Digital", department: "Marketing", skills: ["Conteúdo", "Campanhas"] },
  { name: "Lucas", role: "Comercial Digital", department: "Comercial", skills: ["Leads", "Follow-up"] },
];

/* Linhas ILUSTRATIVAS para demonstrar a tabela. Identificadas como exemplo na própria tabela. */
const SAMPLE_ROWS = [
  { id: "EX-001", customer: "Cliente Exemplo A", due: "2026-12-05", amount: 1250.5, status: "aguardando_aprovacao" },
  { id: "EX-002", customer: "Cliente Exemplo B", due: "2026-12-12", amount: 380, status: "concluida" },
  { id: "EX-003", customer: "Cliente Exemplo C", due: "2026-12-20", amount: 9420.9, status: "executando" },
  { id: "EX-004", customer: "Cliente Exemplo D", due: "2026-11-28", amount: 615.25, status: "falhou" },
];

const brl = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
const date = (iso: string) => new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: "UTC" }).format(new Date(iso));

const NAV_SECTIONS = [
  { items: [
    { href: "/central", label: "Central", icon: <LayoutDashboard /> },
    { href: "/workspace", label: "Workspace", icon: <Inbox /> },
    { href: "/diretor", label: "Diretor", icon: <LineChart /> },
  ] },
  { label: "Equipe", items: [
    { href: "/equipe", label: "Minha equipe", icon: <Users /> },
    { href: "/financeiro", label: "Financeiro", icon: <Wallet /> },
    { href: "/compras", label: "Compras", icon: <ShoppingCart /> },
    { href: "/atendimento", label: "Atendimento", icon: <Headphones /> },
    { href: "/comercial", label: "Comercial", icon: <Briefcase /> },
  ] },
  { label: "Operação", items: [
    { href: "/delegacoes", label: "Delegações", icon: <ClipboardCheck /> },
    { href: "/rotinas", label: "Rotinas", icon: <CalendarClock /> },
    { href: "/aprovacoes", label: "Aprovações", icon: <CheckCircle2 /> },
    { href: "/atividades", label: "Atividades", icon: <FileText /> },
  ] },
];

function useTokenValues(root: React.RefObject<HTMLDivElement | null>, names: string[], theme: AftermeTheme) {
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    // Lê depois do commit do tema: os valores vêm do CSS (fonte única), nunca duplicados em JS.
    const frame = requestAnimationFrame(() => {
      if (!root.current) return;
      const style = getComputedStyle(root.current);
      setValues(Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name).trim()])));
    });
    return () => cancelAnimationFrame(frame);
  }, [root, names, theme]);
  return values;
}

const ALL_TOKEN_NAMES = [
  ...tokenGroups.flatMap((group) => group.tokens.map((token) => token.name)),
  ...typeScale.flatMap((row) => [`--am-text-${row.token}`, `--am-leading-${row.token}`]),
  ...spaceScale.map((step) => `--am-space-${step}`),
  ...radiusScale.map((step) => `--am-radius-${step}`),
];

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section id={id} className={styles.section} aria-labelledby={`${id}-title`}>
      <div className={styles.sectionHead}>
        <h2 id={`${id}-title`} className="am-heading-2">{title}</h2>
        {description && <p className="am-body-lg">{description}</p>}
      </div>
      {children}
    </section>
  );
}

export function DesignSystemShowcase() {
  const [theme, setTheme] = useState<AftermeTheme>("light");
  const [modal, setModal] = useState<null | "confirm" | "form" | "danger">(null);
  const [sort, setSort] = useState<SortDirection>("none");
  const [saving, setSaving] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const values = useTokenValues(root, ALL_TOKEN_NAMES, theme);

  const rows = [...SAMPLE_ROWS].sort((a, b) => sort === "none" ? 0 : sort === "ascending" ? a.amount - b.amount : b.amount - a.amount);
  const cycleSort = () => setSort((value) => value === "none" ? "descending" : value === "descending" ? "ascending" : "none");

  return (
    <ThemeRoot ref={root} theme={theme} className={styles.page}>
      <header className={styles.topbar}>
        <div className={styles.topbarLeft}>
          <Logo />
          <Badge tone="neutral" variant="outline">Design System · v0.1</Badge>
        </div>
        <div className={styles.topbarRight}>
          <span className={styles.devNote}>Somente em desenvolvimento · dados de exemplo</span>
          <Button variant="secondary" size="sm" leadingIcon={theme === "light" ? <Moon /> : <Sun />} onClick={() => setTheme(theme === "light" ? "dark" : "light")}>
            {theme === "light" ? "Tema escuro" : "Tema claro"}
          </Button>
        </div>
      </header>

      <div className={styles.layout}>
        <nav className={styles.toc} aria-label="Seções do design system">
          <p className={`${styles.tocLabel} am-overline`}>Fundamentos e componentes</p>
          {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
        </nav>

        <main>
          <div className={styles.intro}>
            <p className="am-overline">Afterme · Fundação visual</p>
            <h1 className={`${styles.introTitle} am-display`}>O trabalho continua.</h1>
            <p className={`${styles.introLead} am-body-lg`}>
              Tokens e componentes da nova marca para o site comercial e o painel. Minimalismo premium, interface clara,
              tinta como ação principal e a cor Ember reservada para a marca. Esta página não altera nenhuma tela existente.
            </p>
          </div>

          {/* ---------------------------------------------------------------- marca */}
          <Section id="marca" title="Marca" description="Monograma e palavra provisórios. O arco do “a” continua além do círculo: o trabalho que segue depois de você. O logotipo final deve ser desenhado por um designer de marca.">
            <div className={styles.grid3}>
              <Card variant="flat"><CardBody className={styles.stack}><Logo size="lg" /><p className={styles.label}>Logotipo horizontal</p></CardBody></Card>
              <Card variant="flat"><CardBody className={styles.stack}><span style={{ color: "var(--am-text)" }}><AftermeMark size={44} title="Monograma Afterme" /></span><p className={styles.label}>Monograma (ícone do app, favicon)</p></CardBody></Card>
              <Card variant="flat" style={{ background: "var(--am-surface-inverse)", borderColor: "transparent" }}>
                <CardBody className={styles.stack}><p className="am-display" style={{ margin: 0, fontSize: 34, lineHeight: "38px", color: "var(--am-text-inverse)" }}>O trabalho <em>continua.</em></p><p className={styles.label} style={{ color: "var(--am-text-disabled)" }}>Slogan em Instrument Serif</p></CardBody>
              </Card>
            </div>
          </Section>

          {/* ---------------------------------------------------------------- cores */}
          <Section id="cores" title="Cores" description="Neutros quentes de papel e tinta formam 90% da interface. Ember é a cor da marca e aparece pouco: foco, destaques e momentos de marca. Todos os pares de texto passam de 4,5:1 (WCAG AA), verificado em teste automatizado.">
            {tokenGroups.map((group) => (
              <div key={group.id} className={styles.stack}>
                <h3 className={`${styles.subTitle} am-heading-4`}>{group.title}</h3>
                <div className={styles.swatchGrid}>
                  {group.tokens.map((token) => (
                    <div key={token.name} className={styles.swatch}>
                      <div className={styles.swatchColor} style={{ background: `var(${token.name})` }} />
                      <div className={styles.swatchMeta}>
                        <span className={styles.swatchName}>{token.name.replace("--am-", "")}</span>
                        <span className={styles.swatchValue}>{values[token.name] || "…"}</span>
                        <span className={styles.label}>{token.usage}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <h3 className={`${styles.subTitle} am-heading-4`}>Primitivos</h3>
            {(["neutral", "ember"] as const).map((ramp) => {
              const steps = ramp === "neutral" ? ["0", "50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"] : ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900"];
              return (
                <div key={ramp} className={styles.stack}>
                  <p className={styles.label}>{ramp === "neutral" ? "Neutral — papel e tinta" : "Ember — marca"}</p>
                  <div className={styles.ramp}>
                    {steps.map((step) => (
                      <div key={step} className={styles.rampStep} style={{ background: `var(--am-color-${ramp}-${step})`, color: Number(step) >= 500 ? "#fff" : "#1a1a18" }}>{step}</div>
                    ))}
                  </div>
                </div>
              );
            })}
          </Section>

          {/* ---------------------------------------------------------------- tipografia */}
          <Section id="tipografia" title="Tipografia" description="Geist na interface, Instrument Serif só em títulos de destaque do site e Geist Mono para dados técnicos. Tamanho mínimo de 12px; o produto atual chega a 5px.">
            <div className={styles.panel}>
              {typeScale.map((row) => (
                <div key={row.token} className={styles.typeRow}>
                  <div className={styles.typeMeta}>
                    <span className="am-mono" style={{ fontSize: 12 }}>text-{row.token}</span>
                    <span className={styles.label}>{values[`--am-text-${row.token}`]} / {values[`--am-leading-${row.token}`]} · {row.role}</span>
                  </div>
                  <p
                    className={`${styles.typeSample} ${row.token === "7xl" ? "am-display" : ""}`}
                    style={{
                      fontSize: `var(--am-text-${row.token})`, lineHeight: `var(--am-leading-${row.token})`,
                      fontWeight: ["5xl", "4xl", "2xl", "lg"].includes(row.token) ? 600 : 400,
                      letterSpacing: ["5xl", "4xl", "2xl"].includes(row.token) ? "var(--am-tracking-tighter)" : undefined,
                    }}
                  >{row.sample}</p>
                </div>
              ))}
              <div className={styles.typeRow}>
                <div className={styles.typeMeta}><span className="am-mono" style={{ fontSize: 12 }}>mono</span><span className={styles.label}>IDs, valores técnicos</span></div>
                <p className={`${styles.typeSample} am-mono`}>task_7f3a · R$ 1.250,50 · 2026-12-16</p>
              </div>
            </div>
          </Section>

          {/* ---------------------------------------------------------------- espaço, bordas, sombras */}
          <Section id="espacamento" title="Espaço, bordas e sombras" description="Grade de 4px. Raio padrão de 8px em controles e 12px em cards. Sombras discretas e quentes; no tema escuro a separação vem das bordas.">
            <div className={styles.grid2}>
              <div className={styles.panel}>
                {spaceScale.map((step) => (
                  <div key={step} className={styles.spaceRow}>
                    <span className="am-mono" style={{ fontSize: 12 }}>space-{step}</span>
                    <span className={styles.label}>{values[`--am-space-${step}`]}</span>
                    <span className={styles.spaceBar} style={{ width: `var(--am-space-${step})` }} />
                  </div>
                ))}
              </div>
              <div className={styles.stack}>
                <div className={`${styles.panel} ${styles.row}`} style={{ gap: 16 }}>
                  {radiusScale.map((step) => (
                    <div key={step} className={styles.stack} style={{ gap: 6, justifyItems: "center" }}>
                      <div className={styles.radiusBox} style={{ borderRadius: `var(--am-radius-${step})`, width: step === "full" ? 88 : 72, height: 72 }} />
                      <span className={styles.label}>{step} · {values[`--am-radius-${step}`] === "9999px" ? "pílula" : values[`--am-radius-${step}`]}</span>
                    </div>
                  ))}
                </div>
                <div className={styles.grid3} style={{ padding: 8 }}>
                  {shadowScale.map((step) => <div key={step} className={styles.shadowBox} style={{ boxShadow: `var(--am-shadow-${step})` }}>shadow-{step}</div>)}
                </div>
              </div>
            </div>
          </Section>

          {/* ---------------------------------------------------------------- botões */}
          <Section id="botoes" title="Botões" description="Primário em tinta para a ação principal de cada tela, apenas um por área. Marca (Ember) só em momentos de marca, como o CTA do site. Botões só com ícone exigem rótulo acessível.">
            <div className={`${styles.panel} ${styles.stack}`}>
              <div className={styles.row}>
                <Button>Delegar tarefa</Button>
                <Button variant="brand">Começar agora</Button>
                <Button variant="secondary">Ver detalhes</Button>
                <Button variant="ghost">Cancelar</Button>
                <Button variant="danger">Remover funcionário</Button>
              </div>
              <div className={styles.row}>
                <Button size="sm">Pequeno</Button>
                <Button>Médio</Button>
                <Button size="lg">Grande · 44px</Button>
              </div>
              <div className={styles.row}>
                <Button leadingIcon={<Plus />}>Nova delegação</Button>
                <Button variant="secondary" leadingIcon={<Mail />}>Conectar e-mail</Button>
                <Button loading={saving} onClick={() => { setSaving(true); setTimeout(() => setSaving(false), 1600); }}>{saving ? "Salvando…" : "Salvar (clique)"}</Button>
                <Button disabled>Desabilitado</Button>
                <a href="#botoes" className={buttonClassName({ variant: "secondary" })}>Link com estilo de botão</a>
              </div>
              <div className={styles.row}>
                <IconButton label="Buscar" icon={<Search />} />
                <IconButton label="Notificações" icon={<Bell />} variant="secondary" />
                <IconButton label="Configurações" icon={<Settings />} size="sm" />
                <IconButton label="Adicionar" icon={<Plus />} variant="primary" />
              </div>
            </div>
          </Section>

          {/* ---------------------------------------------------------------- campos */}
          <Section id="campos" title="Campos" description="Rótulo sempre visível, ajuda e erro ligados ao campo por aria-describedby. Contorno com 3:1 de contraste. O erro diz o que fazer, não só o que deu errado.">
            <div className={styles.grid2}>
              <div className={`${styles.panel} ${styles.stack}`}>
                <Field label="Nome da empresa" required hint="Aparece nos documentos que seus funcionários preparam.">
                  <Input placeholder="Ex.: Contabilidade Silva & Filhos" />
                </Field>
                <Field label="E-mail do responsável" error="Informe um e-mail válido, como nome@empresa.com.br.">
                  <Input type="email" defaultValue="financeiro@" />
                </Field>
                <Field label="Departamento">
                  <Select defaultValue="financeiro"><option value="financeiro">Financeiro</option><option value="compras">Compras</option><option value="atendimento">Atendimento</option></Select>
                </Field>
              </div>
              <div className={`${styles.panel} ${styles.stack}`}>
                <Field label="Buscar" optional>
                  <Input type="search" leadingIcon={<Search />} placeholder="Buscar tarefas, clientes, documentos" />
                </Field>
                <Field label="Instruções para a Ana" hint="Seja específico: prazos, limites e quando pedir aprovação.">
                  <Textarea placeholder="Ex.: Antes de enviar qualquer cobrança acima de R$ 5.000, peça minha aprovação." />
                </Field>
                <Field label="CNPJ" hint="Preenchido pela integração."><Input defaultValue="00.000.000/0001-00" disabled /></Field>
                <Checkbox label="Pedir aprovação antes de ações externas" hint="Recomendado nas primeiras semanas." defaultChecked />
              </div>
            </div>
          </Section>

          {/* ---------------------------------------------------------------- cards */}
          <Section id="cards" title="Cards" description="Superfície branca, borda discreta e sombra mínima. A apresentação dos funcionários digitais deve parecer um time, não um catálogo de robôs.">
            <div className={styles.grid3}>
              {EMPLOYEES.slice(0, 3).map((employee, index) => (
                <Card key={employee.name} interactive>
                  <div className={styles.employeeCard}>
                    <div className={styles.employeeTop}>
                      <Avatar name={employee.name} size="lg" status={index === 0 ? "working" : index === 1 ? "waiting" : "idle"} />
                      <div>
                        <h3 className="am-card__title">{employee.name}</h3>
                        <p className="am-card__description" style={{ margin: 0 }}>{employee.role}</p>
                      </div>
                    </div>
                    <div className={styles.employeeSkills}>{employee.skills.map((skill) => <Badge key={skill}>{skill}</Badge>)}</div>
                    <StatusBadge status={index === 0 ? "trabalhando" : index === 1 ? "aguardando_aprovacao" : "disponivel"} />
                  </div>
                </Card>
              ))}
            </div>
            <div className={styles.grid2}>
              <Card>
                <CardHeader title="Aprovações pendentes" description="Decisões que precisam de você." actions={<Badge tone="warning">Exemplo</Badge>} />
                <CardBody><EmptyState icon={<Check />} title="Nada aguardando você" description="Quando um funcionário precisar de aprovação, ela aparece aqui." /></CardBody>
                <CardFooter><Button variant="ghost" size="sm">Ver histórico</Button><Button size="sm">Abrir aprovações</Button></CardFooter>
              </Card>
              <Card variant="sunken">
                <CardHeader title="Avatar com retrato atual" description="Os retratos atuais são fotorrealistas e escuros. Serão substituídos por personagens em 3D cinematográfico (ver documentação)." />
                <CardBody className={styles.row}>
                  <Avatar name="Ana" src="/employees/ana.png" size="xl" status="working" />
                  <Avatar name="Carlos" src="/employees/carlos.png" size="lg" />
                  <Avatar name="Sofia" size="lg" />
                  <Avatar name="Júlia" size="md" />
                  <Avatar name="Lucas" size="sm" />
                  <Avatar name="Ana Lima" size="xs" />
                </CardBody>
              </Card>
            </div>
          </Section>

          {/* ---------------------------------------------------------------- tabelas */}
          <Section id="tabelas" title="Tabelas" description="Densidade de trabalho com respiro, inspirada na clareza operacional do Ramp. Números alinhados à direita com algarismos tabulares. Sem dados, a tabela diz o que fazer; nunca mostra números de exemplo como reais.">
            <Table caption="Contas a receber · dados de exemplo">
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Cliente</TableHeaderCell>
                  <TableHeaderCell>Título</TableHeaderCell>
                  <TableHeaderCell>Vencimento</TableHeaderCell>
                  <TableHeaderCell numeric sort={sort} onSort={cycleSort}>Valor</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell><strong style={{ fontWeight: 500 }}>{row.customer}</strong></TableCell>
                    <TableCell muted className="am-mono">{row.id}</TableCell>
                    <TableCell muted>{date(row.due)}</TableCell>
                    <TableCell numeric>{brl(row.amount)}</TableCell>
                    <TableCell><StatusBadge status={row.status} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Table caption="Tabela vazia" captionHidden>
              <TableHead><TableRow><TableHeaderCell>Fornecedor</TableHeaderCell><TableHeaderCell>Proposta</TableHeaderCell><TableHeaderCell numeric>Valor</TableHeaderCell></TableRow></TableHead>
              <TableBody><TableEmpty colSpan={3}><EmptyState icon={<ShoppingCart />} title="Nenhuma cotação ainda" description="Peça ao Carlos para cotar um item e as propostas aparecem aqui." action={<Button size="sm" variant="secondary" leadingIcon={<Plus />}>Pedir cotação</Button>} /></TableEmpty></TableBody>
            </Table>
          </Section>

          {/* ---------------------------------------------------------------- badges */}
          <Section id="badges" title="Badges" description="Tons fixos por significado. Os status do produto vêm de um mapa único (StatusBadge), alinhado aos enums do banco; status desconhecido nunca aparece como sucesso.">
            <div className={`${styles.panel} ${styles.stack}`}>
              <div className={styles.row}>
                <Badge>Neutro</Badge><Badge tone="brand">Marca</Badge><Badge tone="success">Sucesso</Badge><Badge tone="warning">Atenção</Badge><Badge tone="danger">Erro</Badge><Badge tone="info">Informação</Badge>
              </div>
              <div className={styles.row}>
                <Badge variant="outline">Contorno</Badge><Badge tone="brand" dot>Novo</Badge><Badge tone="success" icon={<Check />}>Conectado</Badge><Badge tone="info" icon={<Bot />}>Digital</Badge>
              </div>
              <p className={styles.label}>Status reais de tarefas, aprovações e funcionários</p>
              <div className={styles.row}>
                {["recebida", "planejando", "executando", "aguardando_ferramenta", "aguardando_aprovacao", "concluida", "falhou", "cancelada", "pendente", "aprovada", "recusada", "ajuste_solicitado", "trabalhando", "disponivel", "pausado", "com_erro"].map((status) => <StatusBadge key={status} status={status} />)}
              </div>
            </div>
          </Section>

          {/* ---------------------------------------------------------------- modais */}
          <Section id="modais" title="Modais" description="Baseados no <dialog> nativo: foco preso, Esc fecha, o foco volta ao botão de origem. Use para confirmar decisões, não para fluxos longos.">
            <div className={`${styles.panel} ${styles.row}`}>
              <Button variant="secondary" onClick={() => setModal("confirm")}>Confirmação</Button>
              <Button variant="secondary" onClick={() => setModal("form")}>Formulário</Button>
              <Button variant="secondary" onClick={() => setModal("danger")}>Ação destrutiva</Button>
            </div>
            <Modal open={modal === "confirm"} onClose={() => setModal(null)} title="Aprovar envio de cobranças?" description="Exemplo de demonstração. Nenhuma ação real é executada nesta página."
              footer={<><Button variant="ghost" onClick={() => setModal(null)}>Voltar</Button><Button onClick={() => setModal(null)}>Aprovar</Button></>}>
              <p className="am-body" style={{ margin: 0, color: "var(--am-text-secondary)" }}>A Ana preparou as mensagens. Depois de aprovado, o envio fica registrado em Atividades com a evidência da execução.</p>
            </Modal>
            <Modal open={modal === "form"} onClose={() => setModal(null)} title="Nova delegação" description="Descreva um objetivo. A Afterme escolhe quem executa." dismissible={false}
              footer={<><Button variant="ghost" onClick={() => setModal(null)}>Cancelar</Button><Button onClick={() => setModal(null)}>Delegar</Button></>}>
              <div className={styles.stack}>
                <Field label="Objetivo" required><Input placeholder="Ex.: Conciliar o extrato de novembro" /></Field>
                <Field label="Responsável"><Select defaultValue="ana">{EMPLOYEES.map((employee) => <option key={employee.name} value={employee.name.toLowerCase()}>{employee.name} · {employee.department}</option>)}</Select></Field>
              </div>
            </Modal>
            <Modal open={modal === "danger"} onClose={() => setModal(null)} size="sm" title="Remover a Ana da equipe?" description="Tarefas em andamento serão canceladas. Esta ação não pode ser desfeita."
              footer={<><Button variant="ghost" onClick={() => setModal(null)}>Cancelar</Button><Button variant="danger" onClick={() => setModal(null)}>Remover</Button></>} />
          </Section>

          {/* ---------------------------------------------------------------- navegação */}
          <Section id="navegacao" title="Navegação" description="Barra lateral agrupada como no Linear, com o item ativo marcado por superfície e não por cor forte. Abas com teclado (setas, Home, End), trilha e cabeçalho do site.">
            <div className={styles.grid2}>
              <div className={styles.panel} style={{ padding: 0, background: "var(--am-surface-subtle)" }}>
                <SideNav sections={NAV_SECTIONS} currentHref="/financeiro" label="Exemplo de navegação do painel" header={<div style={{ padding: "4px 10px 0" }}><Logo /></div>} />
              </div>
              <div className={styles.stack}>
                <div className={styles.panel}>
                  <Breadcrumbs items={[{ label: "Equipe", href: "/equipe" }, { label: "Ana", href: "/equipe" }, { label: "Permissões" }]} />
                </div>
                <div className={styles.panel}>
                  <Tabs label="Seções da Ana" items={[
                    { value: "visao", label: "Visão geral", content: <p className="am-body" style={{ margin: 0, color: "var(--am-text-secondary)" }}>Resumo do que a Ana faz e do que precisa de você.</p> },
                    { value: "tarefas", label: "Tarefas", content: <EmptyState icon={<ClipboardCheck />} title="Nenhuma tarefa" description="Delegue a primeira tarefa para a Ana." /> },
                    { value: "permissoes", label: "Permissões", content: <Checkbox label="Pode consultar contas a pagar e receber" defaultChecked /> },
                    { value: "historico", label: "Histórico", content: <p className="am-caption" style={{ margin: 0 }}>Sem registros nesta demonstração.</p> },
                  ]} />
                </div>
              </div>
            </div>
            <div className={styles.marketing}>
              <SiteHeader logo={<Logo href="#navegacao" />} currentHref="#funcionarios"
                links={[{ href: "#funcionarios", label: "Funcionários" }, { href: "#como-funciona", label: "Como funciona" }, { href: "#seguranca", label: "Segurança" }, { href: "#precos", label: "Preços" }]}
                actions={<><Button variant="ghost" size="sm">Entrar</Button><Button variant="primary" size="sm">Começar</Button></>} />
            </div>
          </Section>

          {/* ---------------------------------------------------------------- composições */}
          <Section id="composicoes" title="Composições" description="Como os componentes se juntam no painel e no site. Prévia de direção, não o redesenho das telas; ele aguarda aprovação.">
            <div className={styles.appFrame}>
              <aside className={styles.appSidebar}><SideNav sections={NAV_SECTIONS} currentHref="/central" label="Prévia do painel" header={<div style={{ padding: "4px 10px 0" }}><Logo /></div>} /></aside>
              <div className={styles.appMain}>
                <div className={styles.appHeader}>
                  <div>
                    <Breadcrumbs items={[{ label: "Empresa Exemplo" }, { label: "Central" }]} />
                    <h3 className="am-heading-1" style={{ marginTop: 8, fontSize: "var(--am-text-3xl)", lineHeight: "var(--am-leading-3xl)" }}>Bom dia.</h3>
                  </div>
                  <Button leadingIcon={<Plus />}>Nova delegação</Button>
                </div>
                <div className={styles.grid3}>
                  {["Concluídas na semana", "Aguardando você", "Em andamento"].map((label) => (
                    <Card key={label}><CardBody><p className="am-overline" style={{ margin: 0 }}>{label}</p><p className={styles.metricValue}>—</p><p className="am-caption" style={{ margin: 0 }}>Sem dados ainda</p></CardBody></Card>
                  ))}
                </div>
                <Card>
                  <CardHeader title="Sua equipe" description="Quem está trabalhando agora." actions={<Badge tone="neutral" variant="outline">Exemplo</Badge>} />
                  <CardBody style={{ display: "grid", gap: 12 }}>
                    {EMPLOYEES.slice(0, 3).map((employee, index) => (
                      <div key={employee.name} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <Avatar name={employee.name} status={index === 0 ? "working" : "idle"} />
                        <div style={{ flex: 1 }}><strong style={{ fontWeight: 500 }}>{employee.name}</strong><p className="am-caption" style={{ margin: 0 }}>{employee.role}</p></div>
                        <StatusBadge status={index === 0 ? "trabalhando" : "disponivel"} />
                      </div>
                    ))}
                  </CardBody>
                </Card>
              </div>
            </div>

            <div className={styles.marketing}>
              <SiteHeader logo={<Logo href="#composicoes" />} links={[{ href: "#composicoes", label: "Funcionários" }, { href: "#composicoes-como", label: "Como funciona" }, { href: "#composicoes-precos", label: "Preços" }]}
                actions={<><Button variant="ghost" size="sm">Entrar</Button><Button size="sm">Começar</Button></>} />
              <div className={styles.hero}>
                <Badge tone="brand" dot>Funcionários digitais para a sua empresa</Badge>
                <h3 className={`${styles.heroTitle} am-display`}>O trabalho <em>continua.</em></h3>
                <p className={`${styles.heroLead} am-body-lg`}>Funcionários digitais que assumem a rotina com você e pedem sua aprovação antes de qualquer decisão importante.</p>
                <div className={styles.row} style={{ justifyContent: "center" }}>
                  <Button variant="brand" size="lg">Conhecer a equipe</Button>
                  <Button variant="secondary" size="lg" leadingIcon={<BookOpen />}>Como funciona</Button>
                </div>
              </div>
              <div className={styles.roster}>
                {EMPLOYEES.map((employee) => (
                  <Card key={employee.name} variant="flat" className={styles.rosterItem}>
                    <div className={styles.portraitSlot}><span className={styles.portraitHint}>Retrato 3D cinematográfico · a produzir</span></div>
                    <strong style={{ fontWeight: 600 }}>{employee.name}</strong>
                    <span className="am-caption">{employee.role}</span>
                  </Card>
                ))}
              </div>
            </div>
          </Section>
        </main>
      </div>
    </ThemeRoot>
  );
}
