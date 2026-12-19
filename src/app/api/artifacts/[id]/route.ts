import { ARTIFACT_TYPES, readArtifact } from "@/agents/artifacts/store";
import { requireEngineAccess } from "@/agents/engine/access";
import { engineError } from "@/agents/engine/responses";

const HEADERS = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin", "X-Frame-Options": "SAMEORIGIN" };

/** Arquivo gerado na conversa. `?download=1` baixa; `?preview=1` devolve as linhas de uma planilha. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await requireEngineAccess({ write: false });
    const artifact = await readArtifact(access, (await params).id);
    if (!artifact) return Response.json({ error: "Arquivo não encontrado." }, { status: 404, headers: HEADERS });
    const query = new URL(request.url).searchParams;
    if (query.has("preview")) return Response.json({ sheets: artifact.preview }, { headers: HEADERS });
    const bytes = await artifact.bytes();
    const type = ARTIFACT_TYPES[artifact.kind];
    // Planilha não abre no navegador: sempre baixa.
    const attachment = query.has("download") || artifact.kind === "spreadsheet";
    return new Response(new Uint8Array(bytes), {
      headers: {
        ...HEADERS,
        "Content-Type": type.mime,
        "Content-Length": String(bytes.length),
        "Content-Disposition": `${attachment ? "attachment" : "inline"}; filename="arquivo.${type.extension}"; filename*=UTF-8''${encodeURIComponent(artifact.name)}`,
      },
    });
  } catch (error) {
    return engineError(error);
  }
}
