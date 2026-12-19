import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { Sheet } from "@/features/artifacts/xlsx";
import type { EngineAccess } from "../engine/access";

/**
 * Arquivos gerados na conversa. O id nunca dá acesso sozinho: cada leitura confere o dono.
 * - Conectado: bucket privado `artifacts` (caminho <empresa>/<id>) e a tabela `artifacts`, com RLS por
 *   empresa e por quem pediu. Só o servidor grava e só ele fala com o bucket.
 * - Local: .crewos-data/artifacts, fora do git e de `public`.
 */
export const ARTIFACT_TYPES = {
  pdf: { mime: "application/pdf", extension: "pdf" },
  spreadsheet: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", extension: "xlsx" },
  image: { mime: "image/png", extension: "png" },
} as const;
export type ArtifactKind = keyof typeof ARTIFACT_TYPES;

export interface NewArtifact { name: string; kind: ArtifactKind; bytes: Buffer; /** Planilhas: usada para ver sem baixar. */ sheets?: Sheet[] }
export interface ArtifactFile { fileId: string; name: string; kind: ArtifactKind; href: string; size: number }
export interface StoredArtifact { name: string; kind: ArtifactKind; preview: Sheet[]; bytes: () => Promise<Buffer> }

const BUCKET = "artifacts";
const MAX_BYTES = 15 * 1024 * 1024;
const PREVIEW_ROWS = 100;
const directory = () => path.join(/* turbopackIgnore: true */ process.cwd(), ".crewos-data", "artifacts");

const sheetSchema = z.array(z.object({
  name: z.string(),
  columns: z.array(z.object({ label: z.string(), type: z.enum(["text", "number", "currency", "date"]).optional() })),
  rows: z.array(z.array(z.union([z.string(), z.number(), z.null()]))),
}));
const metaSchema = z.object({ name: z.string(), kind: z.enum(["pdf", "spreadsheet", "image"]), owner: z.string(), preview: sheetSchema.default([]) });

/** Nome seguro para disco, cabeçalho e tela, com a extensão do tipo. */
export function artifactName(name: string, kind: ArtifactKind) {
  const base = name.normalize("NFC").replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\.{2,}/g, ".").replace(/\s+/g, " ").slice(0, 100).replace(/^[. ]+|[. ]+$/g, "");
  return `${base || "arquivo"}.${ARTIFACT_TYPES[kind].extension}`;
}

export async function saveArtifact(access: EngineAccess, input: NewArtifact & { employeeId: string; conversationId?: string }): Promise<ArtifactFile> {
  if (!input.bytes.length || input.bytes.length > MAX_BYTES) throw new Error("Arquivo vazio ou maior que o limite");
  const id = crypto.randomUUID();
  const { mime, extension } = ARTIFACT_TYPES[input.kind];
  const name = artifactName(input.name, input.kind);
  const preview = (input.sheets ?? []).map((sheet) => ({ ...sheet, rows: sheet.rows.slice(0, PREVIEW_ROWS) }));
  if (access.mode === "connected") {
    const storagePath = `${access.organizationId}/${id}.${extension}`;
    const bucket = access.admin.storage.from(BUCKET);
    const uploaded = await bucket.upload(storagePath, input.bytes, { contentType: mime, upsert: false });
    if (uploaded.error) throw uploaded.error;
    const { error } = await access.admin.from("artifacts").insert({
      id, organization_id: access.organizationId, employee_id: input.employeeId, conversation_id: input.conversationId || null, created_by: access.userId,
      name, kind: input.kind, size_bytes: input.bytes.length, storage_path: storagePath, preview,
    });
    if (error) { await bucket.remove([storagePath]); throw error; }
  } else {
    await mkdir(directory(), { recursive: true });
    const file = path.join(directory(), id);
    await writeFile(`${file}.bin`, input.bytes, { mode: 0o600 });
    // O registro por último, com troca atômica: sem ele o arquivo não existe para a leitura.
    await writeFile(`${file}.tmp`, JSON.stringify({ name, kind: input.kind, owner: access.actor, employeeId: input.employeeId, createdAt: new Date().toISOString(), preview }), { encoding: "utf8", mode: 0o600 });
    await rename(`${file}.tmp`, `${file}.json`);
  }
  return { fileId: id, name, kind: input.kind, href: `/api/artifacts/${id}`, size: input.bytes.length };
}

/** undefined tanto para "não existe" quanto para "é de outra pessoa": a resposta não revela a diferença. */
export async function readArtifact(access: EngineAccess, id: string): Promise<StoredArtifact | undefined> {
  if (!z.uuid().safeParse(id).success) return undefined;
  if (access.mode === "connected") {
    // Sessão do usuário: a RLS decide. O caminho no bucket vem da linha, nunca do navegador.
    const { data, error } = await access.db.from("artifacts").select("name,kind,storage_path,preview").eq("id", id).eq("organization_id", access.organizationId).eq("created_by", access.userId).maybeSingle();
    if (error) throw error;
    if (!data) return undefined;
    const meta = metaSchema.parse({ ...data, owner: access.userId });
    const storagePath = String(data.storage_path);
    return {
      ...meta,
      bytes: async () => {
        const file = await access.admin.storage.from(BUCKET).download(storagePath);
        if (file.error) throw file.error;
        return Buffer.from(await file.data.arrayBuffer());
      },
    };
  }
  const file = path.join(directory(), id);
  const raw = await readFile(`${file}.json`, "utf8").catch(() => undefined);
  const meta = raw ? metaSchema.parse(JSON.parse(raw)) : undefined;
  return meta && meta.owner === access.actor ? { ...meta, bytes: () => readFile(`${file}.bin`) } : undefined;
}
