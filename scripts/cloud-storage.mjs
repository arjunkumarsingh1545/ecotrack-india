import postgres from 'postgres';

const numeric=new Set(['created','updated','expires','until_ms','n','done']);
const tables = 'complaints|admin_login|offices|desk_sessions|desk_attempts';
export function postgresAdapter(query) {
  return {prepare(source) {
    let sql=source.replace(/\bINSERT OR IGNORE INTO\b/i,'INSERT INTO');
    if(/^INSERT OR IGNORE/i.test(source))sql+=' ON CONFLICT DO NOTHING';
    sql=sql.replace(new RegExp('\\b(FROM|INTO|UPDATE|JOIN)\\s+('+tables+')\\b','gi'),'$1 ecotrack.$2');
    let n=0;
    sql=sql.replaceAll('?',()=>'$'+(++n));
    let args=[];
    const rows=async()=>{
      if(args.length!==n)throw Error('Invalid query binding');
      const result=await query(sql,args);
      return {rows:result.rows.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,numeric.has(k)&&v!=null?Number(v):v]))),changes:result.changes};
    };
    return {bind(...a){args=a;return this},async first(){return (await rows()).rows[0]},async all(){return {results:(await rows()).rows}},async run(){return {meta:{changes:(await rows()).changes}}}};
  }};
}

export function supabaseBucket(url,key,fetcher=fetch) {
  const base=new URL(url);
  if(base.protocol!=='https:' || base.username || base.password || base.pathname!=='/')throw Error('Invalid Supabase project URL');
  const headers={apikey:key,...(key.startsWith('eyJ')?{authorization:'Bearer '+key}:{})};
  function object(k,download=false){
    if(!/^[a-f0-9-]{36}$/.test(k))throw Error('Invalid image key');
    return new URL('/storage/v1/object/'+(download?'authenticated/':'')+'ecotrack-photos/'+k+'.jpg',base);
  }
  return {
    async put(k,body){
      const r=await fetcher(object(k),{method:'POST',headers:{...headers,'content-type':'image/jpeg','x-upsert':'false'},body});
      if(!r.ok)throw Error('Cloud image upload failed ('+r.status+')');
    },
    async get(k){
      const r=await fetcher(object(k,true),{headers,cache:'no-store'});
      if(r.status===404)return null;
      if(!r.ok)throw Error('Cloud image download failed ('+r.status+')');
      return {body:await r.arrayBuffer()};
    }
  };
}

export function openCloudStore(config=process.env) {
  const {DATABASE_URL,SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,ECOTRACK_DESK_KEY,ECOTRACK_ADMIN_PASSWORD,SUPABASE_DB_CA}=config;
  if(!DATABASE_URL||!SUPABASE_URL||!SUPABASE_SERVICE_ROLE_KEY||!(/^[a-f0-9]{64}$/i.test(ECOTRACK_DESK_KEY||'')))throw Error('Cloud settings missing');
  if(ECOTRACK_ADMIN_PASSWORD && (ECOTRACK_ADMIN_PASSWORD.length<12||ECOTRACK_ADMIN_PASSWORD.length>128))throw Error('Invalid initial admin password length');
  const bucket=supabaseBucket(SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY);
  const sql=postgres(DATABASE_URL,{prepare:false,max:1,idle_timeout:20,connect_timeout:10,ssl:SUPABASE_DB_CA?{ca:SUPABASE_DB_CA.replaceAll('\\n','\n'),rejectUnauthorized:true}:'require'});
  return {DESK_KEY:ECOTRACK_DESK_KEY,ADMIN_SETUP_PASSWORD:ECOTRACK_ADMIN_PASSWORD||'',CLOUD:true,
    BUCKET:bucket,
    DB:postgresAdapter(async (statement,args)=>{
      const result=await sql.unsafe(statement,args);
      return {rows:result,changes:result.count??0};
    })
  };
}
