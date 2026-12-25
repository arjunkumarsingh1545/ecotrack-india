import worker from '../dist/server/index.js';
import {openCloudStore} from '../scripts/cloud-storage.mjs';
let env;
const routes=new Set(['districts','directory','image','desk-session','summary','reports','desk-login','desk-credentials','desk-logout','submit','update']);
export function createHandler(getEnv){
  return async function handler(req){
    try{
      const url=new URL(req.url);
      const path=url.searchParams.get('__eco_path') || url.pathname.slice(1);
      url.searchParams.delete('__eco_path');
      if(!routes.has(path))return new Response('Not found',{status:404});
      url.pathname='/'+path;
      const length=Number(req.headers.get('content-length')||0);
      if(length>2500000)return Response.json({error:'Choose a smaller image.'},{status:413});
      const headers=new Headers(req.headers);
      headers.delete('cf-connecting-ip');
      const ip=headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
      if(ip)headers.set('cf-connecting-ip',ip);
      let body;
      if(req.method!=='GET'&&req.method!=='HEAD'){
        body=await req.arrayBuffer();
        if(body.byteLength>2500000)return Response.json({error:'Choose a smaller image.'},{status:413});
      }
      const response=await worker.fetch(new Request(url,{method:req.method,headers,body}),getEnv());
      response.headers.set('referrer-policy','no-referrer');
      response.headers.set('x-content-type-options','nosniff');
      return response;
    }catch{
      console.error('EcoTrack API configuration or request failure');
      return Response.json({error:'Cloud service unavailable. Check the deployment configuration.'},{status:503,headers:{'cache-control':'no-store'}});
    }
  };
}
export default {fetch:createHandler(()=>env??=openCloudStore())};
