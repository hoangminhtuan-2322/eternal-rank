import {createReadStream} from 'node:fs';
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import type {FastifyInstance} from 'fastify';

const assetTypes: Readonly<Record<string,string>> = {
 js:'text/javascript; charset=utf-8',
 css:'text/css; charset=utf-8',
 webp:'image/webp',
};

export async function installBetaClient(app:FastifyInstance,root:string){
 const page=await readFile(join(root,'index.html'));
 const assetRoot=join(root,'assets');
 const entries=await readdir(assetRoot,{withFileTypes:true});
 const assets=new Map<string,string>();
 for(const entry of entries){
  const extension=/^[a-zA-Z0-9_-]+\.(js|css|webp)$/.exec(entry.name)?.[1];
  if(entry.isFile()&&extension)assets.set(entry.name,assetTypes[extension]);
 }
 if(![...assets.values()].some(type=>type.startsWith('text/')))throw Error('Build the beta client before starting the server');

 app.get('/',async(_req,reply)=>{
  const policy="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
  return reply.header('Content-Security-Policy',policy).type('text/html; charset=utf-8').send(page);
 });
 app.get<{Params:{asset:string}}>('/assets/:asset',async(req,reply)=>{
  const {asset}=req.params;
  const contentType=assets.get(asset);
  if(!contentType)return reply.code(404).send({error:'NOT_FOUND'});
  return reply.type(contentType)
   .header('Cache-Control','public, max-age=31536000, immutable')
   .send(createReadStream(join(assetRoot,asset)));
 });
}
