import {identity,session} from './identity.mjs';
import './clock/core.js';

// Synthetic origin for the in-memory test client. The HTTP adapter pins its own origin.
export const siteOrigin='https://clock.example.com';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const fail=(status,error)=>json({error},status);
const missing=()=>fail(404,'NOT_FOUND');
const columns='id,config,revision,published,created_at AS createdAt,updated_at AS updatedAt';
const record=row=>({...row,config:JSON.parse(row.config),published:Boolean(row.published)});
const sql=(db,q,...args)=>db.prepare(q).bind(...args);
const limit=32768;
async function readJSON(req){
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('Content-Type')||'')||
      Number(req.headers.get('Content-Length'))>limit)return null;
  const reader=req.body?.getReader(); if(!reader)return null;
  const bytes=new Uint8Array(limit);let count=0;
  try{
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      if(count+value.length>limit){await reader.cancel();return null}
      bytes.set(value,count);count+=value.length;
    }
    const object=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,count)));
    return object&&typeof object==='object'&&!Array.isArray(object)?object:null
  }catch{return null}
}
function clean(value){
  const c=globalThis.TimeCore.decode(globalThis.TimeCore.encode(value));
  if(!c.links || c.at<Date.UTC(1999,11,30)||c.at>Date.UTC(2100,0,2))throw Error('INVALID');
  return {...c,title:''}
}
async function throttle(req,db,group){
  // Local traffic shares one budget. Only a trusted hosting adapter can supply the client address.
  const window=Math.floor(Date.now()/60000);
  const input=group+':'+window+':'+(req.headers.get('CF-Connecting-IP')||'local');
  const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input))),n=>n.toString(16).padStart(2,'0')).join('');
  const row=await sql(db,'INSERT INTO request_buckets(id,hits,expires) VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET hits=hits+1 RETURNING hits',key,(window+1)*60000).first();
  if(row.hits===1) await sql(db,'DELETE FROM request_buckets WHERE id IN (SELECT id FROM request_buckets WHERE expires<=? LIMIT 64)',Date.now()).run();
  return row.hits<=(group==='auth'?40:100)
}
async function publicView(db,id,redirect){
  const row=await sql(db,'SELECT config,revision FROM clocks WHERE id=? AND published=1',id).first();
  if(!row)return missing();
  const {url,at,zone,effect,duration,message,links}=JSON.parse(row.config);
  const now=Date.now();
  if(redirect){
    if(now<at)return missing();
    return new Response(null,{status:302,headers:{Location:url,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}})
  }
  const config={at,zone,effect,duration,message,links};
  if(now>=at) config.url=url;
  return json({config,revision:row.revision,now})
}

export async function handle(req,env,origin){
  const db=env.DB,url=new URL(req.url),path=url.pathname,method=req.method;
  if(!origin||origin!==url.origin)return fail(403,'ORIGIN');
  const viewing=/^\/(api\/public|go)\/([a-f0-9]{32})$/.exec(path);
  if(viewing&&method==='GET')return publicView(db,viewing[2],viewing[1]==='go');
  if(!path.startsWith('/api/'))return missing();
  const authentication=path.startsWith('/api/auth/');
  let body={};
  if(method!=='GET'){
    if(req.headers.get('Origin')!==origin)return fail(403,'ORIGIN');
    body=await readJSON(req);
    if(!body)return fail(400,'BAD_REQUEST');
    if(path!=='/api/auth/logout'&&!await throttle(req,db,authentication?'auth':'write'))return fail(429,'SLOW_DOWN');
  }
  // Cross-browser handoff never conveys a session or a saved clock identifier.
  if(method==='POST'&&path==='/api/transfer/new'){
    const {sealed}=body;
    if(typeof sealed!=='string'||!/^[A-Za-z0-9_-]{64,7000}$/.test(sealed))return fail(400,'BAD_REQUEST');
    const id=crypto.randomUUID().replaceAll('-',''),now=Date.now(),expiresAt=now+900000;
    await db.batch([
      sql(db,'DELETE FROM draft_transfers WHERE id IN (SELECT id FROM draft_transfers WHERE expires_at<=? LIMIT 64)',now),
      sql(db,'INSERT INTO draft_transfers(id,sealed,expires_at) VALUES (?,?,?)',id,sealed,expiresAt)
    ]);
    return json({id,expiresAt},201)
  }
  if(method==='POST'&&path==='/api/transfer/take'){
    const {id}=body;
    if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id))return fail(400,'BAD_REQUEST');
    // One atomic claim. Discard expired ciphertext even if no new links were issued.
    const row=await sql(db,'DELETE FROM draft_transfers WHERE id=? RETURNING sealed,expires_at',id).first();
    return row&&row.expires_at>Date.now()?json({sealed:row.sealed}):missing()
  }
  if(authentication)return await identity(req,db,path,body,origin)||missing();
  const me=await session(req,db);
  if(path==='/api/me'&&method==='GET'){
    if(!me)return json({owner:null});
    const info=await sql(db,'SELECT count(*) AS n FROM passkeys WHERE owner=?',me.owner).first();
    return json({owner:me.owner,name:me.name,keys:info.n,canAdd:Date.now()-me.createdAt<600000})
  }
  if(!me)return fail(401,'AUTH_REQUIRED');
  const {owner}=me;
  if(body.owner!==undefined&&body.owner!==owner)return fail(409,'WRONG_OWNER');
  const match=/^\/api\/clocks(?:\/([a-f0-9]{32}))?$/.exec(path);
  if(!match)return missing();
  const id=match[1];
  if(method==='GET'){
    if(id){
      const row=await sql(db,'SELECT '+columns+' FROM clocks WHERE id=? AND owner=?',id,owner).first();
      return row?json({clock:record(row)}):missing()
    }
    const list=await sql(db,'SELECT '+columns+' FROM clocks WHERE owner=? ORDER BY updated_at DESC,id',owner).all();
    return json({clocks:list.results.map(record),owner})
  }
  if(id&&(!Number.isSafeInteger(body.revision)||body.revision<1))return fail(400,'BAD_REQUEST');
  if(method==='DELETE'&&id){
    const row=await sql(db,'DELETE FROM clocks WHERE id=? AND owner=? AND revision=? RETURNING id',id,owner,body.revision).first();
    return row?json({ok:true}):fail(409,'CONFLICT')
  }
  if((id&&method!=='PUT')||(!id&&method!=='POST'))return fail(405,'METHOD');
  if(typeof body.published!=='boolean')return fail(400,'BAD_REQUEST');
  let config;
  try{config=JSON.stringify(clean(body.config))}catch{return fail(400,'BAD_CONFIG')}
  const published=Number(body.published),now=Date.now();
  if(id){
    const row=await sql(db,'UPDATE clocks SET config=?,published=?,revision=revision+1,updated_at=? WHERE id=? AND owner=? AND revision=? RETURNING '+columns,
      config,published,now,id,owner,body.revision).first();
    return row?json({clock:record(row)}):fail(409,'CONFLICT')
  }
  const fresh=crypto.randomUUID().replaceAll('-','');
  const row=await sql(db,'INSERT INTO clocks(id,owner,config,published,created_at,updated_at,revision) SELECT ?,?,?,?,?,?,1 WHERE (SELECT count(*) FROM clocks WHERE owner=?)<500 RETURNING '+columns,
    fresh,owner,config,published,now,now,owner).first();
  return row?json({clock:record(row)},201):fail(409,'FULL')
}
