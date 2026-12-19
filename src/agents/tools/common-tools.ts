/** Ferramentas que todo funcionário tem: situação do próprio trabalho e arquivos escritos pelo modelo. */
import { z } from "zod";
import type { PdfBlock } from "@/features/artifacts/pdf";
import type { FinanceSnapshot } from "@/features/finance/finance-snapshot";
import type { AIProvider } from "../core/contracts";
import { ToolDelivery, ToolInputError, type ChatTool } from "../engine/contracts";
import type { UsageRecorder } from "../engine/usage-recorder";
import { toAIProviderError } from "../providers/errors";
import { filesPart, plural, savePdf, saveSheet, type Workbench } from "./workbench";

export function workTool(load: () => Promise<FinanceSnapshot>): ChatTool {
  return {
    name: "consultar_trabalho", label: "Consultando tarefas e aprovações", schema: z.object({}),
    description: "Tarefas e aprovações deste funcionário, com a situação real de cada uma, e documentos para revisar.",
    async execute() {
      const snapshot = await load();
      return { tarefas: snapshot.tasks, aprovacoes: snapshot.approvals, documentos_para_revisar: snapshot.documents.filter((document) => ["review", "unidentified", "duplicate"].includes(document.status)) };
    },
  };
}

const documentSchema = z.object({
  titulo: z.string(),
  secoes: z.array(z.object({ titulo: z.string(), paragrafos: z.array(z.string()), itens: z.array(z.string()).describe("Lista com marcadores; vazia se não houver") })),
});
const sheetSchema = z.object({
  titulo: z.string(),
  colunas: z.array(z.string()),
  linhas: z.array(z.array(z.string())).describe("Cada linha com um valor por coluna, na mesma ordem; texto vazio quando não houver"),
});

export function fileTools(bench: Workbench): ChatTool[] {
  return [
    {
      name: "gerar_documento", label: "Gerando o documento", schema: documentSchema,
      description: "Cria um PDF com o conteúdo que você escrever e entrega na conversa. Use quando o gestor pedir um documento, plano, campanha ou relatório em arquivo. Só com informações da conversa ou de ferramentas.",
      async execute(raw) {
        const input = raw as z.infer<typeof documentSchema>;
        const blocks: PdfBlock[] = input.secoes.slice(0, 40).flatMap((section) => [
          ...(section.titulo.trim() ? [{ type: "heading" as const, text: section.titulo.slice(0, 200) }] : []),
          ...section.paragrafos.filter((text) => text.trim()).map((text) => ({ type: "text" as const, text: text.slice(0, 6_000) })),
          ...(section.itens.length ? [{ type: "list" as const, items: section.itens.slice(0, 80).map((item) => item.slice(0, 1_000)) }] : []),
        ]);
        if (!input.titulo.trim() || !blocks.length) throw new ToolInputError("O documento precisa de título e conteúdo.");
        const file = await savePdf(bench, { title: input.titulo.trim().slice(0, 120), subtitle: "Conteúdo escrito com inteligência artificial. Revise antes de usar.", blocks });
        return new ToolDelivery({ output: { arquivo_entregue: file.name }, headline: `O documento "${file.name}" está pronto.`, detail: plural(input.secoes.length, "seção", "seções"), parts: [filesPart([file])] });
      },
    },
    {
      name: "gerar_planilha", label: "Gerando a planilha Excel", schema: sheetSchema,
      description: "Cria uma planilha Excel com as colunas e linhas que você montar e entrega na conversa. Use para calendários, listas e classificações. Só com informações da conversa ou de ferramentas.",
      async execute(raw) {
        const input = raw as z.infer<typeof sheetSchema>;
        if (!input.titulo.trim() || !input.colunas.length || !input.linhas.length) throw new ToolInputError("A planilha precisa de título, colunas e linhas.");
        if (input.colunas.length > 20 || input.linhas.length > 500) throw new ToolInputError("A planilha aceita até 20 colunas e 500 linhas.");
        if (input.linhas.some((line) => line.length !== input.colunas.length)) throw new ToolInputError("Cada linha precisa ter um valor por coluna.");
        const file = await saveSheet(bench, input.titulo.trim().slice(0, 80), [{ name: input.titulo, columns: input.colunas.map((label) => ({ label: label.slice(0, 80) || "Coluna" })), rows: input.linhas.map((line) => line.map((value) => value.slice(0, 2_000))) }]);
        return new ToolDelivery({ output: { arquivo_entregue: file.name, linhas: input.linhas.length }, headline: `A planilha "${file.name}" está pronta, com ${plural(input.linhas.length, "linha", "linhas")}.`, detail: `${plural(input.linhas.length, "linha", "linhas")} e ${plural(input.colunas.length, "coluna", "colunas")}`, parts: [filesPart([file])] });
      },
    },
  ];
}

const FORMATS = { Quadrada: "1024x1024", Retrato: "1024x1536", Paisagem: "1536x1024" } as const;
const imageSchema = z.object({ descricao: z.string().describe("Descrição visual completa, em português"), formato: z.enum(["Quadrada", "Retrato", "Paisagem"]) });

export function imageTool(bench: Workbench, options: { provider?: AIProvider; recorder?: UsageRecorder; safetyIdentifier?: string; signal?: AbortSignal }): ChatTool {
  return {
    name: "gerar_imagem", label: "Criando a imagem", schema: imageSchema,
    description: "Cria uma imagem original e entrega na conversa. Não use para retratar pessoas reais nem marcas de terceiros.",
    async execute(raw) {
      const input = raw as z.infer<typeof imageSchema>;
      const { provider, recorder } = options;
      if (!input.descricao.trim()) throw new ToolInputError("Descreva como deve ser a imagem.");
      if (!provider?.generateImage || !recorder) throw new ToolInputError("A geração de imagem não está configurada no servidor.");
      const run = await recorder.start({ provider: provider.key, model: provider.model });
      try {
        const image = await provider.generateImage({ prompt: input.descricao.slice(0, 4_000), size: FORMATS[input.formato], safetyIdentifier: options.safetyIdentifier, signal: options.signal });
        await run.finish({ status: "succeeded", usage: image.usage });
        const file = await bench.save({ name: `Imagem ${input.descricao.slice(0, 40)}`, kind: "image", bytes: image.bytes });
        return new ToolDelivery({ output: { arquivo_entregue: file.name }, headline: "A imagem está pronta. Confira antes de publicar.", detail: `${FORMATS[input.formato]} pixels`, parts: [filesPart([file])] });
      } catch (error) {
        const failure = toAIProviderError(error, options.signal);
        await run.finish({ status: "failed", errorCode: failure.code });
        if (failure.code === "aborted") throw failure;
        throw new ToolInputError(`A imagem não foi criada. ${failure.message}`);
      }
    },
  };
}
