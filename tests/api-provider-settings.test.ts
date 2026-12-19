import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { runInThisContext } from "node:vm";
import ts from "typescript";
import { z } from "zod";
import { LocalAPISettingsStore, providerSettingsSchema, testAPISettings } from "../src/agents/providers/local-api-settings";

const secret = "sk-unit-test-only-12345678901234567890";
const settings = { provider: "openai" as const, apiKey: secret, model: "model-test" };

test("provedor local: cofre criptografado, atualização atômica e remoção sem expor chave", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "afterme-provider-"));
  try {
    const store = new LocalAPISettingsStore(directory);
    assert.equal(store.read(), undefined);
    store.save(settings);
    assert.ok(!readFileSync(path.join(directory,"ai-provider.json"),"utf8").includes(secret));
    assert.deepEqual(store.read(),settings);
    store.save({...settings,model:"another-model"});
    assert.equal(store.read()?.model,"another-model");
    store.remove(); assert.equal(store.read(),undefined);
  } finally {
    assert.equal(path.dirname(path.resolve(directory)),path.resolve(tmpdir()));
    assert.ok(path.basename(directory).startsWith("afterme-provider-"));
    rmSync(directory,{recursive:true,force:true});
  }
});

test("provedor local: schemas recusam URL arbitrária, chave multilinha e campo extra", () => {
  for(const value of [{...settings,model:"https://example.com"},{...settings,apiKey:secret+"\nheader: value"},{...settings,baseUrl:"http://localhost"},{...settings,provider:"unknown"}]) assert.equal(providerSettingsSchema.safeParse(value).success,false);
});

test("teste de conexão: consulta somente o modelo oficial, sem geração nem redirecionamento", async () => {
  const requests: {url:string;init?:RequestInit}[]=[];
  await testAPISettings(settings,async(url,init)=>{ requests.push({url:String(url),init});return Response.json({id:"model-test"}); });
  assert.equal(requests[0].url,"https://api.openai.com/v1/models/model-test");
  assert.equal(requests[0].init?.method,"GET");assert.equal(requests[0].init?.redirect,"error");
  assert.equal(requests[0].init?.body,undefined);
  await assert.rejects(testAPISettings(settings,async()=>new Response(secret,{status:401})), (error:Error)=> !error.message.includes(secret)&&error.message.includes("Chave recusada"));
});

test("NVIDIA: aceita namespace de modelo, consulta catálogo e não encaminha chave a outro host",async()=>{
  const nvidia={provider:"nvidia" as const,model:"nvidia/nemotron-test",apiKey:"nvapi-unit-fixture-123456789012345"};
  assert.equal(providerSettingsSchema.safeParse(nvidia).success,true);
  await testAPISettings(nvidia,async(url,init)=>{
    assert.equal(url,"https://integrate.api.nvidia.com/v1/models");assert.equal(init?.method,"GET");assert.equal(init?.redirect,"error");
    return Response.json({data:[{id:nvidia.model}]});
  });
  await assert.rejects(testAPISettings(nvidia,async()=>Response.json({data:[]})),/não confirmou/);
});

function handlers(options:{ enabled?:boolean; authenticated?:boolean }={}) {
  const stats={reads:0,saves:0,tests:0,removals:0};
  class Store {
    read(){stats.reads++;return settings;}
    save(value:unknown){stats.saves++;assert.deepEqual(value,settings);}
    remove(){stats.removals++;}
  }
  const dependencies:Record<string,unknown>={
    "next/headers":{cookies:async()=>({get:()=>({value:"session"})})},
    "@/lib/auth/dev-access":{DEV_ACCESS_COOKIE:"cookie",isDevAccessEnabled:()=>true,isValidDevAccessCookie:async()=>options.authenticated??true},
    "@/lib/rate-limit":{rateLimit:()=>({allowed:true})},
    "@/agents/providers/local-api-settings":{LocalAPISettingsStore:Store,localProviderSettingsEnabled:()=>options.enabled??true,providerSettingsSchema,testAPISettings:async()=>{stats.tests++;}},
    zod:{z},
  };
  const output=ts.transpileModule(readFileSync("src/app/api/settings/ai-provider/route.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const loaded={exports:{}};
  const native=createRequire(import.meta.url);
  runInThisContext(`(function(require,module,exports){${output}\n})`)((id:string)=>id in dependencies?dependencies[id]:native(id),loaded,loaded.exports);
  return {stats,api:loaded.exports as {GET:()=>Promise<Response>;POST:(request:Request)=>Promise<Response>;DELETE:(request:Request)=>Promise<Response>}};
}
const request=(action="save",origin="http://localhost")=>new Request("http://localhost/api/settings/ai-provider",{method:"POST",headers:{Origin:origin},body:JSON.stringify({action,provider:"openai",model:"model-test",apiKey:""})});

test("API do provedor: sem autenticação, produção/Supabase e origem cruzada não acessam o cofre",async()=>{
  for(const options of [{authenticated:false},{enabled:false}]){
    const {api,stats}=handlers(options);
    const status=options.authenticated===false?401:409;
    assert.equal((await api.GET()).status,status);assert.equal((await api.POST(request())).status,status);assert.equal((await api.DELETE(request())).status,status);
    assert.deepEqual(stats,{reads:0,saves:0,tests:0,removals:0});
  }
  const {api,stats}=handlers();
  assert.equal((await api.POST(request("save","https://cross-site.test"))).status,403);
  assert.equal((await api.DELETE(request("save","https://cross-site.test"))).status,403);
  assert.equal(stats.saves,0);assert.equal(stats.removals,0);
});

test("API do provedor: status nunca retorna segredo; chave vazia mantém atual; testar não salva",async()=>{
  const {api,stats}=handlers();
  const status=await api.GET();assert.equal(status.status,200);assert.ok(!(await status.text()).includes(secret));
  const save=await api.POST(request());assert.equal(save.status,200);assert.ok(!(await save.text()).includes(secret));assert.equal(stats.saves,1);
  assert.equal((await api.POST(request("test"))).status,200);assert.equal(stats.tests,1);assert.equal(stats.saves,1);
});

test("API: trocar OpenAI por NVIDIA exige chave do destino, sem reutilização cruzada",async()=>{
  const previous=process.env.NVIDIA_API_KEY;delete process.env.NVIDIA_API_KEY;
  try{
    const {api,stats}=handlers();
    const response=await api.POST(new Request("http://localhost/api/settings/ai-provider",{method:"POST",headers:{Origin:"http://localhost"},body:JSON.stringify({action:"test",provider:"nvidia",model:"nvidia/nemotron-test",apiKey:""})}));
    assert.equal(response.status,400);assert.equal(stats.tests,0);assert.equal(stats.saves,0);
  }finally{if(previous===undefined)delete process.env.NVIDIA_API_KEY;else process.env.NVIDIA_API_KEY=previous;}
});
