import "server-only";
import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";

export const documentAdapters = [{ kind:"pdf",active:true },{kind:"image",active:true},{kind:"text",active:true},{kind:"spreadsheet",active:false},{kind:"invoice-xml",active:false}] as const;
export type Extraction = { text:string; method:"pdf-text"|"pdf-ocr"|"ocr"|"plain-text"; warnings:string[] };
const MAX_BYTES=10*1024*1024, MAX_PIXELS=20_000_000;
export function inspectDocument(bytes:Uint8Array) {
  if (!bytes.length || bytes.length>MAX_BYTES) throw new Error("Arquivo vazio ou maior que 10 MB.");
  if (Buffer.from(bytes.subarray(0,5)).toString()==="%PDF-") return "pdf" as const;
  let width=0,height=0;
  if (Buffer.from(bytes.subarray(0,8)).toString("hex")==="89504e470d0a1a0a" && bytes.length>=24) {
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);width=view.getUint32(16);height=view.getUint32(20);
  } else if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255) {
    const data=Buffer.from(bytes);let offset=2;
    while(offset+8<data.length){if(data[offset]!==255)break;const marker=data[offset+1];if(marker===217||marker===218)break;
      const size=data.readUInt16BE(offset+2);if(size<2)break;
      if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){height=data.readUInt16BE(offset+5);width=data.readUInt16BE(offset+7);break;}offset+=size+2;}
  }
  if(!width||!height)throw new Error("Formato não suportado ou conteúdo inválido. Envie PDF, PNG ou JPEG.");
  if(width>10000||height>10000||width*height>MAX_PIXELS)throw new Error("Imagem grande demais para leitura segura.");
  return "image" as const;
}

function bounded<T>(work:Promise<T>,signal:AbortSignal,onAbort?:()=>void):Promise<T>{
  return new Promise((resolve,reject)=>{
    const abort=()=>{onAbort?.();reject(new Error("O processamento foi interrompido ou excedeu o tempo limite."));};
    if(signal.aborted){void work.catch(()=>undefined);abort();return;}
    signal.addEventListener("abort",abort,{once:true});
    work.then(resolve,reject).finally(()=>signal.removeEventListener("abort",abort));
  });
}

export async function normalizedDocument(bytes:Uint8Array) {
  const kind=inspectDocument(bytes);if(kind==="pdf")return{kind,bytes:Buffer.from(bytes)};
  const {createCanvas,loadImage}=await import("@napi-rs/canvas");const image=await loadImage(Buffer.from(bytes));
  const canvas=createCanvas(image.width,image.height);canvas.getContext("2d").drawImage(image,0,0);
  return{kind,bytes:canvas.toBuffer("image/png")};
}

export async function extractDocument(bytes:Uint8Array,inputSignal?:AbortSignal):Promise<Extraction>{
  const kind=inspectDocument(bytes), warnings:string[]=[];
  const signal=AbortSignal.any([AbortSignal.timeout(90_000),...(inputSignal?[inputSignal]:[])]);
  let worker:Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>>|undefined;
  const recognize=async(image:Buffer)=>{
    if(!worker){const {createWorker}=await import("tesseract.js");const cachePath=path.join(process.cwd(),".crewos-data","ocr");await mkdir(cachePath,{recursive:true});
      const creating=createWorker("por",1,{cachePath});
      try{worker=await bounded(creating,signal);}catch(error){void creating.then(value=>value.terminate()).catch(()=>undefined);throw error;}}
    const result=await bounded(worker.recognize(image),signal,()=>{void worker?.terminate().catch(()=>undefined);});
    if(result.data.confidence<85)warnings.push("OCR com baixa confiança: confira todos os campos no original.");
    return result.data.text;
  };
  try{
    if(kind==="image") {
      warnings.push("Leitura por OCR: caracteres podem ser confundidos. Confira todos os campos no arquivo original.");
      return{text:await recognize(Buffer.from(bytes)),method:"ocr",warnings};
    }
    const pdfjs=await import("pdfjs-dist/legacy/build/pdf.mjs");
    signal.throwIfAborted();
    const loading = pdfjs.getDocument({data:Uint8Array.from(bytes),useSystemFonts:true,isEvalSupported:false,maxImageSize:MAX_PIXELS});
    const pdf=await bounded(loading.promise,signal,()=>{void loading.destroy().catch(()=>undefined);});
    try{
      if(pdf.numPages>6)throw new Error("O PDF excede seis páginas. Divida o arquivo para evitar leitura parcial.");
      const pages:string[]=[];let ocr=false;
      for(let index=1;index<=pdf.numPages;index++){
        signal.throwIfAborted();const stop=()=>{void pdf.destroy().catch(()=>undefined);};
        const page=await bounded(pdf.getPage(index),signal,stop);
        const content=await bounded(page.getTextContent(),signal,stop);
        let text=content.items.map(item=>"str"in item?item.str+(item.hasEOL?"\n":" "):"").join("");
        if(text.trim().length<80){ocr=true;const {createCanvas}=await import("@napi-rs/canvas");const original=page.getViewport({scale:1});const scale=Math.min(3,2600/original.width,3600/original.height);const viewport=page.getViewport({scale});
          const canvas=createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height));
          await bounded(page.render({canvas:canvas as never,canvasContext:canvas.getContext("2d") as never,viewport}).promise,signal);
          text=await recognize(canvas.toBuffer("image/png"));}
        pages.push(text);page.cleanup();
      }
      const text=pages.join("\n");if(text.length>200_000)throw new Error("Documento extenso demais. Divida o arquivo para leitura integral.");
      if(ocr)warnings.push("PDF escaneado: a leitura utilizou OCR e precisa de conferência.");
      return{text,method:ocr?"pdf-ocr":"pdf-text",warnings};
    }finally{await pdf.destroy();}
  }finally{await worker?.terminate().catch(()=>undefined);}
}
export const documentHash=(bytes:Uint8Array)=>createHash("sha256").update(bytes).digest("hex");
