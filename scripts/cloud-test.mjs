import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {postgresAdapter,supabaseBucket} from './cloud-storage.mjs';
import {createHandler} from '../api/index.js';
import {randomBytes} from 'node:crypto';

const pg=new PGlite();
try {
  await pg.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA storage; CREATE TABLE storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);');
  const migration=readFileSync('supabase/migrations/202612250001_ecotrack.sql','utf8');
  await pg.exec(migration);
  await pg.exec(migration);
  assert.equal((await pg.query("SELECT public FROM storage.buckets WHERE id='ecotrack-photos'")).rows[0].public,false);
  assert.equal((await pg.query("SELECT has_schema_privilege('anon','ecotrack','USAGE') ok")).rows[0].ok,false);

  // Emulated Supabase Storage HTTP service: test the actual request/response adapter.
  const images=new Map();
  const storage=supabaseBucket('https://example.supabase.co','eyJtest-server-key',async (url,options)=>{
    assert.equal(url.origin,'https://example.supabase.co');
    assert.equal(options.headers.apikey,'eyJtest-server-key');
    assert.equal(options.headers.authorization,'Bearer eyJtest-server-key');
    const key=url.pathname.split('/').pop();
    assert.ok(url.pathname.includes('/ecotrack-photos/'));
    if(options.method==='POST'){
      assert.equal(options.headers['x-upsert'],'false');
      assert.equal(options.headers['content-type'],'image/jpeg');
      assert.ok(!images.has(key));
      images.set(key,Buffer.from(options.body));
      return new Response('{}',{status:200});
    }
    assert.ok(url.pathname.includes('/authenticated/'));
    return images.has(key)?new Response(images.get(key)):new Response('',{status:404});
  });
  const password=crypto.randomUUID(),env={CLOUD:true,DESK_KEY:randomBytes(32).toString('hex'),ADMIN_SETUP_PASSWORD:password,BUCKET:storage,
    DB:postgresAdapter(async(sql,args)=>{const r=await pg.query(sql,args);return {rows:r.rows,changes:r.affectedRows??0}})};
  let handler=createHandler(()=>env),token='';
  const api=async(path,data,status=200,raw=false)=>{
    const u=new URL(path,'https://ecotrack.example');
    u.searchParams.set('__eco_path',u.pathname.slice(1));
    u.pathname='/api/index';
    const response=await handler(new Request(u,{method:data?'POST':'GET',headers:{'X-Desk':token,'X-EcoTrack':'1','origin':'https://ecotrack.example','x-vercel-forwarded-for':'192.0.2.1'},body:data?JSON.stringify(data):undefined}));
    assert.equal(response.status,status,path);
    return raw?Buffer.from(await response.arrayBuffer()):response.json();
  };
  assert.equal(Object.keys(await api('/districts')).length,790);
  const bodies=await api('/directory?d=525');
  const rural=bodies.find(b=>b[2]==='P')[0],urban='253189';
  const resident=crypto.randomUUID(),photoBytes=readFileSync('scripts/fixture.jpg'),photo='data:image/jpeg;base64,'+photoBytes.toString('base64');
  const base={district:'525',authority:urban,resident,category:'Other',address:'Test street',details:'Sample',photo};
  const {id}=await api('/submit',base);
  await api('/reports?mode=admin',null,403);
  await api('/desk-login',{user:'admin',password:'unauthorized-admin-123',setup:true},401);
  token=(await api('/desk-login',{user:'admin',password,setup:true})).token;
  const creds=await api('/desk-credentials',{district:'525',code:urban});
  const other=await api('/desk-credentials',{district:'525',code:rural});
  const review=await api('/submit',{...base,authority:'review'});
  await api('/update',{id:review.id,action:'route',to:rural});
  await api('/desk-logout',{});
  await api('/reports?mode=admin',null,403);
  // A fresh function instance keeps database records, sessions and fixed credentials.
  handler=createHandler(()=>({...env}));
  token=(await api('/desk-login',{user:creds.id,password:creds.password})).token;
  const [report]=await api('/reports?mode=office&code='+urban);
  assert.equal(report.id,id);
  assert.equal(typeof report.created,'number');
  await api('/reports?mode=office&code='+rural,null,403);
  await api('/image?key='+report.photo,null,403);
  assert.deepEqual(await api(report.photoUrl,null,200,true),photoBytes);
  await api(report.photoUrl+'bad',null,403);
  await api('/update',{id,office:urban,action:'start',assignee:'Team A'});
  await api('/update',{id,office:urban,action:'finish',photo});
  token='';
  await api('/update',{id,resident,action:'reopen'});
  token=(await api('/desk-login',{user:creds.id,password:creds.password})).token;
  await api('/update',{id,office:urban,action:'finish',photo});
  token='';
  await api('/update',{id,resident,action:'verify'});
  const reports=await api('/reports?mode=resident&code='+resident);
  assert.equal(reports.find(r=>r.id===id).status,'Resolved');
  assert.deepEqual(await api(reports.find(r=>r.id===id).proofUrl,null,200,true),photoBytes);
  assert.equal((await api('/reports?mode=resident&code='+crypto.randomUUID())).length,0);
  token=(await api('/desk-login',{user:other.id,password:other.password})).token;
  const pickup=await api('/submit',{...base,authority:rural,category:'Pickup 2099-02-01 · Other'});
  await api('/update',{id:pickup.id,office:rural,action:'reschedule',date:'2099-02-14'});
  assert.equal((await api('/reports?mode=office&code='+rural)).find(r=>r.id===pickup.id).category,'Pickup 2099-02-14 · Other');
  assert.deepEqual(await api('/summary'),{n:3,done:1});
  console.log('Cloud API, real PostgreSQL engine, migration, access controls, verified photo links, routing, rescheduling and full complaint lifecycle passed.');
}finally{await pg.close()}
