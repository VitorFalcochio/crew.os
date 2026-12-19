import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { chromium } from 'playwright';

const origin=process.env.PHASE0_BASE_URL||'http://localhost:3000';
test('Geral: uma resposta, plano compacto, menção única, encaminhamento e sessão revogada', {timeout:150000},async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE&&{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE})});
  const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});context.setDefaultTimeout(20000);
  try{
    const line=fs.readFileSync('.env.local','utf8').split(/\r?\n/).find(value=>value.startsWith('AFTERME_ACCESS_PASSWORD='));
    const password=process.env.AFTERME_ACCESS_PASSWORD||line?.slice(line.indexOf('=')+1).trim().replace(/^['"]|['"]$/g,'');assert.ok(password);
    await context.addCookies([{name:'afterme_dev_access',value:crypto.createHmac('sha256',password).update('afterme-dev-access-v1').digest('hex'),url:origin,httpOnly:true,sameSite:'Lax'}]);
    await context.route('**/api/integrations/google/status',route=>route.fulfill({json:{connected:false}}));
    await context.route('**/api/chat/capabilities',route=>route.fulfill({json:{ai:true,image:false,email:false}}));
    let coordinations=0,interpretations=0,taskCalls=0,kind='response';const employeeCalls=[];
    let release;let pendingStarted;const started=new Promise(resolve=>{pendingStarted=resolve;});const gate=new Promise(resolve=>{release=resolve;});
    await context.route('**/api/chat/interpret',route=>{interpretations++;return route.fulfill({json:{intent:'ask',employeeIds:['ana']}});});
    await context.route('**/api/tasks',route=>{if(route.request().method()==='POST'){taskCalls++;return route.fulfill({json:{data:{}}});}return route.continue();});
    await context.route('**/api/employees/*/chat',route=>{
      if(route.request().method()!=='POST')return route.fulfill({json:{stored:false,messages:[]}});
      employeeCalls.push(route.request().url());
      return route.fulfill({contentType:'text/event-stream',body:'data: {"type":"delta","text":"Resposta exclusiva da Ana."}\n\ndata: {"type":"done","truncated":false}\n\n'});
    });
    await context.route('**/api/chat/coordinator',async route=>{
      coordinations++;const input=route.request().postDataJSON();
      if(kind==='error')return route.fulfill({status:503,json:{error:'unavailable'}});
      if(kind==='invalid')return route.fulfill({json:{intent:'ask',employeeIds:['ana','carlos','julia']}});
      const payload={kind:kind==='pending'?'response':kind,text:kind==='response'?'Como posso ajudar a organizar sua próxima atividade?':kind==='plan'?'Organizei os próximos passos em uma proposta integrada.':kind==='pending'?'LATE_COORDINATOR_SECRET':'Esta solicitação pode ser encaminhada à especialidade indicada abaixo.',objective:kind==='plan'?'Planejar caixa e compras':'Consultar despesas',
        participants:kind==='plan'?[{employeeId:'ana',responsibility:'Levantar a previsão de caixa'},{employeeId:'carlos',responsibility:'Organizar prazos de compra'}]:kind==='route'?[{employeeId:'ana',responsibility:'Analisar as despesas cadastradas'}]:[],
        questions:kind==='plan'?['Qual é o prazo e o orçamento?']:[],approvals:kind==='plan'?['Revisar compras antes de qualquer contratação']:[],requestText:input.message};
      if(kind==='pending'){pendingStarted();await gate;}
      await route.fulfill({json:payload});
    });
    const page=await context.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.goto(`${origin}/chat`);await page.getByRole('button',{name:'Sair da conta',exact:true}).waitFor();
    const send=async text=>{await page.locator('textarea').fill(text);await page.getByRole('button',{name:'Enviar',exact:true}).click();};
    await send('Quero organizar minha empresa');
    await page.waitForURL('**/chat/geral');
    await page.getByText('Como posso ajudar a organizar sua próxima atividade?',{exact:true}).waitFor();
    assert.equal(coordinations,1);assert.equal(employeeCalls.length,0);assert.equal(interpretations,0);assert.equal(taskCalls,0);
    assert.equal(await page.locator('ol.am-chat-thread > li[data-author="employee"]').count(),1);
    kind='plan';await send('Planeje o caixa e as compras da próxima semana');
    const plan=page.getByRole('region',{name:'Proposta de planejamento'});await plan.getByText('Planejar caixa e compras',{exact:true}).waitFor();
    assert.equal(coordinations,2);assert.equal(employeeCalls.length,0);assert.equal(taskCalls,0);
    assert.equal(await plan.locator('.am-coordinator-plan__people > li').count(),2);
    assert.ok(!(await plan.innerText()).includes('Júlia'));assert.match(await plan.innerText(),/Nenhuma atividade foi iniciada/);
    assert.equal(await page.locator('ol.am-chat-thread > li[data-author="employee"]').count(),2);
    fs.mkdirSync('.tmp/coordinator-browser',{recursive:true});await page.screenshot({path:'.tmp/coordinator-browser/desktop.png'});
    await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'.tmp/coordinator-browser/mobile.png'});
    await page.setViewportSize({width:1440,height:1000});
    await send('@Ana consulte as despesas');await page.getByText('Resposta exclusiva da Ana.',{exact:true}).waitFor();
    assert.equal(employeeCalls.length,1);assert.match(employeeCalls[0],/\/employees\/ana\/chat$/);assert.equal(coordinations,2);assert.equal(interpretations,0);
    kind='response';await send('@todos me ajudem');await page.waitForFunction(()=>document.querySelectorAll('ol.am-chat-thread > li[data-author="employee"]').length===4);
    assert.equal(coordinations,3);assert.equal(employeeCalls.length,1);assert.equal(taskCalls,0);
    for(const [index,failure] of ['error','invalid'].entries()){
      kind=failure;await send('Preciso organizar outro assunto');
      await page.waitForFunction(count=>document.querySelectorAll('ol.am-chat-thread > li[data-author="employee"]').length===count,5+index);
      assert.equal(employeeCalls.length,1);assert.equal(taskCalls,0);
    }
    kind='route';await send('Preciso analisar minhas despesas');
    await page.getByRole('button',{name:'Continuar com Ana',exact:true}).click();await page.waitForURL('**/chat/ana');
    await page.getByText('Resposta exclusiva da Ana.',{exact:true}).waitFor();assert.equal(employeeCalls.length,2);assert.ok(employeeCalls.every(url=>url.endsWith('/employees/ana/chat')));assert.equal(taskCalls,0);
    await page.goto(`${origin}/chat/geral`);await page.getByRole('button',{name:'Sair da conta',exact:true}).waitFor();
    kind='pending';await send('Organize outro plano');await started;
    const other=await context.newPage();await other.goto(origin);
    await other.evaluate(()=>{for(const key of Object.keys(localStorage))if(key==='crewos-chat-session-v2'||key.startsWith('crewos-employee-chats-v2'))localStorage.removeItem(key);});
    await page.getByRole('button',{name:'Sair da conta',exact:true}).waitFor({state:'hidden'});
    const response=page.waitForResponse(response=>response.url().endsWith('/api/chat/coordinator'));release();await response;await page.waitForTimeout(200);
    assert.ok(!(await page.locator('body').innerText()).includes('LATE_COORDINATOR_SECRET'));
    assert.equal(await page.evaluate(()=>localStorage.getItem('crewos-chat-session-v2')),null);assert.equal(taskCalls,0);assert.deepEqual(errors,[]);
  }finally{await browser.close();}
});
