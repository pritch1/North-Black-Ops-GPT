const VERSION = "1.0.0";
const USER_AGENT = "NORTH-BLACK-OPS/1.5 (+https://github.com/pritch1/North-Black-Ops-GPT)";
const CORS_ORIGIN = "https://pritch1.github.io";
function cors(request) {
  const origin = request.headers.get("Origin") || "";
  const allowed = origin === CORS_ORIGIN || origin === "http://localhost" || origin.startsWith("http://localhost:") || origin === "http://127.0.0.1" || origin.startsWith("http://127.0.0.1:");
  return {"Access-Control-Allow-Origin":allowed?origin:CORS_ORIGIN,"Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization","Access-Control-Max-Age":"86400","Vary":"Origin"};
}
function json(data,status=200,headers={}) {return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...headers}});}
function response(request,data,status=200){return json(data,status,cors(request));}
function safeInt(v,min,max){const n=Number(v);return Number.isInteger(n)&&n>=min&&n<=max?n:null;}
async function stateGet(db,key){const r=await db.prepare("SELECT value FROM collector_state WHERE key=?").bind(key).first();return r?.value??null;}
async function stateSet(db,key,value){await db.prepare("INSERT INTO collector_state(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").bind(key,String(value),Date.now()).run();}
async function r2z2Json(url){const r=await fetch(url,{headers:{"Accept":"application/json","User-Agent":USER_AGENT}});if(r.status===404)return {notFound:true};if(r.status===429)throw new Error("R2Z2 rate limited the collector; pause collection and review API guidance.");if(!r.ok)throw new Error("R2Z2 HTTP "+r.status);return {data:await r.json()};}
async function storeKillmail(db,doc,sequence,source="R2Z2"){
  const k=doc?.killmail||doc;if(!k?.killmail_id||!k?.killmail_time||!k?.solar_system_id)return false;
  const attackers=Array.isArray(k.attackers)?k.attackers:[],victim=k.victim||{},zkb=doc.zkb||k.zkb||{};
  const r=await db.prepare("INSERT OR IGNORE INTO killmails(killmail_id,killmail_hash,sequence_id,killmail_time,solar_system_id,victim_character_id,victim_corporation_id,victim_alliance_id,victim_ship_type_id,total_value,attacker_count,attackers_json,raw_json,source,ingested_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(Number(k.killmail_id),String(doc.hash||""),sequence,String(k.killmail_time),Number(k.solar_system_id),victim.character_id||null,victim.corporation_id||null,victim.alliance_id||null,victim.ship_type_id||null,Number(zkb.totalValue||0),attackers.length,JSON.stringify(attackers),JSON.stringify(k),source,Date.now()).run();
  return Number(r.meta?.changes||0)>0;
}
async function collectR2Z2(env){
  const db=env.DB;let cursor=await stateGet(db,"r2z2_sequence"),bootstrapped=false,stored=0,read=0;
  if(cursor===null){const pointer=await r2z2Json("https://r2z2.zkillboard.com/ephemeral/sequence.json");if(pointer.notFound||!Number.isSafeInteger(Number(pointer.data?.sequence)))throw new Error("R2Z2 sequence pointer unavailable");cursor=String(Math.max(0,Number(pointer.data.sequence)-50));await stateSet(db,"r2z2_sequence",cursor);bootstrapped=true;}
  let seq=Number(cursor),packetShape="no packet";
  for(let i=0;i<30;i++){const next=seq+1,packet=await r2z2Json("https://r2z2.zkillboard.com/ephemeral/"+next+".json");if(packet.notFound){packetShape="live edge 404 at "+next;break;}const doc=packet.data,k=doc?.killmail||doc;packetShape="document keys ["+Object.keys(doc||{}).slice(0,20).join(",")+"]; killmail keys ["+Object.keys(k||{}).slice(0,20).join(",")+"]";if(await storeKillmail(db,doc,next))stored++;seq=next;read++;await stateSet(db,"r2z2_sequence",seq);}
  await stateSet(db,"r2z2_last_read",read);await stateSet(db,"r2z2_last_stored",stored);await stateSet(db,"r2z2_last_packet_shape",packetShape);await stateSet(db,"r2z2_last_poll",Date.now());return {read,stored,sequence:seq,bootstrapped,packetShape};
}

function utcArchiveDate(daysAgo=0){return new Date(Date.now()-daysAgo*86400000).toISOString().slice(0,10).replace(/-/g,"");}
function shiftArchiveDate(value,days=1){const y=Number(value.slice(0,4)),m=Number(value.slice(4,6))-1,d=Number(value.slice(6,8));return new Date(Date.UTC(y,m,d+days)).toISOString().slice(0,10).replace(/-/g,"");}
function archiveEntries(data){
  const list=Array.isArray(data)?data:(Array.isArray(data?.killmails)?data.killmails:Array.isArray(data?.data)?data.data:null);
  if(list)return list.map(x=>({id:Number(x.killmail_id||x.killID||x.id),hash:String(x.hash||x.killmail_hash||x.zkb?.hash||"")})).filter(x=>Number.isSafeInteger(x.id)&&x.id>0&&/^[a-f0-9]{40}$/i.test(x.hash));
  if(data&&typeof data==="object")return Object.entries(data).map(([id,value])=>({id:Number(id),hash:String(typeof value==="string"?value:value?.hash||value?.killmail_hash||"")})).filter(x=>Number.isSafeInteger(x.id)&&x.id>0&&/^[a-f0-9]{40}$/i.test(x.hash));
  return [];
}
async function processArchiveQueue(env,limit=30){
  const db=env.DB,backoff=Number(await stateGet(db,"archive_backoff_until")||0);
  if(Date.now()<backoff)return {processed:0,remainingBackoffMs:backoff-Date.now()};
  const pending=await db.prepare("SELECT killmail_id,killmail_hash,archive_date,attempts FROM archive_queue WHERE status='PENDING' ORDER BY archive_date,killmail_id LIMIT ?").bind(limit).all();
  let processed=0,missing=0,failed=0,throttled=false;
  const rows=pending.results||[];
  for(let i=0;i<rows.length;i+=3){
    const group=rows.slice(i,i+3);
    const results=await Promise.all(group.map(async row=>{
      try{
        const r=await fetch("https://esi.evetech.net/latest/killmails/"+row.killmail_id+"/"+row.killmail_hash+"/",{headers:{"Accept":"application/json","User-Agent":USER_AGENT,"X-Compatibility-Date":new Date(Date.now()-11*3600000).toISOString().slice(0,10)}});
        if(r.status===420||r.status===429){const retry=Math.max(60,Number(r.headers.get("Retry-After")||60));await stateSet(db,"archive_backoff_until",Date.now()+retry*1000);return {kind:"throttled"};}
        if(r.status===404){await db.prepare("UPDATE archive_queue SET status='MISSING',processed_at=? WHERE killmail_id=?").bind(Date.now(),row.killmail_id).run();return {kind:"missing"};}
        if(!r.ok)throw new Error("ESI killmail HTTP "+r.status);
        const killmail=await r.json();
        if(Number(killmail.killmail_id)!==Number(row.killmail_id))throw new Error("ESI killmail ID mismatch");
        await storeKillmail(db,{killmail,hash:row.killmail_hash},null,"R2Z2 archive");
        await db.prepare("UPDATE archive_queue SET status='IMPORTED',processed_at=?,last_error=NULL WHERE killmail_id=?").bind(Date.now(),row.killmail_id).run();
        return {kind:"processed"};
      }catch(e){
        const attempts=Number(row.attempts||0)+1,status=attempts>=5?"FAILED":"PENDING";
        await db.prepare("UPDATE archive_queue SET attempts=?,status=?,last_error=?,processed_at=? WHERE killmail_id=?").bind(attempts,status,String(e?.message||e).slice(0,300),Date.now(),row.killmail_id).run();
        return {kind:status==="FAILED"?"failed":"retry"};
      }
    }));
    for(const result of results){if(result.kind==="processed")processed++;else if(result.kind==="missing")missing++;else if(result.kind==="failed")failed++;else if(result.kind==="throttled")throttled=true;}
    if(throttled)break;
  }
  await stateSet(db,"archive_last_batch",Date.now());
  return {processed,missing,failed,throttled,checked:rows.length};
}
async function collectArchive(env){
  const db=env.DB;
  let next=await stateGet(db,"archive_next_date");
  if(!next){next=utcArchiveDate(90);await stateSet(db,"archive_next_date",next);}
  const yesterday=utcArchiveDate(1);
  let indexed=0,indexedDate=null,missingDate=null;
  if(next<=yesterday){
    const packet=await r2z2Json("https://r2z2.zkillboard.com/history/"+next+".json");
    if(packet.notFound){missingDate=next;await stateSet(db,"archive_last_missing_date",next);}
    else{
      const entries=archiveEntries(packet.data);
      for(let i=0;i<entries.length;i+=100){
        const batch=entries.slice(i,i+100).map(x=>db.prepare("INSERT OR IGNORE INTO archive_queue(killmail_id,killmail_hash,archive_date,status,attempts,indexed_at) VALUES(?,?,?,'PENDING',0,?)").bind(x.id,x.hash,next,Date.now()));
        if(batch.length)await db.batch(batch);
      }
      indexed=entries.length;indexedDate=next;await stateSet(db,"archive_indexed_through",next);await stateSet(db,"archive_last_index_count",indexed);
    }
    await stateSet(db,"archive_next_date",shiftArchiveDate(next,1));
  }
  const batch=await processArchiveQueue(env,30);
  await stateSet(db,"archive_last_poll",Date.now());
  return {indexed,indexedDate,missingDate,...batch};
}

async function collectEsi(env){
  const headers={"Accept":"application/json","User-Agent":USER_AGENT,"X-Compatibility-Date":new Date(Date.now()-11*3600000).toISOString().slice(0,10)},base="https://esi.evetech.net/latest";
  const [kills,jumps,sov,status]=await Promise.all([fetch(base+"/universe/system_kills/",{headers}).then(r=>{if(!r.ok)throw new Error("ESI kills HTTP "+r.status);return r.json();}),fetch(base+"/universe/system_jumps/",{headers}).then(r=>{if(!r.ok)throw new Error("ESI jumps HTTP "+r.status);return r.json();}),fetch(base+"/sovereignty/map/",{headers}).then(r=>r.ok?r.json():[]),fetch(base+"/status/",{headers}).then(r=>r.ok?r.json():null)]);
  const sampledAt=Date.now(),killMap=new Map(kills.map(x=>[Number(x.system_id),x])),jumpMap=new Map(jumps.map(x=>[Number(x.system_id),Number(x.ship_jumps)||0])),sovMap=new Map(sov.map(x=>[Number(x.system_id),Number(x.alliance_id)||null]));
  const stmt=env.DB.prepare("INSERT OR REPLACE INTO esi_snapshots(system_id,sampled_at,npc_kills,ship_kills,pod_kills,ship_jumps,alliance_id,source) VALUES(?,?,?,?,?,?,?,'ESI')");
  const ids=new Set([...killMap.keys(),...jumpMap.keys(),...sovMap.keys()]);const batch=[...ids].map(id=>{const k=killMap.get(id)||{};return stmt.bind(id,sampledAt,Number(k.npc_kills)||0,Number(k.ship_kills)||0,Number(k.pod_kills)||0,jumpMap.get(id)||0,sovMap.get(id)||null);});for(let i=0;i<batch.length;i+=500)await env.DB.batch(batch.slice(i,i+500));
  await env.DB.prepare("DELETE FROM esi_snapshots WHERE sampled_at < ?").bind(sampledAt-90*86400000).run();
  await env.DB.prepare("DELETE FROM killmails WHERE ingested_at < ?").bind(sampledAt-90*86400000).run();
  await env.DB.prepare("DELETE FROM intel_reports WHERE expires_at < ?").bind(sampledAt-7*86400000).run();
  await stateSet(env.DB,"esi_last_sample",sampledAt);if(status)await stateSet(env.DB,"eve_server_status",JSON.stringify({sampledAt,status}));return {sampledAt,systems:kills.length};
}
function primaryOrg(attackers){const m=new Map();for(const a of attackers){const id=Number(a.alliance_id||a.corporation_id||0);if(id)m.set(id,(m.get(id)||0)+1);}return [...m.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0]||null;}
async function buildIntelligence(db){
  const since=new Date(Date.now()-24*60*60000).toISOString();
  const rows=await db.prepare("SELECT killmail_id,killmail_time,solar_system_id,total_value,attackers_json,victim_character_id FROM killmails WHERE killmail_time>=? ORDER BY killmail_time DESC LIMIT 5000").bind(since).all();
  const systems=new Map(),orgs=new Map(),now=Date.now();
  for(const r of rows.results||[]){
    const id=Number(r.solar_system_id),at=Date.parse(r.killmail_time),age=now-at,attackers=JSON.parse(r.attackers_json||"[]");
    let g=systems.get(id);if(!g){g={systemId:id,kills24:0,kills60:0,kills10:0,kills5:0,isk:0,attackers60:new Set(),repeat60:new Map(),pilots10:new Set(),sides10:new Set(),lastSeen:at};systems.set(id,g);}
    g.kills24++;g.isk+=Number(r.total_value)||0;g.lastSeen=Math.max(g.lastSeen,at);
    if(age<=60*60000){g.kills60++;for(const a of attackers){const cid=Number(a.character_id||0);if(cid){g.attackers60.add(cid);g.repeat60.set(cid,(g.repeat60.get(cid)||0)+1);}}}
    if(age<=10*60000){g.kills10++;if(r.victim_character_id)g.pilots10.add(Number(r.victim_character_id));for(const a of attackers){if(a.character_id)g.pilots10.add(Number(a.character_id));const side=Number(a.alliance_id||a.corporation_id||a.faction_id||0);if(side)g.sides10.add(side);}}
    if(age<=5*60000)g.kills5++;
    const org=primaryOrg(attackers);
    if(org){let o=orgs.get(org);if(!o){o={orgId:org,kills:0,attackers:new Set(),systems:new Map(),lastSeen:at};orgs.set(org,o);}o.kills++;o.lastSeen=Math.max(o.lastSeen,at);for(const a of attackers)if(a.character_id)o.attackers.add(Number(a.character_id));const sight=o.systems.get(id)||{systemId:id,kills:0,lastSeen:at};sight.kills++;sight.lastSeen=Math.max(sight.lastSeen,at);o.systems.set(id,sight);}
  }
  const camps=[],fights=[],gangs=[];
  for(const g of systems.values()){
    const repeaters=[...g.repeat60.values()].filter(n=>n>=2).length;
    if(g.kills60>=3&&g.attackers60.size>=3&&repeaters>=2)camps.push({systemId:g.systemId,killmails:g.kills60,attackers:g.attackers60.size,repeatedAttackers:repeaters,isk:g.isk,lastSeen:g.lastSeen,classification:"SUSPECTED",source:"R2Z2 killmail pattern",gateConfirmed:false});
    const phase=g.kills10>=8&&g.pilots10.size>=20&&g.sides10.size>=2?"ACTIVE":g.kills5>=3&&g.pilots10.size>=12&&g.sides10.size>=2?"FORMING":null;
    if(phase)fights.push({systemId:g.systemId,phase,killmails:g.kills10,pilots:g.pilots10.size,sides:g.sides10.size,recent5:g.kills5,momentum:g.kills5,lastSeen:g.lastSeen,source:"R2Z2 10-minute engagement cluster"});
  }
  for(const o of orgs.values()){const trail=[...o.systems.values()].sort((a,b)=>a.lastSeen-b.lastSeen);if(o.kills>=2&&o.attackers.size>=3&&o.attackers.size<=30)gangs.push({orgId:o.orgId,killmails:o.kills,attackers:o.attackers.size,systems:trail,lastSystemId:trail.at(-1)?.systemId,lastSeen:o.lastSeen,classification:"INFERRED ORGANISATION TRAIL",source:"R2Z2 attacker associations"});}
  camps.sort((a,b)=>b.lastSeen-a.lastSeen);fights.sort((a,b)=>b.recent5-a.recent5||b.lastSeen-a.lastSeen);gangs.sort((a,b)=>b.lastSeen-a.lastSeen);
  return {generatedAt:now,windowMinutes:1440,rowsAnalysed:(rows.results||[]).length,possiblyTruncated:(rows.results||[]).length>=5000,camps,fights,gangs,limitations:["Killmails are public submissions and incomplete.","A system-level cluster does not identify a gate or prove a camp.","Organisation association is inferred from attackers on public killmails across a rolling 24-hour window.","Fight thresholds use a 10-minute engagement window.","A lack of killmails is not evidence of safety."]};
}
async function authorized(request,env){const auth=request.headers.get("Authorization")||"";const token=auth.toLowerCase().startsWith("bearer ")?auth.slice(7):"";return !!env.INTEL_REPORT_TOKEN&&token===env.INTEL_REPORT_TOKEN;}
async function reportsApi(request,env){
  if(!await authorized(request,env))return {error:"unauthorised"};
  if(request.method==="GET"){const rows=await env.DB.prepare("SELECT id,type,system_id,system_name,source,confidence,notes,created_at,expires_at FROM intel_reports WHERE expires_at>? ORDER BY created_at DESC LIMIT 100").bind(Date.now()).all();return {reports:(rows.results||[]).map(r=>({id:r.id,type:r.type,systemId:r.system_id,systemName:r.system_name,source:r.source,confidence:r.confidence,notes:r.notes,createdAt:r.created_at,expiresAt:r.expires_at}))};}
  const b=await request.json(),types=["camp","gang","fleet","cyno","staging","dscan","local"],type=types.includes(b.type)?b.type:null,systemId=safeInt(b.systemId,1,99999999),confidence=["high","medium","low"].includes(b.confidence)?b.confidence:"low",expiry=safeInt(b.expiresInMinutes,5,1440);
  if(!type||!systemId||!String(b.systemName||"").trim()||!expiry)return {error:"invalid_report"};
  const id=crypto.randomUUID(),created=Date.now();await env.DB.prepare("INSERT INTO intel_reports(id,type,system_id,system_name,source,confidence,notes,created_at,expires_at,visibility) VALUES(?,?,?,?,?,?,?,?,?,'PRIVATE')").bind(id,type,systemId,String(b.systemName).slice(0,80),String(b.source||"").slice(0,120),confidence,String(b.notes||"").slice(0,1000),created,created+expiry*60000).run();
  return {report:{id,type,systemId,systemName:String(b.systemName),createdAt:created,expiresAt:created+expiry*60000}};
}
async function route(request,env){
  const url=new URL(request.url),path=url.pathname;if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors(request)});
  if(path==="/api/v1/health")return response(request,{ok:true,version:VERSION,service:"nbo-intelligence",now:Date.now()});
  if(path==="/api/v1/summary"){const [count,latest,systems,seq,esi,pending,imported,failed,archiveDate,archiveThrough,archivePoll,lastError,r2z2Read,r2z2Stored,r2z2Shape]=await Promise.all([env.DB.prepare("SELECT COUNT(*) AS n FROM killmails").first(),env.DB.prepare("SELECT MAX(killmail_time) AS t FROM killmails").first(),env.DB.prepare("SELECT COUNT(DISTINCT solar_system_id) AS n FROM killmails").first(),stateGet(env.DB,"r2z2_sequence"),stateGet(env.DB,"esi_last_sample"),env.DB.prepare("SELECT COUNT(*) AS n FROM archive_queue WHERE status='PENDING'").first(),env.DB.prepare("SELECT COUNT(*) AS n FROM archive_queue WHERE status='IMPORTED'").first(),env.DB.prepare("SELECT COUNT(*) AS n FROM archive_queue WHERE status='FAILED'").first(),stateGet(env.DB,"archive_next_date"),stateGet(env.DB,"archive_indexed_through"),stateGet(env.DB,"archive_last_poll"),stateGet(env.DB,"last_error"),stateGet(env.DB,"r2z2_last_read"),stateGet(env.DB,"r2z2_last_stored"),stateGet(env.DB,"r2z2_last_packet_shape")]);const rows=await env.DB.prepare("SELECT raw_json FROM killmails ORDER BY killmail_time DESC LIMIT 300").all();const lastPoll=await stateGet(env.DB,"r2z2_last_poll"),serverRaw=await stateGet(env.DB,"eve_server_status");let serverStatus=null;try{serverStatus=serverRaw?JSON.parse(serverRaw):null;}catch(_){}return response(request,{ok:true,version:VERSION,serverStatus,killmailCount:Number(count?.n||0),uniqueSystems:Number(systems?.n||0),latestKillmailAt:latest?.t||null,collector:{r2z2Sequence:seq?Number(seq):null,lastPoll:lastPoll?Number(lastPoll):null,lastError:lastError||null,archive:{nextDate:archiveDate||null,indexedThrough:archiveThrough||null,lastPoll:archivePoll?Number(archivePoll):null,pending:Number(pending?.n||0),imported:Number(imported?.n||0),failed:Number(failed?.n||0)},r2z2:{lastRead:Number(r2z2Read||0),lastStored:Number(r2z2Stored||0),packetShape:r2z2Shape||null}},esiSampledAt:esi?Number(esi):null,killmails:(rows.results||[]).map(r=>JSON.parse(r.raw_json))});}
  if(path==="/api/v1/esi"){const row=await env.DB.prepare("SELECT MAX(sampled_at) AS sampled_at FROM esi_snapshots").first(),sampledAt=Number(row?.sampled_at||0);if(!sampledAt)return response(request,{sampledAt:null,kills:[],jumps:[],sov:[]});const rows=await env.DB.prepare("SELECT system_id,npc_kills,ship_kills,pod_kills,ship_jumps,alliance_id FROM esi_snapshots WHERE sampled_at=?").bind(sampledAt).all(),all=rows.results||[];return response(request,{sampledAt,kills:all.map(r=>({system_id:r.system_id,npc_kills:r.npc_kills,ship_kills:r.ship_kills,pod_kills:r.pod_kills})),jumps:all.map(r=>({system_id:r.system_id,ship_jumps:r.ship_jumps})),sov:all.filter(r=>r.alliance_id).map(r=>({system_id:r.system_id,alliance_id:r.alliance_id}))});}
  if(path==="/api/v1/history"){const rows=await env.DB.prepare("WITH chosen AS (SELECT DISTINCT sampled_at FROM esi_snapshots ORDER BY sampled_at DESC LIMIT 168), ranked AS (SELECT system_id,sampled_at,npc_kills,ship_kills,pod_kills,ship_jumps,ROW_NUMBER() OVER(PARTITION BY sampled_at ORDER BY npc_kills+ship_kills+pod_kills DESC) AS rk_k,ROW_NUMBER() OVER(PARTITION BY sampled_at ORDER BY ship_jumps DESC) AS rk_j FROM esi_snapshots WHERE sampled_at IN (SELECT sampled_at FROM chosen)) SELECT sampled_at,system_id,npc_kills,ship_kills,pod_kills,ship_jumps,rk_k,rk_j FROM ranked WHERE rk_k<=150 OR rk_j<=150 ORDER BY sampled_at").all();const samples=new Map();for(const r of rows.results||[]){let s=samples.get(r.sampled_at);if(!s){s={hour:new Date(r.sampled_at).toISOString().slice(0,13),recordedAt:r.sampled_at,kills:[],jumps:[]};samples.set(r.sampled_at,s);}if(r.rk_k<=150)s.kills.push([r.system_id,r.npc_kills,r.ship_kills,r.pod_kills]);if(r.rk_j<=150)s.jumps.push([r.system_id,r.ship_jumps]);}return response(request,{history:[...samples.values()]});}
  if(path==="/api/v1/intelligence")return response(request,await buildIntelligence(env.DB));
  if(path==="/api/v1/reports"){const result=await reportsApi(request,env);return response(request,result,result.error?401:200);}
  return response(request,{error:"not_found"},404);
}
export default {
  async fetch(request,env){try{return await route(request,env);}catch(e){return response(request,{error:"internal_error",message:String(e?.message||e)},500);}},
  async scheduled(controller,env,ctx){if(controller.cron==="0 * * * *"){ctx.waitUntil(collectEsi(env).catch(async e=>stateSet(env.DB,"last_error",String(e?.message||e))));return;}const jobs=[collectR2Z2(env),collectArchive(env)];ctx.waitUntil(Promise.all(jobs.map(job=>job.catch(async e=>stateSet(env.DB,"last_error",String(e?.message||e))))));}
};