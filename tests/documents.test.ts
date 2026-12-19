import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { createCanvas } from "@napi-rs/canvas";
import { extractDocument, inspectDocument } from "../src/agents/documents/extract";
import { extractBoleto } from "../src/features/documents/boleto";
import { documentApprovalSchema } from "../src/features/documents/contracts";
import { saveArtifact, readArtifact } from "../src/agents/artifacts/store";
import { documentTool } from "../src/agents/tools/document-tools";
import { runtimeTool } from "../src/agents/runtime/tool-adapter";
import { ToolDelivery } from "../src/agents/engine/contracts";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const text = "BOLETO\nBeneficiário: Materiais Alfa\nPagador: Empresa Beta\nBanco: Banco Teste\nValor do documento: R$ 1.250,00\nVencimento: 20/01/2027\nNúmero do documento: ABC-123\nLinha digitável: 12345678901234567890123456789012345678901234567";
async function pdf() { const doc = await PDFDocument.create(); const font = await doc.embedFont(StandardFonts.Helvetica); const page = doc.addPage(); text.split("\n").forEach((line,i) => page.drawText(line,{x:30,y:800-i*28,font,size:12})); return Buffer.from(await doc.save()); }

test("boleto: campos impressos, divergências, ausentes e datas inválidas nunca são inventados", () => {
  const result = extractBoleto(text);
  assert.deepEqual(result.fields, { beneficiary:"Materiais Alfa",payer:"Empresa Beta",bank:"Banco Teste",amount:1250,dueDate:"2027-01-20",documentNumber:"ABC-123",digitLine:"12345678901234567890123456789012345678901234567" });
  const doubtful = extractBoleto(text+"\nValor: R$ 5,00\nBeneficiário: Outro fornecedor");
  assert.equal(doubtful.fields.amount,null); assert.equal(doubtful.fields.beneficiary,null);
  assert.equal(extractBoleto("BOLETO\nVencimento: 31/02/2027").fields.dueDate,null);
  assert.ok(Object.values(extractBoleto("Texto qualquer").fields).every(value=>value===null));
  assert.equal(extractBoleto("BOLETO\nValor do documento: R$ 20,00").fields.documentNumber,null);
  for (const amount of [NaN,Infinity,-1,0,0.001,1.234]) assert.equal(documentApprovalSchema.safeParse({beneficiary:"Alfa",amount,dueDate:"2027-01-20",category:"Materiais"}).success,false);
});

test("documentos: valida assinatura real, dimensões, tamanho e PDF multipágina", async () => {
  for(const data of [Buffer.from("<script>pdf.exe</script>"),Buffer.alloc(0),Buffer.alloc(10*1024*1024+1)]) assert.throws(()=>inspectDocument(data));
  const png=Buffer.alloc(24);Buffer.from("89504e470d0a1a0a","hex").copy(png);png.writeUInt32BE(10001,16);png.writeUInt32BE(10,20);assert.throws(()=>inspectDocument(png));
  const doc=await PDFDocument.create();for(let i=0;i<7;i++)doc.addPage();await assert.rejects(extractDocument(await doc.save()),/seis páginas/);
  const cancelled = new AbortController();cancelled.abort();await assert.rejects(extractDocument(await pdf(),cancelled.signal));
});

test("documentos: PDF real pela skill e Runtime, arquivo privado e resultado para revisão", async () => {
  const previous=process.cwd(), folder=await mkdtemp(path.join(tmpdir(),"afterme-document-"));
  try {
    process.chdir(folder);
    const access={mode:"local" as const,actor:"tenant-a:user-a"};
    const original=await saveArtifact(access,{name:"boleto",kind:"pdf",bytes:await pdf(),employeeId:"ana"});
    assert.equal(await readArtifact({...access,actor:"tenant-b:user-b"},original.fileId),undefined);
    const tool=runtimeTool(access,"ana",documentTool(access));
    const delivery=await tool.execute({documentId:original.fileId});
    assert.ok(delivery instanceof ToolDelivery);
    const output=delivery.input.output as {document:{fields:{amount:number;beneficiary:string};requiresApproval:boolean;method:string;taskId:string}};
    assert.equal(output.document.fields.amount,1250);assert.equal(output.document.fields.beneficiary,"Materiais Alfa");assert.equal(output.document.requiresApproval,true);assert.equal(output.document.method,"pdf-text");assert.ok(output.document.taskId);
    await assert.rejects(runtimeTool({...access,actor:"tenant-b:user-b"},"ana",documentTool({...access,actor:"tenant-b:user-b"})).execute({documentId:original.fileId}),/indisponível/);
  } finally { process.chdir(previous);await rm(folder,{recursive:true,force:true}); }
});

test("documentos: imagem e PDF escaneado usam OCR real", {timeout:180000}, async () => {
  const canvas=createCanvas(1800,900);const ctx=canvas.getContext("2d");ctx.fillStyle="white";ctx.fillRect(0,0,1800,900);ctx.fillStyle="black";ctx.font="32px sans-serif";
  text.split("\n").slice(0,7).forEach((line,i)=>ctx.fillText(line,40,70+i*85));
  const image=canvas.toBuffer("image/png");const result=await extractDocument(image);
  assert.equal(result.method,"ocr");assert.equal(extractBoleto(result.text).fields.amount,1250);
  const doc=await PDFDocument.create(),embedded=await doc.embedPng(image);doc.addPage([900,450]).drawImage(embedded,{x:0,y:0,width:900,height:450});
  const scanned=await extractDocument(await doc.save());assert.equal(scanned.method,"pdf-ocr");assert.equal(extractBoleto(scanned.text).fields.amount,1250);assert.ok(scanned.warnings.length);
});
