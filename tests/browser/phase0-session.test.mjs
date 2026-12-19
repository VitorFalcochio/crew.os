import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { chromium } from 'playwright';

const origin = process.env.PHASE0_BASE_URL || 'http://localhost:3000';
const sessionKey = 'crewos-chat-session-v2';
const cachePrefix = 'crewos-employee-chats-v2';

// Isolated browser context; synthetic local workspaces only. No model or integration traffic.
test('Fase 0 navegador: conta, organização, outra aba, resposta atrasada e logout', { timeout: 180000 }, async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE && { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }) });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  try {
    let password = process.env.AFTERME_ACCESS_PASSWORD;
    if (!password && fs.existsSync('.env.local')) {
      const line = fs.readFileSync('.env.local', 'utf8').split(/\r?\n/).find((value) => value.startsWith('AFTERME_ACCESS_PASSWORD='));
      password = line?.slice(line.indexOf('=') + 1).trim().replace(/^['"]|['"]$/g, '');
    }
    if (password) await context.addCookies([{ name: 'afterme_dev_access', value: crypto.createHmac('sha256', password).update('afterme-dev-access-v1').digest('hex'), url: origin, httpOnly: true, sameSite: 'Lax' }]);
    await context.route('**/api/integrations/google/status', (route) => route.fulfill({ json: { connected: false } }));
    await context.route('**/api/chat/capabilities', (route) => route.fulfill({ json: { ai: true } }));
    const page = await context.newPage();
    const errors = [];
    context.on('page', (tab) => tab.on('pageerror', (error) => errors.push(error.message)));
    page.on('pageerror', (error) => errors.push(error.message));
    const ready = async (tab) => {
      await tab.waitForFunction((key) => Boolean(localStorage.getItem(key)), sessionKey, { timeout: 20000 }).catch(async (error) => {
        console.info('Browser boundary diagnostic', { url: tab.url(), ...(await tab.evaluate(() => ({ keys: Object.keys(localStorage), screen: document.body.innerText.slice(0, 250) }))) });
        console.info('Browser errors', errors);
        throw error;
      });
      await tab.getByRole('button', { name: 'Sair da conta', exact: true }).waitFor();
      assert.equal(await tab.evaluate((key) => JSON.parse(localStorage.getItem(key)).scope.startsWith('["local",'), sessionKey), true, 'execute against the local development app, never a real tenant');
    };
    const seed = async (tab, text) => {
      await tab.evaluate(({ sessionKey, cachePrefix, text }) => {
        const session = JSON.parse(localStorage.getItem(sessionKey));
        localStorage.setItem(`${cachePrefix}:${session.scope}:${session.epoch}`, JSON.stringify({ ana: [{ id: 'private-fixture', from: 'user', text, at: new Date().toISOString() }] }));
      }, { sessionKey, cachePrefix, text });
      await tab.reload(); await ready(tab);
      await tab.getByText(text, { exact: true }).first().waitFor();
    };
    await page.goto(`${origin}/chat/ana`); await ready(page);
    await page.evaluate(() => localStorage.setItem('crewos-employee-chats-v1', '{"ana":[{"text":"LEGACY_PRIVATE"}]}'));
    await page.reload(); await ready(page);
    assert.equal(await page.evaluate(() => localStorage.getItem('crewos-employee-chats-v1')), null);
    // Phase 1: real deterministic skills through the actual chat API, without model traffic.
    await page.evaluate(() => {
      const workspace = JSON.parse(localStorage.getItem('crewos-local-workspace-v1'));
      const due = new Date(); due.setDate(due.getDate() + 3);
      workspace.state.financialEntries = [{ id:'runtime-browser-fixture', direction:'payable', counterparty:'Fornecedor sintético', description:'Conta de teste', amount:100, paidAmount:0,
        dueDate:due.toISOString().slice(0,10), status:'open', category:'Fixture Runtime', sourceDocumentIds:[], createdAt:new Date().toISOString() }];
      localStorage.setItem('crewos-local-workspace-v1',JSON.stringify(workspace));
    });
    await page.reload(); await ready(page);
    const expensesResponse = page.waitForResponse((response) => response.url().endsWith('/api/employees/ana/chat') && response.request().method()==='POST');
    await page.getByRole('button',{name:'Consultar despesas',exact:true}).first().click();
    const expenses = await expensesResponse;
    assert.equal(expenses.status(),200);
    assert.match(await expenses.text(),/Fixture Runtime/);
    await page.getByText('Despesas por categoria',{exact:true}).first().waitFor();
    // Suggestions disappear after the first turn; reload an empty scoped thread for the second skill.
    await page.evaluate(({ sessionKey,cachePrefix }) => {
      const session=JSON.parse(localStorage.getItem(sessionKey));
      localStorage.removeItem(`${cachePrefix}:${session.scope}:${session.epoch}`);
    },{sessionKey,cachePrefix});
    await page.reload(); await ready(page);
    const cashResponse = page.waitForResponse((response) => response.url().endsWith('/api/employees/ana/chat') && response.request().method()==='POST');
    await page.getByRole('button',{name:'Analisar fluxo de caixa',exact:true}).first().click();
    const cash=await cashResponse;
    assert.equal(cash.status(),200);
    assert.match(await cash.text(),/Entradas e saídas previstas/);
    await seed(page, 'PRIVATE_ACCOUNT_A');
    const other = await context.newPage();
    await other.goto(`${origin}/chat/ana`); await ready(other);
    await other.getByText('PRIVATE_ACCOUNT_A', { exact: true }).first().waitFor();

    // Same organization, different account, same employee IDs.
    await page.evaluate(() => {
      const workspace = JSON.parse(localStorage.getItem('crewos-local-workspace-v1'));
      const account = JSON.parse(localStorage.getItem('crewos-local-account-v1'));
      workspace.account = { name: 'Conta B', email: 'b@phase0.test' };
      account.email = workspace.account.email; account.name = workspace.account.name;
      localStorage.setItem('crewos-local-workspace-v1', JSON.stringify(workspace));
      localStorage.setItem('crewos-local-account-v1', JSON.stringify(account));
      localStorage.setItem('crewos-local-session-v1', account.email);
    });
    await page.reload(); await ready(page);
    await page.waitForFunction(() => !document.body.textContent.includes('PRIVATE_ACCOUNT_A'));
    await other.waitForFunction(() => !document.body.textContent.includes('PRIVATE_ACCOUNT_A'));
    assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage))).includes('PRIVATE_ACCOUNT_A'));

    // Same account, different organization identity; organization display names are irrelevant.
    await seed(page, 'PRIVATE_TENANT_A');
    await page.evaluate(() => {
      const workspace = JSON.parse(localStorage.getItem('crewos-local-workspace-v1'));
      workspace.createdAt = '2099-01-01T00:00:00.000Z'; workspace.company.name = 'Tenant B';
      localStorage.setItem('crewos-local-workspace-v1', JSON.stringify(workspace));
    });
    await page.reload(); await ready(page);
    await page.waitForFunction(() => !document.body.textContent.includes('PRIVATE_TENANT_A'));

    let received;
    const requestReceived = new Promise((resolve) => { received = resolve; });
    let release;
    const responseReleased = new Promise((resolve) => { release = resolve; });
    await page.route('**/api/employees/ana/chat', async (route) => {
      if (route.request().method() !== 'POST') return route.fulfill({ json: { stored: false, messages: [] } });
      received(); await responseReleased;
      await route.fulfill({ contentType: 'text/event-stream', body: 'data: {"type":"delta","text":"LATE_PRIVATE_RESPONSE"}\n\ndata: {"type":"done","truncated":false}\n\n' });
    });
    await page.locator('textarea').fill('Qual a situação de hoje?');
    await page.getByRole('button', { name: 'Enviar', exact: true }).click();
    await requestReceived;
    await other.evaluate(({ sessionKey, cachePrefix }) => {
      for (const key of Object.keys(localStorage)) if (key === sessionKey || key.startsWith(cachePrefix)) localStorage.removeItem(key);
    }, { sessionKey, cachePrefix });
    await page.getByRole('button', { name: 'Sair da conta', exact: true }).waitFor({ state: 'hidden' });
    release();
    await page.waitForResponse((response) => response.url().endsWith('/api/employees/ana/chat') && response.request().method() === 'POST');
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), sessionKey), null);
    assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage))).includes('LATE_PRIVATE_RESPONSE'));
    assert.ok(!(await page.locator('body').innerText()).includes('LATE_PRIVATE_RESPONSE'));

    await page.reload(); await ready(page);
    fs.mkdirSync('.tmp/phase0-browser', { recursive: true });
    await page.screenshot({ path: path.join('.tmp/phase0-browser', 'chat-desktop.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: path.join('.tmp/phase0-browser', 'chat-mobile.png') });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByRole('button', { name: 'Sair da conta', exact: true }).click();
    await page.waitForURL('**/acesso');
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), sessionKey), null);
    await page.goBack();
    assert.ok(!(await page.locator('body').innerText()).includes('PRIVATE_ACCOUNT_A'));
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
