import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { NvidiaChatProvider } from "../src/agents/providers/nvidia-chat-provider";
import { AIProviderError } from "../src/agents/providers/errors";
import { createProvider, isAIConfigured } from "../src/agents/providers/provider-registry";
import { imageModel, modelForRoute } from "../src/agents/providers/model-router";
import type { ModelStreamEvent } from "../src/agents/core/contracts";
import { runEmployeeTurn, type EngineEvent } from "../src/agents/engine/employee-engine";

const model="nvidia/model-test",secret="nvapi-fixture-not-a-real-key";
const collect=async(stream:AsyncIterable<ModelStreamEvent>)=>{const result:ModelStreamEvent[]=[];for await(const event of stream)result.push(event);return result;};
function sse(chunks:unknown[],done=true) {
  const text=chunks.map(chunk=>`data: ${JSON.stringify(chunk)}\r\n\r\n`).join("")+(done?"data: [DONE]\r\n\r\n":"");
  const bytes=new TextEncoder().encode(text);
  return new Response(new ReadableStream({start(controller){for(let index=0;index<bytes.length;index+=7)controller.enqueue(bytes.slice(index,index+7));controller.close();}}),{headers:{"Content-Type":"text/event-stream"}});
}

test("NVIDIA: texto e saída estruturada usam endpoint correto, schema e validação local",async()=>{
  const bodies:Record<string,unknown>[]=[];
  const provider=new NvidiaChatProvider(model,secret,async(url,init)=>{
    assert.equal(url,"https://integrate.api.nvidia.com/v1/chat/completions");assert.equal(init?.redirect,"error");
    const body=JSON.parse(String(init?.body));bodies.push(body);
    assert.ok(!("instructions" in body));assert.ok(!("max_output_tokens" in body));
    assert.equal(body.reasoning_effort,"none");
    return Response.json({id:"nvidia-run",choices:[{message:{content:bodies.length===1?"Olá":"{\"answer\":42}"},finish_reason:"stop"}],usage:{prompt_tokens:11,completion_tokens:5}});
  });
  const text=await provider.generateText({system:"Regras",prompt:"Oi"});assert.equal(text.text,"Olá");assert.equal(text.providerRequestId,"nvidia-run");assert.equal(text.usage?.input,11);
  assert.deepEqual(await provider.generateStructured({system:"Regras",prompt:"JSON",schema:z.object({answer:z.number()})}),{answer:42});
  assert.equal((bodies[1].response_format as {type:string}).type,"json_schema");
  await assert.rejects(provider.generateStructured({system:"",prompt:"",schema:z.object({other:z.string()})}), (error:AIProviderError)=>error.code==="invalid_response");
});

test("NVIDIA: streaming fragmentado preserva tools, resultados, uso e não expõe reasoning_content",async()=>{
  let sent:Record<string,unknown>={};
  const provider=new NvidiaChatProvider(model,secret,async(_url,init)=>{
    sent=JSON.parse(String(init?.body));
    return sse([
      {id:"run-tools",choices:[{delta:{reasoning_content:"PRIVATE_REASONING",content:"Vou conferir. "}}]},
      {choices:[{delta:{tool_calls:[{index:0,id:"call-1",function:{name:"consultar_",arguments:"{"}}]}}]},
      {choices:[{delta:{tool_calls:[{index:0,function:{name:"despesas",arguments:"}"}}]},finish_reason:"tool_calls"}]},
      {choices:[],usage:{prompt_tokens:25,completion_tokens:12}},
    ]);
  });
  const events=await collect(provider.streamTurn({system:"Regras",messages:[{role:"tool_request",content:"",calls:[{id:"old-call",name:"consultar_despesas",arguments:"{}"}]},{role:"tool_result",callId:"old-call",content:"{}"}],tools:[{name:"consultar_despesas",description:"Ler",parameters:{type:"object"}}]}));
  assert.ok(!JSON.stringify(events).includes("PRIVATE_REASONING"));
  assert.deepEqual(events.find(event=>event.type==="tool_call"),{type:"tool_call",call:{id:"call-1",name:"consultar_despesas",arguments:"{}"}});
  const final=events.at(-1);assert.equal(final?.type,"completed");if(final?.type==="completed"){assert.equal(final.usage?.input,25);assert.equal(final.providerRequestId,"run-tools");}
  const messages=sent.messages as Record<string,unknown>[];assert.equal(messages[2].role,"tool");assert.equal(messages[2].tool_call_id,"old-call");
});

test("NVIDIA: stream interrompido, chamada inválida ou truncada não executa ferramentas",async()=>{
  for(const kind of ["disconnected","invalid","truncated"]){
    const provider=new NvidiaChatProvider(model,secret,async()=>sse([{choices:[{delta:{tool_calls:[{index:0,id:"call",function:{name:"consultar_despesas",arguments:"{"}}]},finish_reason:kind==="truncated"?"length":"tool_calls"}]}],kind!=="disconnected"));
    const received:ModelStreamEvent[]=[];
    try{for await(const event of provider.streamTurn({system:"",messages:[]}))received.push(event);assert.equal(kind,"truncated");}
    catch(error){assert.ok(error instanceof AIProviderError);assert.notEqual(kind,"truncated");}
    assert.ok(!received.some(event=>event.type==="tool_call"));
    if(kind==="truncated")assert.deepEqual(received.at(-1),{type:"completed",providerRequestId:undefined,truncated:true});
  }
});

test("NVIDIA: erros HTTP não retornam corpo com segredos e respeitam cancelamento",async()=>{
  for(const [status,code]of [[401,"authentication"],[404,"model_not_found"],[429,"rate_limited"],[500,"unavailable"]]as const){
    const provider=new NvidiaChatProvider(model,secret,async()=>new Response(secret,{status}));
    await assert.rejects(provider.generateText({system:"",prompt:""}),(error:AIProviderError)=>error.code===code&&!JSON.stringify(error).includes(secret));
  }
  const controller=new AbortController();controller.abort();
  const provider=new NvidiaChatProvider(model,secret,async(_url,init)=>{init?.signal?.throwIfAborted();return Response.json({});});
  await assert.rejects(provider.generateText({system:"",prompt:"",signal:controller.signal}),(error:AIProviderError)=>error.code==="aborted");
});

test("NVIDIA: seleção por ambiente não reutiliza modelos nem imagem OpenAI",()=>{
  const keys=["AI_PROVIDER","NVIDIA_API_KEY","NVIDIA_MODEL","NVIDIA_MODEL_CHAT","OPENAI_MODEL_IMAGE"];
  const before=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
  try{
    process.env.AI_PROVIDER="nvidia";process.env.NVIDIA_API_KEY=secret;process.env.NVIDIA_MODEL=model;delete process.env.NVIDIA_MODEL_CHAT;
    process.env.OPENAI_MODEL_IMAGE="image-openai";
    assert.equal(isAIConfigured(),true);assert.equal(createProvider(model).key,"nvidia");assert.equal(modelForRoute("chat"),model);assert.equal(imageModel(),undefined);
  }finally{for(const key of keys)if(before[key]===undefined)delete process.env[key];else process.env[key]=before[key];}
});

test("NVIDIA integrado ao motor: proposta estruturada chama ferramenta e devolve resultado ao modelo",async()=>{
  let requests=0,executions=0,runs=0;
  const provider=new NvidiaChatProvider(model,secret,async(_url,init)=>{
    requests++;
    if(requests===1)return sse([{id:"turn-1",choices:[{delta:{tool_calls:[{index:0,id:"read-1",function:{name:"read_fixture",arguments:"{}"}}]},finish_reason:"tool_calls"}]}]);
    const body=JSON.parse(String(init?.body));
    assert.ok(body.messages.some((message:{role:string;tool_call_id?:string})=>message.role==="tool"&&message.tool_call_id==="read-1"));
    return sse([{id:"turn-2",choices:[{delta:{content:"Resultado confirmado."},finish_reason:"stop"}]}]);
  });
  const events:EngineEvent[]=[];
  for await(const event of runEmployeeTurn({provider,system:"Apenas leitura",messages:[{role:"user",content:"Consultar"}],tools:[{name:"read_fixture",description:"Consulta",label:"Lendo fixture",schema:z.object({}).strict(),execute:async()=>{executions++;return{total:42};}}],recorder:{start:async()=>({finish:async()=>{runs++;}})}}))events.push(event);
  assert.equal(executions,1);assert.equal(requests,2);assert.equal(runs,2);
  assert.ok(events.some(event=>event.type==="done"&&event.text==="Resultado confirmado."&&event.tools.includes("read_fixture")));
});
