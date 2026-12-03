import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import {transaction,type Db,type Tx} from './db.ts';
import {itemById,items,shops,type Slot} from '../../../packages/content/src/items.ts';
import {BAG_LIMIT,MATERIAL_LIMIT,upgradeCost,resale,equipmentBonuses,equipmentPower,type Gear} from '../../../packages/game-core/src/economy.ts';
import {recordPowerPeak} from './leaderboard-peaks.ts';
import {MAX_GOLD} from '../../../packages/game-core/src/progression.ts';
class Problem extends Error{readonly status:number;constructor(code:string,status=409){super(code);this.status=status;}}
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const body=(req:FastifyRequest)=>req.body&&typeof req.body==='object'&&!Array.isArray(req.body)?req.body as Record<string,unknown>:{};
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const integer=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=1&&v<=99;
type Wallet={character_id:string;gold:string;revision:number};
export async function readGear(tx:Tx,id:string):Promise<Gear[]>{return (await tx.query('SELECT id,item_id,slot,upgrade,equipped FROM er.inventory_gear WHERE character_id=$1 ORDER BY created_at,id',[id])).rows;}
async function materials(tx:Tx,id:string){return Object.fromEntries((await tx.query('SELECT item_id,quantity FROM er.inventory_materials WHERE character_id=$1',[id])).rows.map(r=>[r.item_id,r.quantity])) as Record<string,number>;}
async function snapshot(tx:Tx,w:Wallet){
 const gear=await readGear(tx,w.character_id),mat=await materials(tx,w.character_id),weapon=itemById(gear.find(g=>g.equipped&&g.slot==='weapon')?.item_id)?.weapon??'sword';
 return {gold:Number(w.gold),revision:w.revision,gear,materials:mat,capacity:BAG_LIMIT,equipmentPower:equipmentPower(equipmentBonuses(gear,weapon)),history:(await tx.query('SELECT request_id,receipt,created_at FROM er.economy_ledger WHERE character_id=$1 ORDER BY created_at DESC LIMIT 20',[w.character_id])).rows};
}
async function lock(tx:Tx,owner:string):Promise<Wallet>{
 const c=(await tx.query('SELECT id FROM er.characters WHERE owner_id=$1',[owner])).rows[0];if(!c)throw new Problem('CHARACTER_REQUIRED');
 await tx.query('INSERT INTO er.progression(character_id) VALUES($1) ON CONFLICT DO NOTHING',[c.id]);
 return (await tx.query('SELECT character_id,gold,revision FROM er.progression WHERE character_id=$1 FOR UPDATE',[c.id])).rows[0];
}
async function quantity(tx:Tx,id:string,item:string,change:number){
 const current=(await tx.query('SELECT quantity FROM er.inventory_materials WHERE character_id=$1 AND item_id=$2',[id,item])).rows[0]?.quantity??0;
 const next=current+change;if(next<0)throw new Problem('MATERIAL_REQUIRED');if(next>MATERIAL_LIMIT)throw new Problem('BAG_FULL');
 await tx.query('INSERT INTO er.inventory_materials(character_id,item_id,quantity) VALUES($1,$2,$3) ON CONFLICT(character_id,item_id) DO UPDATE SET quantity=EXCLUDED.quantity',[id,item,next]);
}
type Command={requestId:string;revision:number;action:'buy'|'sellMaterial';item:string;quantity:number}|{requestId:string;revision:number;action:'sell'|'equip'|'unequip'|'upgrade';gearId:string};
function parse(v:Record<string,unknown>):Command{
 const {requestId,revision,action}=v;
 if(!uuid(requestId)||typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<0)throw new Problem('INVALID_INPUT',400);
 if((action==='buy'||action==='sellMaterial')&&exact(v,['requestId','revision','action','item','quantity'])&&typeof v.item==='string'&&itemById(v.item)&&integer(v.quantity))return {requestId,revision,action,item:v.item,quantity:v.quantity};
 if((action==='sell'||action==='equip'||action==='unequip'||action==='upgrade')&&exact(v,['requestId','revision','action','gearId'])&&uuid(v.gearId))return {requestId,revision,action,gearId:v.gearId};
 throw new Problem('INVALID_INPUT',400);
}
export function installEconomy(api:FastifyInstance,db:Db|undefined,auth:(req:FastifyRequest)=>Promise<{id:string}|null>){
 const limits=new Map<string,{n:number;until:number}>();
 async function route(req:FastifyRequest,reply:FastifyReply,work:(tx:Tx,w:Wallet)=>Promise<unknown>){
  const user=await auth(req);if(!user)return reply.code(401).send({error:'UNAUTHORIZED'});
  const now=Date.now();for(const [id,b] of limits)if(b.until<=now)limits.delete(id);
  let b=limits.get(user.id);if(!b){if(limits.size>=50)return reply.code(429).send({error:'TRY_LATER'});b={n:0,until:now+10000};limits.set(user.id,b);}
  if(++b.n>40)return reply.code(429).send({error:'TRY_LATER'});
  try{return await transaction(db!,async tx=>work(tx,await lock(tx,user.id)));}catch(e){if(e instanceof Problem)return reply.code(e.status).send({error:e.message});throw e;}
 }
 api.get('/economy/catalog',async(req,reply)=>{if(!await auth(req))return reply.code(401).send({error:'UNAUTHORIZED'});return {items,shops};});
 api.get('/economy', (req,reply)=>route(req,reply,(tx,w)=>snapshot(tx,w)));
 api.post('/economy/command',(req,reply)=>route(req,reply,async(tx,w)=>{
  const c=parse(body(req)),id=w.character_id,key=JSON.stringify(c);
  const old=(await tx.query('SELECT command,receipt FROM er.economy_ledger WHERE character_id=$1 AND request_id=$2',[id,c.requestId])).rows[0];
  if(old){if(old.command!==key)throw new Problem('REQUEST_CONFLICT');return {receipt:old.receipt,snapshot:await snapshot(tx,w)};}
  if(c.revision!==w.revision)throw new Problem('STALE_PROGRESS');
  if((await tx.query('SELECT 1 FROM er.progress_battles WHERE character_id=$1 AND active',[id])).rowCount)throw new Problem('BATTLE_ACTIVE');
  let gold=Number(w.gold),delta=0,itemId='',gearId:string|undefined,upgrade:number|undefined,amount=1;let ore=0,crystal=0;
  if(c.action==='buy'||c.action==='sellMaterial'){
   const item=itemById(c.item)!;itemId=item.id;amount=c.quantity;
   if(c.action==='sellMaterial'){
    if(item.kind!=='material')throw new Problem('INVALID_INPUT',400);
    delta=resale(item)*amount;if(gold+delta>MAX_GOLD)throw new Problem('GOLD_CAP');await quantity(tx,id,item.id,-amount);
   }else{
    delta=-item.price*amount;if(gold+delta<0)throw new Problem('NOT_ENOUGH_GOLD');
    if(item.kind==='material')await quantity(tx,id,item.id,amount);
    else{if(amount!==1)throw new Problem('INVALID_INPUT',400);if((await readGear(tx,id)).length>=BAG_LIMIT)throw new Problem('BAG_FULL');
     gearId=(await tx.query('INSERT INTO er.inventory_gear(character_id,item_id,slot) VALUES($1,$2,$3) RETURNING id',[id,item.id,item.kind])).rows[0].id;}
   }
  }else{
   if(!('gearId' in c))throw new Problem('INVALID_INPUT',400);
   const gear=(await tx.query('SELECT id,item_id,slot,upgrade,equipped FROM er.inventory_gear WHERE id=$1 AND character_id=$2',[c.gearId,id])).rows[0] as Gear|undefined;
   if(!gear)throw new Problem('ITEM_NOT_FOUND',404);gearId=gear.id;itemId=gear.item_id;const item=itemById(itemId);if(!item||item.kind!==gear.slot)throw Error('Unknown stored item');
   if(c.action==='sell'){if(gear.equipped)throw new Problem('UNEQUIP_FIRST');delta=resale(item);if(gold+delta>MAX_GOLD)throw new Problem('GOLD_CAP');await tx.query('DELETE FROM er.inventory_gear WHERE id=$1 AND character_id=$2',[gear.id,id]);}
   if(c.action==='equip'){await tx.query('UPDATE er.inventory_gear SET equipped=false WHERE character_id=$1 AND slot=$2 AND equipped',[id,gear.slot]);await tx.query('UPDATE er.inventory_gear SET equipped=true WHERE id=$1 AND character_id=$2',[gear.id,id]);}
   if(c.action==='unequip')await tx.query('UPDATE er.inventory_gear SET equipped=false WHERE id=$1 AND character_id=$2',[gear.id,id]);
   if(c.action==='upgrade'){const cost=upgradeCost(item,gear.upgrade);if(!cost)throw new Problem('UPGRADE_CAP');delta=-cost.gold;if(gold+delta<0)throw new Problem('NOT_ENOUGH_GOLD');ore=cost.ore;crystal=cost.crystal;await quantity(tx,id,'ore',-ore);if(crystal)await quantity(tx,id,'crystal',-crystal);upgrade=gear.upgrade+1;await tx.query('UPDATE er.inventory_gear SET upgrade=$3 WHERE id=$1 AND character_id=$2',[gear.id,id,upgrade]);}
  }
  gold+=delta;if(gold<0||gold>MAX_GOLD)throw new Problem('GOLD_CAP');
  const next=(await tx.query('UPDATE er.progression SET gold=$2,revision=revision+1 WHERE character_id=$1 RETURNING character_id,gold,revision',[id,gold])).rows[0] as Wallet;
  const receipt={action:c.action,itemId,amount,gearId,upgrade,goldDelta:delta,gold,oreSpent:ore,crystalSpent:crystal};
  await tx.query('INSERT INTO er.economy_ledger(character_id,request_id,command,receipt) VALUES($1,$2,$3,$4)',[id,c.requestId,key,JSON.stringify(receipt)]);
  if(c.action==='equip'||c.action==='unequip'||c.action==='upgrade')await recordPowerPeak(tx,id);
  return {receipt,snapshot:await snapshot(tx,next)};
 }));
}
