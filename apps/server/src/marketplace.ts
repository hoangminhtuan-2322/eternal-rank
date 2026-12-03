import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import {transaction,type Db,type Tx} from './db.ts';
import {itemById} from '../../../packages/content/src/items.ts';
import {BAG_LIMIT,MATERIAL_LIMIT} from '../../../packages/game-core/src/economy.ts';
import {MAX_GOLD} from '../../../packages/game-core/src/progression.ts';
import {validPrice,validMaterialPrice,splitPrice,nextBid,ORDER_CAP,AUCTION_MS,MARKET_TAX,MATERIAL_LOT_CAP} from '../../../packages/game-core/src/marketplace.ts';
class Problem extends Error{readonly status:number;constructor(code:string,status=409){super(code);this.status=status;}}
const fail=(code:string,status=409):never=>{throw new Problem(code,status);};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
type Order={id:string;owner_id:string;kind:'sell'|'buy'|'auction'|'direct';item_id:string;upgrade:number;quantity:number;asset_id:string|null;target_id:string|null;bidder_id:string|null;price:string;status:string;end_at:Date|null};
type Wallet={character_id:string;gold:string;revision:number};
type Command={requestId:string;action:string;[key:string]:unknown};
function parse(req:FastifyRequest):Command{
 const v=req.body&&typeof req.body==='object'&&!Array.isArray(req.body)?req.body as Record<string,unknown>:{};
 const {requestId,action}=v;
 if(!uuid(requestId)||typeof action!=='string')throw new Problem('INVALID_INPUT',400);
 const fields:Record<string,string[]>={sell:['gearId','price'],buy:['item','upgrade','price'],sellMaterial:['item','quantity','price'],buyMaterial:['item','quantity','price'],fillMaterial:['orderId'],auction:['gearId','price'],direct:['gearId','price','target'],accept:['orderId'],fill:['orderId','gearId'],bid:['orderId','price'],cancel:['orderId'],settle:['orderId'],claimGear:['gearId'],claimGold:['creditId']};
 if(!Object.hasOwn(fields,action)||!exact(v,['requestId','action',...fields[action]]))throw new Problem('INVALID_INPUT',400);
 const c:Command={requestId:requestId.toLowerCase(),action};
 for(const k of fields[action]){
  const x=v[k];
  if(k==='gearId'||k==='orderId'||k==='creditId'){if(!uuid(x))throw new Problem('INVALID_INPUT',400);c[k]=x.toLowerCase();}
  else if(k==='price'){if(typeof x!=='number'||!Number.isSafeInteger(x)||x<20||x>MAX_GOLD)throw new Problem('INVALID_INPUT',400);c[k]=x;}
  else if(k==='quantity'){if(typeof x!=='number'||!Number.isSafeInteger(x)||x<1||x>MATERIAL_LOT_CAP)throw new Problem('INVALID_INPUT',400);c[k]=x;}
  else if(k==='upgrade'){if(typeof x!=='number'||!Number.isSafeInteger(x)||x<0||x>10)throw new Problem('INVALID_INPUT',400);c[k]=x;}
  else if(k==='target'){if(typeof x!=='string'||x.length<3||x.length>24)throw new Problem('INVALID_INPUT',400);c[k]=x.normalize('NFC').trim().toLowerCase().normalize('NFC');}
  else{if(typeof x!=='string'||!itemById(x)||(itemById(x)?.kind==='material')!==['sellMaterial','buyMaterial'].includes(action))throw new Problem('INVALID_INPUT',400);c[k]=x;}
 }
 return c;
}
async function lock(tx:Tx,user:string):Promise<Wallet>{
 const c=(await tx.query("SELECT c.id FROM er.characters c JOIN er.users u ON u.id=c.owner_id WHERE c.owner_id=$1 AND u.status='active'",[user])).rows[0];if(!c)throw new Problem('CHARACTER_REQUIRED');
 await tx.query('INSERT INTO er.progression(character_id) VALUES($1) ON CONFLICT DO NOTHING',[c.id]);
 return (await tx.query('SELECT character_id,gold,revision FROM er.progression WHERE character_id=$1 FOR UPDATE',[c.id])).rows[0];
}
async function debit(tx:Tx,w:Wallet,amount:number){
 const next=Number(w.gold)-amount;if(next<0||next>MAX_GOLD)throw new Problem(amount>0?'NOT_ENOUGH_GOLD':'GOLD_CAP');
 const r=(await tx.query('UPDATE er.progression SET gold=$2,revision=revision+1 WHERE character_id=$1 RETURNING gold,revision',[w.character_id,next])).rows[0];w.gold=r.gold;w.revision=r.revision;
}
async function escrow(tx:Tx,w:Wallet,gearId:unknown){
 const gear=(await tx.query('SELECT id,item_id,slot,upgrade,equipped FROM er.inventory_gear WHERE id=$1 AND character_id=$2',[gearId,w.character_id])).rows[0];if(!gear)throw new Problem('ITEM_NOT_FOUND',404);if(gear.equipped)throw new Problem('UNEQUIP_FIRST');
 if(!itemById(gear.item_id)||itemById(gear.item_id)?.kind!==gear.slot)throw Error('Invalid inventory template');
 await tx.query('DELETE FROM er.inventory_gear WHERE id=$1 AND character_id=$2',[gear.id,w.character_id]);
 await tx.query('INSERT INTO er.market_assets(id,character_id,item_id,slot,upgrade) VALUES($1,$2,$3,$4,$5)',[gear.id,w.character_id,gear.item_id,gear.slot,gear.upgrade]);
 await debit(tx,w,0);return gear as {id:string;item_id:string;slot:string;upgrade:number};
}
async function changeMaterial(tx:Tx,id:string,item:string,delta:number){
 const current=(await tx.query('SELECT quantity FROM er.inventory_materials WHERE character_id=$1 AND item_id=$2',[id,item])).rows[0]?.quantity??0;
 const n=current+delta;if(n<0)throw new Problem('MATERIAL_REQUIRED');if(n>MATERIAL_LIMIT)throw new Problem('BAG_FULL');
 await tx.query('INSERT INTO er.inventory_materials(character_id,item_id,quantity) VALUES($1,$2,$3) ON CONFLICT(character_id,item_id) DO UPDATE SET quantity=EXCLUDED.quantity',[id,item,n]);
}
async function escrowMaterial(tx:Tx,w:Wallet,item:string,quantity:number){
 if(itemById(item)?.kind!=='material'||!Number.isSafeInteger(quantity)||quantity<1||quantity>MATERIAL_LOT_CAP)throw new Problem('INVALID_INPUT',400);
 await changeMaterial(tx,w.character_id,item,-quantity);
 const g=(await tx.query("INSERT INTO er.market_assets(id,character_id,item_id,slot,upgrade,quantity) VALUES(gen_random_uuid(),$1,$2,'material',0,$3) RETURNING id",[w.character_id,item,quantity])).rows[0];
 await debit(tx,w,0);return g.id as string;
}
async function credit(tx:Tx,id:string,order:string,amount:number,reason:'sale'|'refund'){
 await tx.query('INSERT INTO er.market_gold(character_id,order_id,amount,reason) VALUES($1,$2,$3,$4)',[id,order,amount,reason]);
}
async function deliver(tx:Tx,id:string,owner:string,recipient:string){
 const r=await tx.query('UPDATE er.market_assets SET character_id=$3,ready=true WHERE id=$1 AND character_id=$2 AND NOT ready',[id,owner,recipient]);if(r.rowCount!==1)throw Error('Escrow asset mismatch');
}
async function settle(tx:Tx,o:Order,seller:string,buyer:string,gearId:string){
 const {price,tax,net}=splitPrice(Number(o.price));if(seller===buyer)throw new Problem('SELF_TRADE');
 await deliver(tx,gearId,seller,buyer);await credit(tx,seller,o.id,net,'sale');
 await tx.query("UPDATE er.market_orders SET status='filled' WHERE id=$1 AND status='open'",[o.id]);
 const trade=(await tx.query('INSERT INTO er.market_trades(order_id,seller_id,buyer_id,asset_id,item_id,upgrade,price,tax,kind,quantity) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id',[o.id,seller,buyer,gearId,o.item_id,o.upgrade,price,tax,o.kind,o.quantity])).rows[0];
 return {orderId:o.id,tradeId:trade.id,gearId,quantity:o.quantity,price,tax,net,status:'filled'};
}
async function order(tx:Tx,id:unknown):Promise<Order>{const o=(await tx.query("SELECT * FROM er.market_orders WHERE id=$1 AND status='open'",[id])).rows[0];if(!o)throw new Problem('ORDER_NOT_FOUND',404);return o;}
async function board(tx:Tx,w:Wallet){
 const id=w.character_id;
 const orders=(await tx.query("SELECT o.*,c.name AS owner_name FROM er.market_orders o JOIN er.characters c ON c.id=o.owner_id WHERE o.status='open' AND (o.kind<>'direct' OR o.owner_id=$1 OR o.target_id=$1) ORDER BY (o.owner_id=$1 OR o.target_id=$1 OR o.bidder_id=$1) DESC NULLS LAST,o.created_at DESC LIMIT 500",[id])).rows.map(o=>({id:o.id,kind:o.kind,item:o.item_id,upgrade:o.upgrade,quantity:o.quantity,price:Number(o.price),ownerName:o.owner_name,mine:o.owner_id===id,target:o.target_id===id,leading:o.bidder_id===id,hasBid:!!o.bidder_id,endAt:o.end_at}));
 const deliveries=(await tx.query('SELECT id,item_id,slot,upgrade,quantity FROM er.market_assets WHERE character_id=$1 AND ready ORDER BY created_at,id LIMIT 120',[id])).rows;
 const credits=(await tx.query('SELECT id,amount,reason FROM er.market_gold WHERE character_id=$1 AND claimed_at IS NULL ORDER BY created_at,id LIMIT 100',[id])).rows.map(r=>({...r,amount:Number(r.amount)}));
 const history=(await tx.query('SELECT id,item_id,upgrade,quantity,price,tax,kind,created_at,seller_id=$1 AS sold FROM er.market_trades WHERE buyer_id=$1 OR seller_id=$1 ORDER BY created_at DESC LIMIT 30',[id])).rows.map(r=>({...r,price:Number(r.price),tax:Number(r.tax)}));
 const prices=(await tx.query("SELECT item_id,upgrade,quantity,price,kind,created_at FROM er.market_trades WHERE kind<>'direct' ORDER BY created_at DESC LIMIT 50")).rows.map(r=>({...r,price:Number(r.price)}));
 const gear=(await tx.query('SELECT id,item_id,upgrade FROM er.inventory_gear WHERE character_id=$1 AND NOT equipped ORDER BY created_at,id',[id])).rows;
 const materials=Object.fromEntries((await tx.query('SELECT item_id,quantity FROM er.inventory_materials WHERE character_id=$1',[id])).rows.map(r=>[r.item_id,r.quantity]));
 return {gold:Number(w.gold),orders,deliveries,credits,history,prices,gear,materials,tax:MARKET_TAX,orderCap:ORDER_CAP};
}
export function installMarketplace(api:FastifyInstance,db:Db|undefined,auth:(req:FastifyRequest)=>Promise<{id:string}|null>){
 const limits=new Map<string,{n:number;until:number}>();
 async function route(req:FastifyRequest,reply:FastifyReply,work:(tx:Tx,w:Wallet,now:number)=>Promise<unknown>){
  const u=await auth(req);if(!u)return reply.code(401).send({error:'UNAUTHORIZED'});
  const time=Date.now();for(const [k,v] of limits)if(v.until<=time)limits.delete(k);let b=limits.get(u.id);if(!b){if(limits.size>=50)return reply.code(429).send({error:'TRY_LATER'});b={n:0,until:time+10000};limits.set(u.id,b);}if(++b.n>45)return reply.code(429).send({error:'TRY_LATER'});
  try{return await transaction(db!,async tx=>{
   // Market serializes its own commands; only the acting player's progression row is locked.
   // Other participants receive durable credits/deliveries, not direct wallet or bag changes.
   await tx.query('SELECT pg_advisory_xact_lock(874310)');
   const w=await lock(tx,u.id),now=Number((await tx.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms')).rows[0].ms);
   return work(tx,w,now);
  });}catch(e){if(e instanceof Problem)return reply.code(e.status).send({error:e.message});throw e;}
 }
 api.get('/marketplace',(req,reply)=>route(req,reply,(tx,w)=>board(tx,w)));
 api.post('/marketplace/command',(req,reply)=>route(req,reply,async(tx,w,now)=>{
  const c=parse(req),id=w.character_id,key=JSON.stringify(c);
  const old=(await tx.query('SELECT command,receipt FROM er.market_commands WHERE character_id=$1 AND request_id=$2',[id,c.requestId])).rows[0];
  if(old){if(old.command!==key)throw new Problem('REQUEST_CONFLICT');return {receipt:old.receipt,snapshot:await board(tx,w)};}
  if((await tx.query('SELECT 1 FROM er.progress_battles WHERE character_id=$1 AND active',[id])).rowCount)throw new Problem('BATTLE_ACTIVE');
  let receipt:object;
  if(['sell','buy','auction','direct','sellMaterial','buyMaterial'].includes(c.action)){
   const n=(await tx.query("SELECT count(*)::int n FROM er.market_orders WHERE owner_id=$1 AND status='open'",[id])).rows[0].n;if(n>=ORDER_CAP)throw new Problem('ORDER_CAP');
   let item:string,upgrade:number,quantity=1,asset:string|null=null,target:string|null=null;
   const kind=c.action==='sellMaterial'?'sell':c.action==='buyMaterial'?'buy':c.action;
   if(c.action==='sellMaterial'||c.action==='buyMaterial'){item=c.item as string;upgrade=0;quantity=c.quantity as number;if(!validMaterialPrice(item,quantity,c.price))throw new Problem('PRICE_RANGE');if(c.action==='buyMaterial')await debit(tx,w,c.price);else asset=await escrowMaterial(tx,w,item,quantity);}
   else if(c.action==='buy'){item=c.item as string;upgrade=c.upgrade as number;if(!validPrice(item,upgrade,c.price))throw new Problem('PRICE_RANGE');await debit(tx,w,c.price);}
   else{const g=await escrow(tx,w,c.gearId);item=g.item_id;upgrade=g.upgrade;asset=g.id;if(!validPrice(item,upgrade,c.price))throw new Problem('PRICE_RANGE');}
   if(c.action==='direct'){
    const t=(await tx.query("SELECT c.id FROM er.characters c JOIN er.users u ON u.id=c.owner_id WHERE c.name_key=$1 AND u.status='active'",[c.target])).rows[0];if(!t||t.id===id)throw new Problem('INVALID_TARGET');target=t.id;
   }
   const o=(await tx.query('INSERT INTO er.market_orders(owner_id,kind,item_id,upgrade,asset_id,target_id,price,end_at,quantity) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id',[id,kind,item,upgrade,asset,target,c.price,c.action==='auction'?new Date(now+AUCTION_MS):null,quantity])).rows[0];
   receipt={action:c.action,orderId:o.id,status:'open'};
  }else if(c.action==='claimGear'){
   const g=(await tx.query('SELECT * FROM er.market_assets WHERE id=$1 AND character_id=$2 AND ready',[c.gearId,id])).rows[0];if(!g)throw new Problem('ITEM_NOT_FOUND',404);
   if(g.slot==='material')await changeMaterial(tx,id,g.item_id,g.quantity);
   else{const count=(await tx.query('SELECT count(*)::int n FROM er.inventory_gear WHERE character_id=$1',[id])).rows[0].n;if(count>=BAG_LIMIT)throw new Problem('BAG_FULL');await tx.query('INSERT INTO er.inventory_gear(id,character_id,item_id,slot,upgrade) VALUES($1,$2,$3,$4,$5)',[g.id,id,g.item_id,g.slot,g.upgrade]);}
   await tx.query('DELETE FROM er.market_assets WHERE id=$1',[g.id]);await debit(tx,w,0);receipt={action:c.action,gearId:g.id,quantity:g.quantity};
  }else if(c.action==='claimGold'){
   const g=(await tx.query('SELECT amount FROM er.market_gold WHERE id=$1 AND character_id=$2 AND claimed_at IS NULL',[c.creditId,id])).rows[0];if(!g)throw new Problem('CREDIT_NOT_FOUND',404);
   await debit(tx,w,-Number(g.amount));await tx.query('UPDATE er.market_gold SET claimed_at=clock_timestamp() WHERE id=$1',[c.creditId]);receipt={action:c.action,creditId:c.creditId,amount:Number(g.amount)};
  }else{
   const o=await order(tx,c.orderId);
   if(o.kind==='direct'&&o.owner_id!==id&&o.target_id!==id)throw new Problem('ORDER_NOT_FOUND',404);
   if(c.action==='cancel'){
    if(o.owner_id!==id)throw new Problem('ORDER_NOT_FOUND',404);
    if(o.kind==='auction'&&o.bidder_id)throw new Problem('BID_EXISTS');
    if(o.kind==='buy')await credit(tx,id,o.id,Number(o.price),'refund');else await deliver(tx,o.asset_id!,id,id);
    await tx.query("UPDATE er.market_orders SET status='cancelled' WHERE id=$1",[o.id]);receipt={action:c.action,orderId:o.id,status:'cancelled'};
   }else if(c.action==='accept'){
    if(o.kind!=='sell'&&o.kind!=='direct')throw new Problem('INVALID_ACTION',400);
    if(o.owner_id===id)throw new Problem('SELF_TRADE');
    await debit(tx,w,Number(o.price));receipt=await settle(tx,o,o.owner_id,id,o.asset_id!);
   }else if(c.action==='fillMaterial'){
    if(o.kind!=='buy'||itemById(o.item_id)?.kind!=='material')throw new Problem('INVALID_ACTION',400);if(o.owner_id===id)throw new Problem('SELF_TRADE');
    const asset=await escrowMaterial(tx,w,o.item_id,o.quantity);receipt=await settle(tx,o,id,o.owner_id,asset);
   }else if(c.action==='fill'){
    if(o.kind!=='buy'||itemById(o.item_id)?.kind==='material')throw new Problem('INVALID_ACTION',400);if(o.owner_id===id)throw new Problem('SELF_TRADE');
    const g=await escrow(tx,w,c.gearId);if(g.item_id!==o.item_id||g.upgrade!==o.upgrade)throw new Problem('ITEM_MISMATCH');receipt=await settle(tx,o,id,o.owner_id,g.id);
   }else if(c.action==='bid'){
    if(o.kind!=='auction'||!o.end_at||o.end_at.getTime()<=now)throw new Problem('AUCTION_CLOSED');
    if(o.owner_id===id||o.bidder_id===id)throw new Problem('SELF_TRADE');
    if(!validPrice(o.item_id,o.upgrade,c.price)||c.price<nextBid(Number(o.price),!!o.bidder_id))throw new Problem('BID_TOO_LOW_OR_HIGH');
    await debit(tx,w,c.price);if(o.bidder_id)await credit(tx,o.bidder_id,o.id,Number(o.price),'refund');
    await tx.query('UPDATE er.market_orders SET bidder_id=$2,price=$3 WHERE id=$1',[o.id,id,c.price]);receipt={action:c.action,orderId:o.id,price:c.price};
   }else if(c.action==='settle'){
    if(o.kind!=='auction'||!o.end_at||o.end_at.getTime()>now)throw new Problem('AUCTION_ACTIVE');
    if(o.owner_id!==id&&o.bidder_id!==id)throw new Problem('ORDER_NOT_FOUND',404);
    if(o.bidder_id)receipt=await settle(tx,o,o.owner_id,o.bidder_id,o.asset_id!);
    else{await deliver(tx,o.asset_id!,o.owner_id,o.owner_id);await tx.query("UPDATE er.market_orders SET status='cancelled' WHERE id=$1",[o.id]);receipt={action:c.action,orderId:o.id,status:'cancelled'};}
   }else throw new Problem('INVALID_ACTION',400);
  }
  await tx.query('INSERT INTO er.market_commands(character_id,request_id,command,receipt) VALUES($1,$2,$3,$4)',[id,c.requestId,key,JSON.stringify(receipt)]);
  return {receipt,snapshot:await board(tx,w)};
 }));
}
