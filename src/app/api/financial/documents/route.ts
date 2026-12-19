import { extractDocument } from "@/agents/documents/extract";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { classifyFinancialText, type ParsedFinancialDocument } from "@/features/finance/document-intelligence";
import { requireEngineAccess } from "@/agents/engine/access";
import { engineError } from "@/agents/engine/responses";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const access = await requireEngineAccess({ write: true });
    if (!rateLimit(`financial-documents:${access.actor}`, 10).allowed) return NextResponse.json({ error: "Muitos processamentos. Aguarde um minuto." }, { status: 429 });
    if (access.mode === "connected") return NextResponse.json({ error: "Envie o documento na conversa com a Ana para aplicar permissões e registrar a execução." }, { status: 400 });
    return await processDocuments(request);
  } catch (error) { return engineError(error); }
}

async function processDocuments(request: Request) {
  const formData = await request.formData();
  const files = formData.getAll("files").filter((item): item is File => item instanceof File);
  if (!files.length) return NextResponse.json({ error: "Envie pelo menos um arquivo" }, { status: 400 });
  if (files.length > 20) return NextResponse.json({ error: "O limite é de 20 arquivos por processamento" }, { status: 400 });
  if (files.some((file) => file.size > 10 * 1024 * 1024)) return NextResponse.json({ error: "Cada arquivo pode ter no máximo 10 MB" }, { status: 400 });
  if (files.reduce((sum, file) => sum + file.size, 0) > 50 * 1024 * 1024) return NextResponse.json({ error: "O lote pode ter no máximo 50 MB" }, { status: 400 });

  const documents: ParsedFinancialDocument[] = [];
  {
    for (const file of files) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const hash = createHash("sha256").update(bytes).digest("hex");
      let text = "";
      let extractionMethod: ParsedFinancialDocument["extractionMethod"] = "metadata";
      try {
        if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
          const extracted = await extractDocument(bytes, request.signal);
          text = extracted.text;
          extractionMethod = extracted.method;
        } else if (file.type.startsWith("image/")) {
          const extracted = await extractDocument(bytes, request.signal);
          text = extracted.text;
          extractionMethod = extracted.method;
        } else if (file.type.startsWith("text/") || /\.(csv|txt)$/i.test(file.name)) {
          text = new TextDecoder().decode(bytes);
          extractionMethod = "plain-text";
        }
      } catch {
        extractionMethod = "metadata";
      }
      documents.push(classifyFinancialText({ fileName: file.name, mimeType: file.type || "application/octet-stream", size: file.size, hash, text, extractionMethod }));
    }
  }
  return NextResponse.json({ documents });
}
