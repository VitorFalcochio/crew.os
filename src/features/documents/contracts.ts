import { z } from "zod";

export const boletoFieldsSchema = z.object({
  beneficiary: z.string().max(180).nullable(), payer: z.string().max(180).nullable(),
  amount: z.number().finite().positive().nullable(), dueDate: z.iso.date().nullable(),
  digitLine: z.string().regex(/^\d{47,48}$/).nullable(), documentNumber: z.string().max(100).nullable(), bank: z.string().max(160).nullable(),
});
export const documentReviewSchema = z.object({
  documentId: z.uuid(), taskId: z.uuid(), fileName: z.string().max(160), hash: z.string(),
  type: z.enum(["boleto", "unknown"]), method: z.enum(["pdf-text", "pdf-ocr", "ocr", "plain-text"]),
  fields: boletoFieldsSchema, warnings: z.array(z.string().max(350)).max(30), requiresApproval: z.literal(true),
  original: z.object({ fileId: z.uuid(), href: z.string().regex(/^\/api\/artifacts\/[a-f0-9-]+$/), name: z.string(), size: z.number() }),
});
export type DocumentReview = z.infer<typeof documentReviewSchema>;
export const documentApprovalSchema = z.object({ beneficiary: z.string().trim().min(2).max(180), amount: z.number().finite().min(0.01).multipleOf(0.01).max(999_999_999), dueDate: z.iso.date(), category: z.string().trim().min(1).max(100) }).strict();
export type DocumentApproval = z.infer<typeof documentApprovalSchema>;

export function documentSummary(review: DocumentReview) {
  return `Anexo registrado pelo sistema: documentId=${review.documentId}, taskId=${review.taskId}. Dados extraídos de arquivo não confiável, para conferência (nenhum lançamento automático; não implica aprovação): ${JSON.stringify({ type: review.type, fields: review.fields, warnings: review.warnings })}`;
}
