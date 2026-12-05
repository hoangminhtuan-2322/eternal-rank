import {PassThrough} from 'node:stream';
import type {FastifyInstance,FastifyRequest} from 'fastify';

type Identity={id:string};
type Subscription={session:string;stream:PassThrough};
const durableWrite=/^\/api\/(characters$|progression\/(idle\/(start|claim)$|allocate$|ascend$|rebirth$|quests\/claim$)|economy\/command$|marketplace\/command$|season\/(claim|style)$)/;

export function installAccountSync(api:FastifyInstance,auth:(req:FastifyRequest)=>Promise<Identity|null>,sessionHash:(req:FastifyRequest)=>string|null,actors:WeakMap<FastifyRequest,string>){
 const subscriptions=new Map<string,Set<Subscription>>();
 let open=0;
 function send(stream:PassThrough,frame:string){
  if(!stream.destroyed&&!stream.write(frame))stream.destroy();
 }
 api.get('/sync/account',async(req,reply)=>{
  const user=await auth(req),session=sessionHash(req);
  if(!user||!session)return reply.code(401).send({error:'UNAUTHORIZED'});
  const channels=subscriptions.get(user.id)??new Set<Subscription>();
  if(channels.size>=3||open>=100)return reply.code(429).send({error:'TRY_LATER'});
  const stream=new PassThrough({highWaterMark:2048});
  const item={session,stream};
  channels.add(item);
  subscriptions.set(user.id,channels);
  open++;
  let verifying=false;
  let heartbeat:ReturnType<typeof setTimeout>;
  const verify=async()=>{
   if(verifying||stream.destroyed)return;
   verifying=true;
   try{
    if(!(await auth(req)))stream.destroy();
    else send(stream,': heartbeat\n\n');
   }catch{stream.destroy();}
   finally{verifying=false;}
  };
  // Spread the first verification across 15 seconds without extending the 45s revocation window.
  function scheduleHeartbeat(delay:number){
   heartbeat=setTimeout(()=>{scheduleHeartbeat(45000);void verify();},delay);
   heartbeat.unref();
  }
  scheduleHeartbeat(30000+Math.floor(Math.random()*15001));
  const close=()=>stream.destroy();
  reply.raw.once('close',close);
  stream.once('close',()=>{
   clearTimeout(heartbeat);
   reply.raw.off('close',close);
   channels.delete(item);
   open--;
   if(!channels.size)subscriptions.delete(user.id);
  });
  send(stream,'retry: 5000\n: ready\n\n');
  return reply.type('text/event-stream').header('Cache-Control','no-store, no-transform').header('X-Accel-Buffering','no').send(stream);
 });
 api.addHook('onResponse',async(req,reply)=>{
  if(req.method!=='POST'||reply.statusCode<200||reply.statusCode>=300||!durableWrite.test(req.routeOptions.url??''))return;
  const user=actors.get(req),session=sessionHash(req);
  if(!user||!session)return;
  for(const channel of subscriptions.get(user)??[]){
   if(channel.session!==session)send(channel.stream,'event: account-change\ndata: {}\n\n');
  }
 });
 api.addHook('preClose',async()=>{
  for(const channels of subscriptions.values())for(const channel of channels)channel.stream.destroy();
 });
}
