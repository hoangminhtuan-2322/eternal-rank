import test from 'node:test';
import assert from 'node:assert/strict';
import {validCombat,decodeCombat} from '../../packages/game-core/src/combat-delta.ts';
import {OpenWorldCombat} from '../../packages/game-core/src/open-world-combat.ts';
import {packWorldSnapshot} from '../../packages/game-core/src/world-wire.ts';
import {readWorldCharacter} from '../../apps/server/src/world-loadout.ts';
import {connectWorld} from '../../apps/client/src/world-connection.ts';
const self={id:'a',name:'A',kind:'ranger',x:800,y:650,vx:0,vy:0};
const combat=()=>new OpenWorldCombat('epoch').view(self,0);
const snapshot=(tick,ack)=>({tick,ack,self,peers:[],online:1});
test('read-only character loader maps real gear and missing progression without writes',async()=>{
 const gear=[{id:'g',item_id:'crossbow_0',slot:'weapon',upgrade:0,equipped:true},{id:'a',item_id:'armor_0',slot:'armor',upgrade:0,equipped:true}];
 const row={id:'a',name:'A',class_id:'ranger',exp:null,gear};let calls=0;
 const db={query:async(sql,args)=>{calls++;assert.match(sql,/^SELECT /);assert.doesNotMatch(sql,/\b(?:INSERT|UPDATE|DELETE)\b/i);assert.deepEqual(args,['owner']);return {rows:[row]};}};
 const character=await readWorldCharacter(db,'owner');assert.equal(calls,1);assert.equal(character.loadout.weapon,'crossbow');assert.equal(character.loadout.hp,12);assert.equal(character.loadout.attack,3);
 row.exp='100';row.gold='0';row.attrs={strength:0,vitality:0,intellect:0,agility:0};row.class_xp=0;row.weapon_xp={};row.skill_xp={};row.realm=0;row.rebirth=0;row.unlocked=0;
 assert.equal((await readWorldCharacter(db,'owner')).loadout.hp,14);assert.equal(calls,2);
 row.class_id='invalid';assert.equal(await readWorldCharacter(db,'owner'),undefined);
});
test('reject duplicate mob/drop ids and non-monotonic event sequences atomically',()=>{
 const c=new OpenWorldCombat('epoch'),a={...self,x:510,y:935};c.act(a,{kind:'skill',target:'mob-0'},0,new Set(['a']));
 const v=c.view(a,0);assert.ok(validCombat(v));
 const drop={id:'drop-1',item:'ore',quantity:1,x:510,y:935};
 for(const changes of [{mobs:[v.mobs[0],v.mobs[0]]},{drops:[drop,drop]},{events:[v.events[0],v.events[0]]},{events:[{...v.events[0],id:0}]},{events:[{...v.events[0],id:3},{...v.events[0],id:2}]}]){
  assert.equal(validCombat({...v,...changes}),false);assert.equal(decodeCombat({base:1,ack:2,changes},v,1,2),undefined);
 }
 assert.ok(validCombat(v));
});
test('transport rejects stale movement without publishing combat and recovers with full baseline',async()=>{
 const saved=Object.fromEntries(['window','document','navigator','fetch'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=Object.assign(new EventTarget(),{setTimeout});const doc=Object.assign(new EventTarget(),{hidden:false});
 const published=[],statuses=[],bases=[];let client;
 const c=combat();let finish;const done=new Promise(resolve=>{finish=resolve;});
 try{
  Object.defineProperty(globalThis,'window',{configurable:true,value:win});Object.defineProperty(globalThis,'document',{configurable:true,value:doc});Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}});
  globalThis.fetch=async(url,opts)=>{
   if(url.endsWith('/leave'))return new Response('{}');
   if(url.endsWith('/join'))return Response.json({lease:'lease',snapshot:snapshot(10,0),combat:c});
   const input=JSON.parse(opts.body);bases.push(input.base);
   if(input.seq===1)return Response.json({world:packWorldSnapshot(snapshot(11,1)),combat:{...c,ore:1}});
   if(input.seq===2)return Response.json({world:packWorldSnapshot(snapshot(9,2)),combat:{...c,ore:999}});
   return Response.json({world:packWorldSnapshot(snapshot(12,input.seq)),combat:{...c,ore:2}});
  };
  client=connectWorld({expectCombat:true,input:()=>new Set(),running:()=>false,clearInput:()=>{},status:s=>statuses.push(s),combat:v=>{if(v)published.push(v.ore);},snapshot:s=>{if(s.ack===3)finish();}});
  let timeout;try{await Promise.race([done,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('transport recovery timeout')),5000);})]);}finally{clearTimeout(timeout);}
  assert.deepEqual(bases,[0,1,0]);assert.deepEqual(published,[0,1,2]);assert.ok(statuses.includes('reconnecting'));
 }finally{client?.dispose();for(const [k,d] of Object.entries(saved)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}}
});
