import "server-only";
import { z } from "zod";
import type { EngineAccess } from "../engine/access";
import { readArtifact } from "../artifacts/store";
import { ToolDelivery, ToolInputError, type ChatTool } from "../engine/contracts";
import { extractDocument, documentHash } from "../documents/extract";
import { extractBoleto } from "@/features/documents/boleto";
import { documentReviewSchema } from "@/features/documents/contracts";

export function documentTool(access: EngineAccess, signal?: AbortSignal): ChatTool {
  return { name: "processar_documento", label: "Lendo documento", description: "Extrai e valida os campos impressos de um boleto PDF ou imagem já anexado, inclusive OCR. Use somente o documentId fornecido pelo sistema. Não lança contas nem paga. Campos ausentes ficam não identificados e exigem conferência.", schema: z.object({ documentId: z.uuid() }).strict(),
    async execute(input, progress) {
      const { documentId } = z.object({ documentId: z.uuid() }).parse(input);
      if (!progress?.execution) throw new ToolInputError("Leitura de documento exige uma execução registrada.");
      const file = await readArtifact(access, documentId);
      if (!file || !["pdf", "image"].includes(file.kind)) throw new ToolInputError("Documento indisponível ou sem permissão de leitura.");
      const bytes = await file.bytes();
      const extracted = await progress.step("Extraindo conteúdo do documento", async () => {
        try { return await extractDocument(bytes, signal); }
        catch { throw new ToolInputError("Não foi possível ler o documento. Envie um PDF sem senha, com até seis páginas, ou uma imagem legível. Se o processamento excedeu o tempo limite, divida o arquivo e tente novamente."); }
      });
      const boleto = extractBoleto(extracted.text);
      const document = documentReviewSchema.parse({ documentId, taskId: progress.execution.taskId, fileName: file.name, hash: documentHash(bytes), type: boleto.type, method: extracted.method, fields: boleto.fields, warnings: [...new Set([...extracted.warnings, ...boleto.warnings])], requiresApproval: true,
        original: { fileId: documentId, href: `/api/artifacts/${documentId}`, name: file.name, size: bytes.length },
      });
      const labels = { beneficiary: "Beneficiário", payer: "Pagador", amount: "Valor", dueDate: "Vencimento", digitLine: "Linha digitável", documentNumber: "Número do documento", bank: "Instituição financeira" };
      return new ToolDelivery({ output: { fonte: "Documento anexado pelo usuário", document }, headline: "Leitura concluída. Confira os campos identificados e os avisos antes de aprovar qualquer lançamento. Nenhuma conta ou pagamento foi criado.",
        parts: [{ id: `document:${documentId}`, state: "ready", block: { kind: "table", title: "Dados do documento para conferência", columns: [{ key: "field", label: "Campo", type: "text" }, { key: "value", label: "Valor identificado", type: "text" }], rows: Object.entries(labels).map(([key, label]) => ({ id: key, cells: { field: label, value: document.fields[key as keyof typeof labels] ?? "Não identificado" } })), source: { kind: access.mode === "connected" ? "runtime" : "local", label: file.name, ref: documentId } } }],
      });
    },
  };
}
