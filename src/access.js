const bytes=v=>new TextEncoder().encode(v);
const base64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const hash=async s=>base64(await crypto.subtle.digest('SHA-256',bytes(s)));
async function mac(env,s){
 if(!env.DESK_KEY)throw Error('Desk key missing');
 const k=await crypto.subtle.importKey('raw',bytes(env.DESK_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return base64(await crypto.subtle.sign('HMAC',k,bytes(s)));
}
async function verifier(env,pw,salt){
 const k=await crypto.subtle.importKey('raw',bytes(pw),'PBKDF2',false,['deriveBits']);
 const v=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes(salt),iterations:100000},k,256);
 return mac(env,'admin:'+base64(v));
}
const officePass=async(env,code)=>(await mac(env,'local-body:'+code)).slice(0,18);
async function profile(db,scope){
 if(!scope)return null;
 if(scope==='admin')return {role:'admin',name:'National Admin'};
 const body=await db.prepare('SELECT * FROM offices WHERE code=?').bind(scope).first();
 return body?{role:'office',...body}:null;
}
async function session(req,db){
 const key=req.headers.get('X-Desk');
 if(!key)return '';
 const s=await db.prepare('SELECT scope FROM desk_sessions WHERE digest=? AND expires>?').bind(await hash(key),Date.now()).first();
 return s?.scope||'';
}
async function login(req,env,x,now){
 const db=env.DB,code=clean(x.user,40).toUpperCase(),password=x.password;
 if(typeof password!=='string'||!password||password.length>128)return fail('Enter a valid password.');
 const bucket=await hash((req.headers.get('cf-connecting-ip')||'demo')+':'+code);
 const attempts=await db.prepare('SELECT * FROM desk_attempts WHERE bucket=?').bind(bucket).first();
 if(attempts&&attempts.until_ms>now&&attempts.attempts>=8)return fail('Too many attempts. Try again in 10 minutes.',429);
 let scope='';
 if(code==='ADMIN'){
  const a=await db.prepare('SELECT * FROM admin_login WHERE id=1').first();
  if(!a){
   if(!x.setup||password.length<12)return fail('Create an admin password of at least 12 characters.');
   if(!env.CLOUD||(env.ADMIN_SETUP_PASSWORD&&await hash(password)===await hash(env.ADMIN_SETUP_PASSWORD))){
   const salt=crypto.randomUUID();
   const result=await db.prepare('INSERT OR IGNORE INTO admin_login VALUES(1,?,?)').bind(salt,await verifier(env,password,salt)).run();
   if(result.meta.changes)scope='admin';
   }
  }else if(!x.setup&&await verifier(env,password,a.salt)===a.verifier)scope='admin';
 }else if(/^LB-\d+$/.test(code)){
  const office=code.slice(3);
  if(await hash(password)===await hash(await officePass(env,office))&&await profile(db,office))scope=office;
 }
 if(!scope){
  await db.prepare('INSERT INTO desk_attempts VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN desk_attempts.until_ms<? THEN 1 ELSE desk_attempts.attempts+1 END,until_ms=CASE WHEN desk_attempts.until_ms<? THEN excluded.until_ms ELSE desk_attempts.until_ms END').bind(bucket,now+600000,now,now).run();
  return fail('Check the user ID and password.',401);
 }
 await db.prepare('DELETE FROM desk_attempts WHERE bucket=? OR until_ms<?').bind(bucket,now).run();
 await db.prepare('DELETE FROM desk_sessions WHERE expires<=?').bind(now).run();
 const token=crypto.randomUUID()+crypto.randomUUID();
 await db.prepare('INSERT INTO desk_sessions VALUES(?,?,?)').bind(await hash(token),scope,now+8*3600000).run();
 return json({token,user:await profile(db,scope)});
}
async function credentials(req,env,x){
 const db=env.DB;
 if(await session(req,db)!=='admin')return fail('Admin sign-in required.',403);
 const b=await bodyFor(x.district,x.code);
 if(!b)return fail('Select an authority from this district.');
 await db.prepare('INSERT OR IGNORE INTO offices VALUES(?,?,?,?)').bind(b[0],b[1],x.district,b[2]).run();
 return json({id:'LB-'+b[0],password:await officePass(env,b[0])});
}
