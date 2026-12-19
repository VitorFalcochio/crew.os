import test from "node:test";
import assert from "node:assert/strict";
import { asUser, createMigratedDatabase } from "./pglite-supabase";
import { executeRuntimeTask, type ExecutionStore, type RuntimeTask } from "../../src/agents/runtime/execute";
import { financeDeliveryTools } from "../../src/agents/tools/finance-delivery-tools";
import { anaFinanceiroBrain } from "../../src/agents/brains/ana-financeiro";

const A = "aaaaaaaa-1111-4111-8111-111111111111", B = "bbbbbbbb-1111-4111-8111-111111111111";
const U = "aaaaaaaa-2222-4222-8222-222222222222", V = "bbbbbbbb-2222-4222-8222-222222222222";
const E = "aaaaaaaa-3333-4333-8333-333333333333", T = "aaaaaaaa-4444-4444-8444-444444444444";
async function world() {
  const db = await createMigratedDatabase();
  await db.exec(`insert into auth.users(id,email) values ('${U}','a@test.local'),('${V}','b@test.local');
    insert into organizations(id,name,slug,owner_id) values ('${A}','A','runtime-a','${U}'),('${B}','B','runtime-b','${V}');
    insert into organization_members(organization_id,user_id,role) values ('${A}','${U}','owner'),('${B}','${V}','owner');
    insert into digital_employees(id,organization_id,name,role_name,department,seniority,description,monthly_price,configuration) values ('${E}','${A}','Ana','Analista','Financeiro','pleno','x',0,'{"brainKey":"ana-financeiro"}');
    insert into tasks(id,organization_id,employee_id,created_by,title,description,priority,requires_approval,skill_id,skill_version,skill_input) values ('${T}','${A}','${E}','${U}','Despesas','Consultar despesas','media',false,'consultar_despesas','1.0.0','{}');`);
  const admin = (sql: string, args: unknown[] = []) => asUser(db, null, (tx) => tx.query(sql, args), "service_role");
  const claim = (origin = "chat") => admin("select * from claim_skill_execution($1,$2,$3,$4)", [A,T,U,origin]);
  return { db, admin, claim };
}

test("runtime SQL: chat e worker compartilham proprietário; snapshot, token e resultado controlam conclusão", async () => {
  const { db, admin, claim } = await world();
  try {
    const first = (await claim()).rows[0] as { id: string; owner_token: string };
    assert.ok(first.id);
    assert.equal((await claim("worker")).rows.length, 0);
    for (const update of ["skill_version='2.0.0'", "skill_input='{\"x\":1}'", "skill_id='analisar_fluxo_de_caixa'", `created_by='${V}'`])
      await assert.rejects(admin(`update tasks set ${update} where id='${T}'`), /immutable|Task requester is not authorized/);
    await assert.rejects(admin(`update tasks set status='concluida' where id='${T}'`), /validated skill/);
    await assert.rejects(admin("update skill_executions set status='succeeded'"), /permission denied/);
    const finish = (token: string, output: unknown) => admin("select finish_skill_execution($1,$2,$3,'succeeded',$4,null,$5)", [A,first.id,token,output,["consultar_despesas"]]);
    await assert.rejects(finish(crypto.randomUUID(), { fonte: "x", categorias: [] }), /ownership/);
    await assert.rejects(finish(first.owner_token, {}), /Invalid skill output/);
    await finish(first.owner_token, { fonte: "x", categorias: [{ category: "x", count: 1, total: 10, paid: 0, pending: 10 }] });
    assert.equal((await db.query<{status:string}>("select status from tasks where id=$1", [T])).rows[0].status, "concluida");
    await assert.rejects(finish(first.owner_token, {}), /ownership/);
    assert.equal((await db.query("select * from activities where task_id=$1 and activity_type='skill_execution'", [T])).rows.length, 1);
  } finally { await db.close(); }
});

test("runtime SQL: tenant B, viewer, permissão revogada e aprovação pendente não executam", async () => {
  const { db, admin, claim } = await world();
  try {
    await assert.rejects(admin("select * from claim_skill_execution($1,$2,$3,'worker')", [B,T,V]), /permission denied/i);
    await assert.rejects(asUser(db,U,(tx)=>tx.query("select * from claim_skill_execution($1,$2,$3,'chat')", [A,T,U])), /permission denied/i);
    await db.query("update organization_members set role='viewer' where user_id=$1", [U]);
    await assert.rejects(claim(), /permission denied/i);
    await db.query("update organization_members set role='owner' where user_id=$1", [U]);
    const execution = (await claim()).rows[0] as { id:string; owner_token:string };
    await db.query("insert into employee_permissions(organization_id,employee_id,capability,allowed) values($1,$2,'finance.accountsPayable.list',false)", [A,E]);
    await assert.rejects(admin("select finish_skill_execution($1,$2,$3,'succeeded',$4,null,$5)", [A,execution.id,execution.owner_token,{fonte:"x",categorias:[]},["consultar_despesas"]]), /permission or task state/);
    assert.equal((await db.query<{status:string}>("select status from tasks where id=$1",[T])).rows[0].status,"executando");
    assert.equal((await asUser(db,V,(tx)=>tx.query("select * from skill_executions"))).rows.length,0);
    await db.query("delete from employee_permissions where organization_id=$1",[A]);
    await db.query("insert into approvals(organization_id,task_id,employee_id,action_type,title,description,risk_level) values($1,$2,$3,'read_review','Revisão','Aprovação existente','baixo')",[A,T,E]);
    await assert.rejects(claim(), /awaiting approval/);
    await assert.rejects(admin("select finish_skill_execution($1,$2,$3,'succeeded',$4,null,$5)", [A,execution.id,execution.owner_token,{fonte:"x",categorias:[{category:"x"}]},["consultar_despesas"]]), /permission or task state/);
  } finally { await db.close(); }
});

test("runtime ponta a ponta local: ferramentas reais, propriedade SQL e conclusão persistida para chat/worker", async () => {
  const { db, admin } = await world();
  try {
    let calls = 0;
    const store: ExecutionStore = {
      authorize: async () => {
        const result = await db.query("select 1 from organization_members where organization_id=$1 and user_id=$2 and role='owner'", [A,U]);
        assert.equal(result.rows.length,1);
      },
      claim: async (task,origin) => {
        const row = (await admin("select * from claim_skill_execution($1,$2,$3,$4)",[A,task.id,U,origin])).rows[0] as {id:string;owner_token:string;correlation_id:string}|undefined;
        return row ? {id:row.id,token:row.owner_token,correlationId:row.correlation_id}:null;
      },
      finish: async (_task,claim,result) => { await admin("select finish_skill_execution($1,$2,$3,$4,$5,$6,$7)",[A,claim.id,claim.token,result.status,result.output??null,result.errorCode??null,result.tools]); },
    };
    const tools = financeDeliveryTools({ today:"2026-12-18",label:"banco de teste local",denied:new Set(),load:async()=>({entries:[{direction:"payable",counterparty:"Fornecedor",description:"Conta",amount:100,paidAmount:0,status:"open",category:"Operação",dueDate:"2026-12-22"}],balances:[],documents:[],tasks:[],approvals:[]}) },anaFinanceiroBrain,{} as never);
    for (const origin of ["chat","worker"] as const) for (const skill of tools.filter(item=>["consultar_despesas","analisar_fluxo_de_caixa"].includes(item.name))) {
      const id=crypto.randomUUID();
      await db.query("insert into tasks(id,organization_id,employee_id,created_by,title,description,priority,skill_id,skill_version,skill_input) values($1,$2,$3,$4,'Teste','Consulta real','media',$5,'1.0.0','{}')",[id,A,E,U,skill.name]);
      const task:RuntimeTask={id,organizationId:A,employeeId:E,actorId:U,skillId:skill.name,skillVersion:"1.0.0",input:{}};
      await executeRuntimeTask(store,task,origin,async()=>({...skill,execute:async(input,progress)=>{calls++;return skill.execute(input,progress);}}),{step:async(_label,run)=>run()});
      const result=(await db.query<{status:string;duration_ms:number;origin:string;correlation_id:string}>("select t.status,e.duration_ms,e.origin,e.correlation_id from tasks t join skill_executions e on e.task_id=t.id where t.id=$1",[id])).rows[0];
      assert.equal(result.status,"concluida");assert.equal(result.origin,origin);assert.ok(result.duration_ms>=0);assert.ok(result.correlation_id);
    }
    assert.equal(calls,4);
  } finally {await db.close();}
});
