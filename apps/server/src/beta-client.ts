import {createReadStream} from 'node:fs';
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import type {FastifyInstance} from 'fastify';

export async function installBetaClient(app:FastifyInstance,root:string){
 const page=await readFile(join(root,'index.html'));
 const assetRoot=join(root,'assets');
 const entries=await readdir(assetRoot,{withFileTypes:true});
 const assets=new Set(entries.filter(entry=>entry.isFile()&&/^[a-zA-Z0-9_-]+\.(js|css)$/.test(entry.name)).map(entry=>entry.name));
 if(!assets.size)throw Error('Build the beta client before starting the server');

 app.get('/',async(_req,reply)=>{
  const policy="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
  return reply.header('Content-Security-Policy',policy).type('text/html; charset=utf-8').send(page);
 });
 app.get<{Params:{asset:string}}>('/assets/:asset',async(req,reply)=>{
  const {asset}=req.params;
  if(!assets.has(asset))return reply.code(404).send({error:'NOT_FOUND'});
  return reply.type(asset.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8')
   .header('Cache-Control','public, max-age=31536000, immutable')
   .send(createReadStream(join(assetRoot,asset)));
 });
}
