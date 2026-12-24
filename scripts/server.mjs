import http from 'node:http';
import { openStore } from './storage.mjs';
import worker from '../dist/server/index.js';
export async function launch(dir,port){
  const store=openStore(dir);
  const server=http.createServer(async (req,res)=>{
    try{
      const host=req.headers.host;
      if(!/^(localhost|127\.0\.0\.1):\d+$/.test(host)) {res.writeHead(403);res.end();return;}
      const chunks=[];let size=0;
      for await (const b of req){
        size+=b.length;
        if(size>2500000){res.writeHead(413,{'content-type':'application/json'});res.end('{"error":"Choose a smaller image."}');return;}
        chunks.push(b);
      }
      const request=new Request('http://'+host+req.url,{method:req.method,headers:req.headers,body:size?Buffer.concat(chunks):undefined});
      const result=await worker.fetch(request,store.env);
      const bytes=Buffer.from(await result.arrayBuffer());
      res.writeHead(result.status,{...Object.fromEntries(result.headers),'referrer-policy':'no-referrer','x-content-type-options':'nosniff'});
      res.end(bytes);
    }catch{
      res.writeHead(400,{'content-type':'application/json'});
      res.end('{"error":"Invalid request."}');
    }
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(port,'127.0.0.1',resolve));
  return {url:'http://127.0.0.1:'+server.address().port,stop:()=>new Promise(resolve=>server.close(()=>{store.close();resolve()}))};
}
