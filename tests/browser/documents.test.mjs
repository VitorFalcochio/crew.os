import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { createCanvas } from '@napi-rs/canvas';
import { chromium } from 'playwright';

const origin=process.env.PHASE0_BASE_URL||'http://localhost:3000';
test('Ana: PDF e imagem reais, revisão explícita, Markdown seguro em streaming e histórico', {timeout:180000},async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE&&{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE})});
  const context=await browser.newContext({viewport:{width:1440,height:1000}});context.setDefaultTimeout(40000);
  try{
    const line=fs.readFileSync('.env.local','utf8').split(/\r?\n/).find(value=>value.startsWith('AFTERME_ACCESS_PASSWORD='));const password=process.env.AFTERME_ACCESS_PASSWORD||line?.slice(line.indexOf('=')+1).trim().replace(/^['"]|['"]$/g,'');assert.ok(password);
    await context.addCookies([{name:'afterme_dev_access',value:crypto.createHmac('sha256',password).update('afterme-dev-access-v1').digest('hex'),url:origin,httpOnly:true,sameSite:'Lax'}]);
    await context.route('**/api/integrations/google/status',route=>route.fulfill({json:{connected:false}}));
    await context.route('**/api/chat/capabilities',route=>route.fulfill({json:{ai:true,image:false,email:false}}));
    await context.route('**/api/chat/interpret',route=>route.fulfill({json:{intent:'ask',employeeIds:['ana']}}));
    await context.route('**/api/employees/*/chat',route=>route.request().method()==='GET'?route.fulfill({json:{stored:false,messages:[]}}):route.continue());
    await context.addInitScript(()=>{
      const originalFetch=window.fetch.bind(window);
      window.fetch=async(input,init)=>{
        if(String(input).includes('/api/employees/')&&String(input).endsWith('/chat')&&init?.method==='POST'){
          const chunks=['## Resultado\n\n**Saldo** disponível e *projeção*.\n\n','| Item | Valor |\n|---|---:|\n| Boleto | R$ 1.250 |\n\n','- Conferir\n- Aprovar\n\nLiteral: \\*asterisco\\*.\n\n```js\nconst x = "*";\n```\n\n---\n\n[Original](/chat/ana)\n\n<script>window.injected=true</script>'];
          const encoder=new TextEncoder();
          return new Response(new ReadableStream({async start(controller){for(const text of chunks){controller.enqueue(encoder.encode(`data: ${JSON.stringify({type:'delta',text})}\n\n`));await new Promise(resolve=>setTimeout(resolve,350));}controller.enqueue(encoder.encode('data: {"type":"done","truncated":false}\n\n'));controller.close();}}),{headers:{'Content-Type':'text/event-stream'}});
        }
        return originalFetch(input,init);
      };
    });
    const page=await context.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.goto(`${origin}/chat/ana`);await page.getByRole('button',{name:'Sair da conta',exact:true}).waitFor();
    const text='BOLETO\nBeneficiário: Materiais Alfa\nPagador: Empresa Beta\nBanco: Banco Teste\nValor do documento: R$ 1.250,00\nVencimento: 20/01/2027\nNúmero do documento: ABC-123';
    const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica),sheet=pdf.addPage();text.split('\n').forEach((line,i)=>sheet.drawText(line,{x:30,y:800-i*30,font,size:14}));
    const upload=async(name,mimeType,buffer)=>{await page.locator('input[type=file]').setInputFiles({name,mimeType,buffer});const response=page.waitForResponse(r=>r.url().endsWith('/api/documents')&&r.request().method()==='POST');await page.getByRole('button',{name:'Enviar',exact:true}).click();const result=await response;assert.equal(result.status(),200,await result.text());return result.json();};
    const uploaded=await upload('boleto-teste.pdf','application/pdf',Buffer.from(await pdf.save()));assert.equal(uploaded.documents[0].fields.amount,1250);
    const card=page.getByRole('region',{name:'Conferência do documento'}).first();await card.waitFor();
    assert.match(await card.innerText(),/Materiais Alfa/);assert.match(await card.innerText(),/Nenhum lançamento criado/);
    await card.getByText('Conferir e aprovar lançamento',{exact:true}).click();
    assert.equal(await card.getByRole('button',{name:'Aprovar e criar lançamento'}).isEnabled(),false);
    await card.getByRole('checkbox').check();await card.getByRole('button',{name:'Aprovar e criar lançamento'}).click();await card.getByText('Lançamento aprovado e registrado. Nenhum pagamento enviado.',{exact:true}).waitFor();
    assert.equal(await card.getByRole('button',{name:'Aprovar e criar lançamento'}).count(),0);
    await page.reload();await page.getByText('Lançamento aprovado e registrado. Nenhum pagamento enviado.',{exact:true}).waitFor();
    const canvas=createCanvas(1800,900),ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1800,900);ctx.fillStyle='black';ctx.font='32px sans-serif';text.replace('Alfa','Gama').split('\n').forEach((line,i)=>ctx.fillText(line,40,70+i*85));
    const image=await upload('boleto-imagem.png','image/png',canvas.toBuffer('image/png'));assert.equal(image.documents[0].method,'ocr');assert.equal(image.documents[0].fields.amount,1250);assert.equal(await page.locator('.am-document-review').count(),2);
    await page.locator('textarea').fill('Explique o resultado');await page.getByRole('button',{name:'Enviar',exact:true}).click();
    await page.locator('.am-chat-msg[aria-busy="true"] strong').getByText('Saldo',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Enviar',exact:true}).waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('.am-chat-msg[aria-busy="true"]'));
    const rich=page.locator('.am-chat-markdown').last();assert.equal(await rich.locator('table').count(),1);assert.equal(await rich.locator('pre code').count(),1);assert.equal(await rich.locator('hr').count(),1);assert.match(await rich.innerText(),/Literal: \*asterisco\*/);assert.equal(await page.evaluate(()=>Boolean(window.injected)),false);
    const markup=await rich.innerHTML();await page.reload();await page.locator('.am-chat-markdown table').waitFor();assert.equal(await page.locator('.am-chat-markdown').last().innerHTML(),markup);
    fs.mkdirSync('.tmp/documents-browser',{recursive:true});await page.screenshot({path:'.tmp/documents-browser/desktop.png',fullPage:true});
    await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'.tmp/documents-browser/mobile.png',fullPage:true});assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
