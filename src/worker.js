const json=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'no-store'}});
const fail=(error,status=400)=>json({error},status);
const fields='id,created,district,authority,agency,kind,category,address,details,status,assignee,feedback,photo,proof,updated';
const validId=s=>typeof s==='string'&&/^[a-f0-9-]{36}$/.test(s);
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
function directoryResponse(d){
 return new Response(new ReadableStream({start(c){
  c.enqueue(Uint8Array.from(atob(directory[d]),x=>x.charCodeAt(0)));c.close();
 }}).pipeThrough(new DecompressionStream('gzip')),{headers:{'Content-Type':'application/json','Cache-Control':'private,max-age=3600'}});
}
async function bodyFor(d,a){
 if(!Object.hasOwn(directory,d)||!/^\d+$/.test(a))return;
 return (await directoryResponse(d).json()).find(b=>b[0]===a);
}
async function storeImage(env,s){
 if(!s)return '';
 if(typeof s!=='string'||s.length>1800000||!s.startsWith('data:image/jpeg;base64,/9j/'))throw Error('Invalid image');
 const key=crypto.randomUUID();
 await env.BUCKET.put(key,Uint8Array.from(atob(s.split(',')[1]),x=>x.charCodeAt(0)));
 return key;
}
async function handle(req,env){
 const url=new URL(req.url),p=url.pathname==='/'?'/index.html':url.pathname,q=url.searchParams;
 if(p==='/park.webp')return new Response(Uint8Array.from(atob(assets[p]),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/webp','Cache-Control':'private,max-age=86400'}});
 if(Object.hasOwn(assets,p))return new Response(assets[p],{headers:{'content-type':({'html':'text/html','css':'text/css','svg':'image/svg+xml','js':'text/javascript'})[p.split('.').pop()]+'; charset=utf-8','cache-control':'no-cache'}});
 if(p==='/districts')return json(districts);
 if(p==='/directory'&&Object.hasOwn(directory,q.get('d')))return directoryResponse(q.get('d'));
 if(p==='/image'&&validId(q.get('key'))){
  if(env.CLOUD){
   const key=q.get('key'),expires=Number(q.get('expires')),sig=q.get('sig');
   if(!Number.isSafeInteger(expires)||expires<Date.now()||expires>Date.now()+3600000||!sig||await hash(sig)!==await hash(await mac(env,'photo:'+key+':'+expires)))return fail('Image link expired or unavailable.',403);
  }
  const image=await env.BUCKET.get(q.get('key'));
  return image?new Response(image.body,{headers:{'content-type':'image/jpeg','x-content-type-options':'nosniff','cache-control':env.CLOUD?'private, no-store':'private, max-age=3600'}}):fail('Missing image',404);
 }
 const db=env.DB;
 if(p==='/desk-session')return json({user:await profile(db,await session(req,db)),setup:!(await db.prepare('SELECT id FROM admin_login WHERE id=1').first())});
 if(p==='/summary')return json(await db.prepare("SELECT count(*) n, count(CASE WHEN status='Resolved' THEN 1 END) done FROM complaints").first());
 if(p==='/reports'&&req.method==='GET'){
  const mode=q.get('mode'),code=q.get('code');
  let where='',args=[];
  if(mode!=='resident'){
   const scope=await session(req,db);
   if(!scope||(mode==='admin'&&scope!=='admin')||(mode==='office'&&scope!==code))return fail('Please sign in to this dashboard.',403);
  }
  if(mode==='resident'&&validId(code)){where=' WHERE resident=?';args=[code]}
  else if(mode==='office'&&/^\d+$/.test(code)){where=' WHERE authority=?';args=[code]}
  else if(mode!=='admin')return fail('Select a dashboard.');
  const stmt=db.prepare('SELECT '+fields+' FROM complaints'+where+' ORDER BY created DESC');
  const rows=(await (args.length?stmt.bind(...args):stmt).all()).results;
  if(env.CLOUD){
   const expires=Date.now()+3600000;
   await Promise.all(rows.map(async r=>{
    for(const k of ['photo','proof'])if(r[k])r[k+'Url']='/image?key='+r[k]+'&expires='+expires+'&sig='+await mac(env,'photo:'+r[k]+':'+expires);
   }));
  }
  return json(rows);
 }
 if(req.method!=='POST'||req.headers.get('X-EcoTrack')!=='1'||(req.headers.get('origin')&&req.headers.get('origin')!==url.origin))return fail('Invalid request',403);
 const x=await req.json(),now=Date.now();
 if(p==='/desk-login')return login(req,env,x,now);
 if(p==='/desk-credentials')return credentials(req,env,x);
 if(p==='/desk-logout'){
  await db.prepare('DELETE FROM desk_sessions WHERE digest=?').bind(await hash(req.headers.get('X-Desk')||'')).run();
  return json({ok:true});
 }
 if(p==='/submit'){
  const {district,authority,resident}=x;
  if(!validId(resident)||!Object.hasOwn(directory,district))return fail('Choose a valid district.');
  const b=authority==='review'?['review','Admin review','R']:await bodyFor(district,authority);
  if(!b)return fail('The authority does not match this district.');
  const category=clean(x.category,50),address=clean(x.address,200),details=clean(x.details,600);
  if(!category||!address||!details)return fail('Complete all required fields.');
  const id=crypto.randomUUID(),photo=await storeImage(env,x.photo);
  await db.prepare('INSERT INTO complaints(id,resident,created,district,authority,agency,kind,category,address,details,status,photo,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,resident,now,district,...b.slice(0,3),category,address,details,b[2]==='R'?'Needs routing':'New',photo,now).run();
  return json({id,agency:b[1]});
 }
 if(p!=='/update'||!validId(x.id))return fail('Unknown request.');
 const r=await db.prepare('SELECT * FROM complaints WHERE id=?').bind(x.id).first();
 if(!r)return fail('Complaint unavailable.',404);
 const scope=await session(req,db);
 if(x.action==='route'&&scope!=='admin')return fail('Admin sign-in required.',403);
 const office=scope===r.authority&&r.authority===x.office&&r.kind!=='R';
 if(x.action==='route'&&r.kind==='R'){
  const b=await bodyFor(r.district,x.to);
  if(!b)return fail('Select an authority in the same district.');
  [r.authority,r.agency,r.kind]=b;r.status='New';
 }else if(office&&x.action==='reschedule'&&['New','In progress'].includes(r.status)&&r.category.startsWith('Pickup ')){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(x.date)||!Number.isFinite(Date.parse(x.date))||x.date<new Date(now+19800000).toISOString().slice(0,10))return fail('Choose a current or future date.');
  r.category='Pickup '+x.date+r.category.slice(17);
 }else if(office&&x.action==='start'&&r.status==='New'){
  r.assignee=clean(x.assignee,60)||'Sanitation team';r.status='In progress';
 }else if(office&&x.action==='finish'&&r.status==='In progress'&&x.photo){
  r.proof=await storeImage(env,x.photo);r.status='Awaiting verification';
 }else if(r.resident===x.resident&&r.status==='Awaiting verification'&&['verify','reopen'].includes(x.action)){
  r.status=x.action==='verify'?'Resolved':'In progress';r.feedback=clean(x.feedback,200);
  if(x.action==='reopen')r.proof='';
 }else return fail('Action unavailable. Refresh the dashboard.',409);
 const result=await db.prepare('UPDATE complaints SET category=?,authority=?,agency=?,kind=?,status=?,assignee=?,feedback=?,proof=?,updated=? WHERE id=? AND updated=?').bind(r.category,r.authority,r.agency,r.kind,r.status,r.assignee,r.feedback,r.proof,Math.max(now,Number(r.updated)+1),r.id,r.updated).run();
 return result.meta.changes?json({status:r.status}):fail('Refresh and try again.',409);
}
export default {async fetch(req,env){try{return await handle(req,env)}catch(err){console.error(err.message);return fail('Could not save or load this information. Please retry.',500)}}};
