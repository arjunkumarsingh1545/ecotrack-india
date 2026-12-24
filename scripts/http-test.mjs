import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {launch} from './server.mjs';
const root=mkdtempSync(join(tmpdir(),'ecotrack-test-'));
let server,token='';
async function request(path,data,status=200){
  const res=await fetch(server.url+path,{method:data?'POST':'GET',headers:{'content-type':'application/json','X-Desk':token,'X-EcoTrack':'1',origin:server.url},body:data?JSON.stringify(data):undefined});
  assert.equal(res.status,status,path);
  return res.json();
}
try{
  server=await launch(root,0);
  for(const path of ['/','/style.css','/app.js','/park.webp']){
    const response=await fetch(server.url+path);
    assert.equal(response.status,200);
    assert.ok((await response.arrayBuffer()).byteLength>1000);
  }
  await request('/.ecotrack/desk.key',undefined,403);
  const resident=crypto.randomUUID();
  const password=crypto.randomUUID();
  const photo='data:image/jpeg;base64,'+readFileSync('scripts/fixture.jpg').toString('base64');
  const sample={district:'525',authority:'253189',resident,category:'Other',address:'Park',details:'Test',photo};
  const ticket=await request('/submit',sample);
  token=(await request('/desk-login',{user:'admin',password,setup:true})).token;
  const account=await request('/desk-credentials',{district:sample.district,code:sample.authority});
  await request('/desk-logout',{});
  await server.stop();server=null;
  server=await launch(root,0);
  assert.equal((await request('/desk-session')).setup,false);
  token=(await request('/desk-login',{user:'admin',password})).token;
  assert.deepEqual(await request('/desk-credentials',{district:sample.district,code:sample.authority}),account);
  token=(await request('/desk-login',{user:account.id,password:account.password})).token;
  const [report]=await request('/reports?mode=office&code='+sample.authority);
  assert.equal(report.id,ticket.id);
  const picture=await fetch(server.url+'/image?key='+report.photo);
  assert.deepEqual(Buffer.from(await picture.arrayBuffer()),readFileSync('scripts/fixture.jpg'));
  for(const action of ['start','finish'])await request('/update',{id:report.id,office:sample.authority,action,photo});
  await request('/update',{id:report.id,resident,action:'verify'});
  assert.deepEqual(await request('/summary'),{n:1,done:1});
  console.log('HTTP, static assets, database restart, credentials, photo storage and resolution passed.');
}finally{
  if(server)await server.stop();
  rmSync(root,{recursive:true,force:true});
}
