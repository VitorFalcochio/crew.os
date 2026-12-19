import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { chromium } from 'playwright';

const origin = process.env.PHASE0_BASE_URL || 'http://localhost:3000';

test('Configurações: salvar provedor local, ocultar chave, ativar modelo e remover', { timeout: 120000 }, async () => {
  // Never replace the developer's real provider configuration during a browser test.
  assert.equal(fs.existsSync('.crewos-data/ai-provider.json'),false,'remova/guarde a configuração local antes de executar este teste isolado');
  const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE&&{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE})});
  const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
  context.setDefaultTimeout(15000);
  let page;
  try {
    const line=fs.readFileSync('.env.local','utf8').split(/\r?\n/).find(value=>value.startsWith('AFTERME_ACCESS_PASSWORD='));
    const password=process.env.AFTERME_ACCESS_PASSWORD||line?.slice(line.indexOf('=')+1).trim().replace(/^['"]|['"]$/g,'');
    assert.ok(password,'exige acesso local configurado');
    await context.addCookies([{name:'afterme_dev_access',value:crypto.createHmac('sha256',password).update('afterme-dev-access-v1').digest('hex'),url:origin,httpOnly:true,sameSite:'Lax'}]);
    await context.route('**/api/integrations/google/status',route=>route.fulfill({json:{connected:false}}));
    page=await context.newPage();
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.goto(`${origin}/configuracoes?tab=provedor`);
    await page.getByRole('button',{name:'Salvar provedor',exact:true}).waitFor();
    const section=page.locator('#provedor-api');
    await section.getByLabel(/^Modelo/).fill('model-browser-fixture');
    await section.getByLabel(/^Chave de API/).fill('sk-browser-fixture-only-123456789012345');
    assert.equal(await section.getByLabel(/^Chave de API/).getAttribute('type'),'password');
    await section.getByRole('button',{name:'Salvar provedor',exact:true}).click();
    await section.getByText('Provedor salvo. O modelo será usado nas próximas mensagens.',{exact:true}).waitFor();
    assert.equal(await section.getByLabel(/^Chave de API/).inputValue(),'');
    const status=await page.request.get(`${origin}/api/settings/ai-provider`);
    const payload=await status.json();assert.equal(payload.configured,true);assert.equal(payload.model,'model-browser-fixture');assert.ok(!JSON.stringify(payload).includes('sk-browser'));
    assert.ok(!fs.readFileSync('.crewos-data/ai-provider.json','utf8').includes('sk-browser'));
    const capabilities=await page.request.get(`${origin}/api/chat/capabilities`);
    assert.equal((await capabilities.json()).ai,true);
    await page.reload();await section.getByRole('button',{name:'Salvar provedor',exact:true}).waitFor();
    assert.equal(await section.getByLabel(/^Modelo/).inputValue(),'model-browser-fixture');
    assert.equal(await section.getByLabel(/^Chave de API/).inputValue(),'');
    fs.mkdirSync('.tmp/api-provider-browser',{recursive:true});
    await section.screenshot({path:'.tmp/api-provider-browser/desktop.png'});
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await section.screenshot({path:'.tmp/api-provider-browser/mobile.png'});
    await section.getByRole('button',{name:'Remover configuração local',exact:true}).click();
    await section.getByText(/Configuração local removida/).waitFor();
    assert.equal(fs.existsSync('.crewos-data/ai-provider.json'),false);
    // Switching provider cannot reuse OpenAI's credential. Save a synthetic NVIDIA config only.
    await section.getByLabel('Provedor',{exact:true}).selectOption('nvidia');
    assert.match(await section.getByLabel(/^Modelo/).inputValue(),/^nvidia\//);
    assert.equal(await section.getByLabel(/^Chave de API/).inputValue(),'');
    await section.getByLabel(/^Chave de API/).fill('nvapi-browser-fixture-only-123456789012345');
    await section.getByRole('button',{name:'Salvar provedor',exact:true}).click();
    await section.getByText('Provedor salvo. O modelo será usado nas próximas mensagens.',{exact:true}).waitFor();
    const nvidiaStatus=await page.request.get(`${origin}/api/settings/ai-provider`);
    const nvidia=await nvidiaStatus.json();assert.equal(nvidia.provider,'nvidia');assert.match(nvidia.model,/^nvidia\//);assert.ok(!JSON.stringify(nvidia).includes('nvapi-browser'));
    await page.reload();await section.getByRole('button',{name:'Salvar provedor',exact:true}).waitFor();
    assert.equal(await section.getByLabel('Provedor',{exact:true}).inputValue(),'nvidia');
    assert.equal(await section.getByLabel(/^Chave de API/).inputValue(),'');
    await page.setViewportSize({width:1440,height:1000});
    await section.screenshot({path:'.tmp/api-provider-browser/nvidia-desktop.png'});
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await section.screenshot({path:'.tmp/api-provider-browser/nvidia-mobile.png'});
    await section.getByRole('button',{name:'Remover configuração local',exact:true}).click();
    await section.getByText(/Configuração local removida/).waitFor();
    assert.equal(fs.existsSync('.crewos-data/ai-provider.json'),false);
    assert.deepEqual(errors,[]);
  } finally {
    // Remove only the synthetic record created by this test, never any existing user configuration.
    if(page&&fs.existsSync('.crewos-data/ai-provider.json')) await page.request.delete(`${origin}/api/settings/ai-provider`,{headers:{Origin:origin}}).catch(()=>{});
    await browser.close();
  }
});
