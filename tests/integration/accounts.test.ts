import test from 'node:test';
import assert from 'node:assert/strict';
import {openDb} from '../../apps/server/src/db.ts';
import {migrate} from '../../apps/server/src/migrate.ts';
import {bootstrap} from '../../apps/server/src/bootstrap.ts';
import {buildApp} from '../../apps/server/src/app.ts';
import {randomToken,tokenHash,hashPassword,verifyPassword} from '../../apps/server/src/crypto.ts';
const url=process.env.ER_TEST_OWNER_URL;
if(!url||!url.includes('127.0.0.1')||!url.endsWith('/eternal_test'))throw Error('Isolated loopback test database required');
const owner=openDb(url);
const origin='http://localhost:5173',password='testing-password-123';
test('account database integration and authorization',async t=>{
 let runtime:ReturnType<typeof openDb>|undefined;let app:Awaited<ReturnType<typeof buildApp>>|undefined;
 try{
  await migrate(owner,1);
  const admin=await bootstrap(owner,'admin_test',password);
  const legacy=(await owner.query("INSERT INTO er.characters(owner_id,name,name_key,class_id,level,exp,gold) VALUES($1,'Legacy Hero','legacy hero','ranger',3,400,123) RETURNING id",[admin.id])).rows[0];
  await migrate(owner,2);
  await migrate(owner,3);
  await migrate(owner,4);
  const historical=(await owner.query("INSERT INTO er.progress_battles(character_id,state,active,completed_at) VALUES($1,'{\"outcome\":\"victory\"}',false,clock_timestamp()) RETURNING id",[legacy.id])).rows[0].id;
  await owner.query("INSERT INTO er.reward_ledger(character_id,source,source_id,reward) VALUES($1,'battle',$2,'{\"exp\":40,\"gold\":20,\"loot\":{\"gear\":null,\"material\":{\"ore\":2}}}')",[legacy.id,historical]);
  await migrate(owner,5);
  await owner.query('UPDATE er.progression SET exp=152100 WHERE character_id=$1',[legacy.id]);
  await migrate(owner,6);
  await migrate(owner,7);
  await migrate(owner,8);
  await migrate(owner,9);
  await migrate(owner,10);
  await migrate(owner);await migrate(owner);
  assert.equal((await owner.query('SELECT exp FROM er.progression WHERE character_id=$1',[legacy.id])).rows[0].exp,'206100');
  await owner.query('UPDATE er.progression SET exp=400 WHERE character_id=$1',[legacy.id]);
  assert.deepEqual((await owner.query("SELECT metric,amount FROM er.quest_counters WHERE character_id=$1 AND scope='life' ORDER BY metric",[legacy.id])).rows,[{metric:'hunt',amount:'1'},{metric:'ore',amount:'2'}]);
  assert.equal((await owner.query('SELECT count(*)::int n FROM er.quest_counters WHERE character_id=$1',[legacy.id])).rows[0].n,6);
  await owner.query('DELETE FROM er.quest_counters WHERE character_id=$1',[legacy.id]);await owner.query('DELETE FROM er.reward_ledger WHERE character_id=$1',[legacy.id]);await owner.query('DELETE FROM er.progress_battles WHERE id=$1',[historical]);
  assert.deepEqual((await owner.query('SELECT exp,gold FROM er.progression WHERE character_id=$1',[legacy.id])).rows[0],{exp:'400',gold:'123'});
  assert.deepEqual((await owner.query('SELECT version FROM er.schema_migrations ORDER BY version')).rows.map(r=>r.version),[1,2,3,4,5,6,7,8,9,10,11,12]);
  await owner.query('DELETE FROM er.progression WHERE character_id=$1',[legacy.id]);await owner.query('DELETE FROM er.characters WHERE id=$1',[legacy.id]);
  await assert.rejects(bootstrap(owner,'second_admin',password));
  await owner.query("CREATE ROLE er_ci_login LOGIN PASSWORD 'ephemeral-ci-only-password' IN ROLE eternal_app");
  runtime=openDb('postgresql://er_ci_login:ephemeral-ci-only-password@127.0.0.1:5432/eternal_test');
  app=await buildApp({db:runtime,origin,secure:true});
  const post=(path:string,payload:object={},cookie?:string,ip='127.0.0.1',from=origin)=>app!.inject({method:'POST',url:'/api'+path,payload,headers:{origin:from,...(cookie?{cookie}:{})},remoteAddress:ip});
  const get=(path:string,cookie?:string)=>app!.inject({method:'GET',url:'/api'+path,headers:cookie?{cookie}:{}});
  const login=async(name:string,ip='127.0.0.1')=>{
   const r=await post('/login',{username:name,password},undefined,ip);assert.equal(r.statusCode,200,r.body);const c=r.headers['set-cookie'];assert.equal(typeof c,'string');return String(c).split(';')[0];
  };
  let adminCookie='',playerCookie='',token='',playerId='';
  const issue=async()=>{const r=await post('/admin/invites',{},adminCookie);assert.equal(r.statusCode,201,r.body);return r.json() as {id:string;invite:string};};
  const register=(name:string,invite:string,ip='127.0.0.1')=>post('/register',{username:name,password,invite},undefined,ip);
  await t.test('migration, bootstrap, password hash and least privilege',async()=>{
   const r=await owner.query('SELECT password_hash,role FROM er.users WHERE id=$1',[admin.id]);assert.equal(r.rows[0].role,'admin');assert.notEqual(r.rows[0].password_hash,password);assert.equal(await verifyPassword(password,r.rows[0].password_hash),true);assert.equal(await verifyPassword('wrong-password-123',r.rows[0].password_hash),false);
   await assert.rejects(runtime!.query("UPDATE er.users SET role='admin'"));
   await assert.rejects(runtime!.query("INSERT INTO er.users(username,password_hash,role,slot) VALUES('illegal','x','admin',2)"));
   assert.equal((await app!.inject('/ready')).statusCode,200);
  });
  await t.test('login, cookie flags, origin check, generic invalid credentials',async()=>{
   const r=await post('/login',{username:'admin_test',password});assert.equal(r.statusCode,200,r.body);const cookie=String(r.headers['set-cookie']);assert.match(cookie,/HttpOnly/);assert.match(cookie,/Secure/);assert.match(cookie,/SameSite=Lax/);adminCookie=cookie.split(';')[0];
   const wrong=await post('/login',{username:'admin_test',password:'wrong-password-123'});
   const missing=await post('/login',{username:'not_found',password:'wrong-password-123'});
   assert.equal(wrong.statusCode,401);assert.equal(wrong.body,missing.body);
   assert.equal((await post('/logout',{},adminCookie,'127.0.0.1','https://foreign.invalid')).statusCode,403);
   assert.equal((await get('/me',adminCookie)).statusCode,200);
  });
  await t.test('invite issuance, redemption, duplicate username rollback, non-admin denied',async()=>{
   const i=await issue();token=i.invite;
   assert.equal((await register('Player_One',token)).statusCode,201);
   assert.equal((await register('player_two',token)).statusCode,409);
   const next=await issue();assert.equal((await register('player_one',next.invite)).statusCode,409);
   assert.equal((await register('player_two',next.invite)).statusCode,201);
   playerCookie=await login('player_one');playerId=(await get('/me',playerCookie)).json().user.id;
   assert.equal((await post('/admin/invites',{},playerCookie)).statusCode,403);
   assert.equal((await post('/admin/invites')).statusCode,401);
  });
  await t.test('one-use password recovery, authenticated issuance and six-character passwords',async()=>{
   const ip='127.0.3.20',path='/password-recovery';
   const current={password};
   assert.equal((await post(path+'/code',current,undefined,ip)).statusCode,401);
   assert.equal((await post(path+'/code',{password:'bad-password'},playerCookie,ip)).statusCode,401);
   const first=await post(path+'/code',current,playerCookie,ip);
   assert.equal(first.statusCode,201,first.body);
   const second=await post(path+'/code',current,playerCookie,ip);
   assert.equal(second.statusCode,201,second.body);
   const code=second.json().code;
   assert.notEqual(code,first.json().code);
   assert.equal((await owner.query('SELECT token_hash FROM er.password_recovery WHERE user_id=$1',[playerId])).rows[0].token_hash,tokenHash(code));
   await assert.rejects(runtime!.query('SELECT token_hash FROM er.password_recovery'));
   await assert.rejects(runtime!.query("UPDATE er.users SET password_hash='raw' WHERE id=$1",[playerId]));
   const reset=(username:string,value:string,newPassword:string,from=ip)=>post(path+'/reset',{username,code:value,password:newPassword},undefined,from);
   const unused=await reset('player_one',first.json().code,'a12345');
   const wrongUser=await reset('player_two',code,'a12345');
   assert.equal(unused.statusCode,400);assert.equal(unused.body,wrongUser.body);
   assert.equal((await reset('player_one',code,'12345','127.0.3.21')).json().error,'INVALID_INPUT');
   const outcomes=await Promise.all([reset('player_one',code,'a12345'),reset('player_one',code,'a12345')]);
   assert.deepEqual(outcomes.map(r=>r.statusCode).sort(),[200,400]);
   assert.equal((await get('/me',playerCookie)).statusCode,401);
   assert.equal((await reset('player_one',code,'b12345')).json().error,'RECOVERY_REJECTED');
   assert.equal((await post('/login',{username:'player_one',password},undefined,ip)).statusCode,401);
   const loginWithNew=await post('/login',{username:'player_one',password:'a12345'},undefined,ip);
   assert.equal(loginWithNew.statusCode,200,loginWithNew.body);
   const newSession=String(loginWithNew.headers['set-cookie']).split(';')[0];
   const replacement=await post(path+'/code',{password:'a12345'},newSession,ip);
   assert.equal(replacement.statusCode,201,replacement.body);
   const restored=await reset('player_one',replacement.json().code,password,'127.0.3.21');
   assert.equal(restored.statusCode,200,restored.body);
   playerCookie=await login('player_one',ip);
   assert.equal((await get('/me',playerCookie)).json().user.id,playerId);
  });
  await t.test('account changes reach another authenticated session over SSE',async()=>{
   const url=await app!.listen({host:'127.0.0.1',port:0});
   const signal=AbortSignal.timeout(6000);
   const second=await login('player_two','127.0.3.24');
   const client=await fetch(url+'/api/sync/account',{headers:{cookie:second},signal});
   assert.equal(client.status,200);
   assert.match(client.headers.get('content-type')??'',/^text\/event-stream/);
   const reader=client.body!.getReader();
   const decoder=new TextDecoder();
   try{
    assert.match(decoder.decode((await reader.read()).value),/: ready/);
    const foreign=await fetch(url+'/api/sync/account',{signal});
    assert.equal(foreign.status,401);
    await foreign.body?.cancel();
    assert.ok(playerCookie);
    const actor=await login('player_two','127.0.3.25');
    const created=await post('/characters',{name:'Sync Test Character',classId:'ranger'},actor,'127.0.3.25');
    assert.equal(created.statusCode,201,created.body);
    assert.match(decoder.decode((await reader.read()).value),/event: account-change/);
    assert.equal((await get('/me',second)).json().character.name,'Sync Test Character');
    const character=created.json().character.id;
    await owner.query('DELETE FROM er.characters WHERE id=$1',[character]);
   }finally{await reader.cancel();}
  });
  await t.test('expired and revoked invitations',async()=>{
   const i=await issue();await owner.query("UPDATE er.invites SET expires_at=now()-interval '1 second' WHERE id=$1",[i.id]);
   assert.equal((await register('expired_user',i.invite,'127.0.0.2')).statusCode,409);
   const j=await issue();assert.equal((await post('/admin/invites/'+j.id+'/revoke',{},adminCookie)).statusCode,200);
   assert.equal((await register('revoked_user',j.invite,'127.0.0.2')).statusCode,409);
  });
  await t.test('character starting stats server-owned, unique, persistent',async()=>{
   assert.equal((await post('/characters',{name:'Mage One',classId:'elementalist',gold:999},playerCookie)).statusCode,400);
   const c=await post('/characters',{name:'Mage One',classId:'elementalist'},playerCookie);assert.equal(c.statusCode,201,c.body);assert.equal(c.json().character.gold,'0');assert.equal(c.json().character.exp,'0');assert.equal(c.json().character.level,1);
   assert.equal((await post('/characters',{name:'Another',classId:'ranger'},playerCookie)).statusCode,409);
   const second=await login('player_two');assert.equal((await post('/characters',{name:'mage one',classId:'ranger'},second)).statusCode,409);
   assert.equal((await get('/me',playerCookie)).json().character.name,'Mage One');assert.equal((await get('/me',playerCookie)).json().character.level,1);assert.equal((await get('/me',second)).json().character,null);
   await assert.rejects(runtime!.query('UPDATE er.characters SET gold=999'));
  });
  await t.test('authenticated training rejects forged state and isolates encounters',async()=>{
   const start={weapon:'staff',enemy:'training_slime'};
   assert.equal((await post('/training/start',start)).statusCode,401);
   assert.equal((await post('/training/start',start,adminCookie)).statusCode,409);
   assert.equal((await post('/training/start',{...start,hp:99999},playerCookie)).statusCode,400);
   assert.equal((await post('/training/start',{weapon:'__proto__',enemy:'training_slime'},playerCookie)).statusCode,400);
   const initial=await post('/training/start',start,playerCookie);
   assert.equal(initial.statusCode,201,initial.body);const s=initial.json();
   assert.equal(s.state.kind,'elementalist');assert.equal(s.state.hp,90);assert.equal(s.state.turn,0);assert.equal(s.rewardsEnabled,false);
   assert.equal((await post('/training/start',start,playerCookie)).json().id,s.id);
   assert.equal((await get('/training',adminCookie)).statusCode,404);
   const action={id:s.id,seq:1,action:'attack'};
   assert.equal((await post('/training/action',action,adminCookie)).statusCode,404);
   assert.equal((await post('/training/action',{...action,damage:99999},playerCookie)).statusCode,400);
   assert.equal((await post('/training/action',{...action,seq:2},playerCookie)).statusCode,409);
   assert.equal((await post('/training/action',action,playerCookie,'127.0.0.1','https://foreign.invalid')).statusCode,403);
   const pair=await Promise.all([post('/training/action',action,playerCookie),post('/training/action',action,playerCookie)]);
   for(const response of pair){assert.equal(response.statusCode,200,response.body);assert.equal(response.json().state.turn,1);assert.equal(response.json().state.enemyHp,50);}
   assert.deepEqual(pair[0].json(),pair[1].json());
   assert.equal((await post('/training/action',{...action,action:'skill'},playerCookie)).statusCode,409);
   const profile=(await get('/me',playerCookie)).json();
   assert.equal(profile.character.exp,'0');assert.equal(profile.character.gold,'0');assert.equal(profile.character.level,1);
  });
  await t.test('active combat is authenticated, sequenced, timed and reward-free',async()=>{
   const start={weapon:'staff',enemy:'training_slime'};
   assert.equal((await post('/active-training/start',start)).statusCode,401);
   assert.equal((await post('/active-training/start',start,adminCookie)).statusCode,409);
   assert.equal((await post('/active-training/start',{...start,now:99999},playerCookie)).statusCode,400);
   const initial=await post('/active-training/start',start,playerCookie);
   assert.equal(initial.statusCode,201,initial.body);const battle=initial.json();
   assert.equal(battle.state.kind,'elementalist');assert.equal(battle.state.seq,0);assert.equal(battle.rewardsEnabled,false);
   assert.equal((await post('/active-training/start',start,playerCookie)).json().id,battle.id);
   assert.equal((await get('/active-training',adminCookie)).statusCode,404);
   const action={id:battle.id,seq:1,action:'attack'};
   assert.equal((await post('/active-training/action',action,adminCookie)).statusCode,404);
   assert.equal((await post('/active-training/action',{...action,damage:99999},playerCookie)).statusCode,400);
   assert.equal((await post('/active-training/action',{...action,seq:2},playerCookie)).statusCode,409);
   const pair=await Promise.all([post('/active-training/action',action,playerCookie),post('/active-training/action',action,playerCookie)]);
   for(const response of pair){assert.equal(response.statusCode,200,response.body);assert.equal(response.json().state.seq,1);assert.equal(response.json().state.enemyHp,50);}
   const tooFast=await post('/active-training/action',{...action,seq:2},playerCookie);
   assert.equal(tooFast.statusCode,409);assert.equal(tooFast.json().error,'ACTION_WAIT');
   assert.equal((await post('/active-training/action',action,playerCookie,'127.0.0.1','https://foreign.invalid')).statusCode,403);
   assert.equal((await get('/active-training',playerCookie)).json().state.seq,1);
   const ended=await post('/active-training/abandon',{id:battle.id},playerCookie);assert.equal(ended.json().state.outcome,'abandoned');
   const next=await post('/active-training/start',{weapon:'bow',enemy:'training_wolf'},playerCookie);assert.equal(next.statusCode,201);assert.notEqual(next.json().id,battle.id);
   assert.equal((await post('/active-training/action',action,playerCookie)).statusCode,404);
   const profile=(await get('/me',playerCookie)).json();assert.equal(profile.character.exp,'0');assert.equal(profile.character.gold,'0');
  });
  await t.test('spatial combat rejects tampered movement, shots and cross-account commands',async()=>{
   const start={weapon:'staff',enemy:'training_slime'};
   assert.equal((await post('/spatial-training/start',start)).statusCode,401);
   assert.equal((await post('/spatial-training/start',start,adminCookie)).statusCode,409);
   assert.equal((await post('/spatial-training/start',{...start,hp:9999},playerCookie)).statusCode,400);
   const response=await post('/spatial-training/start',start,playerCookie);
   assert.equal(response.statusCode,201,response.body);const b=response.json();
   assert.equal(b.state.player.x,175);assert.equal(b.state.kind,'elementalist');assert.equal(b.rewardsEnabled,false);
   const input={id:b.id,seq:1,command:{kind:'move',x:340,y:240}};
   assert.equal((await post('/spatial-training/action',input,adminCookie)).statusCode,404);
   assert.equal((await post('/spatial-training/action',{...input,damage:9999},playerCookie)).statusCode,400);
   assert.equal((await post('/spatial-training/action',{...input,command:{kind:'move',x:9999,y:240}},playerCookie)).statusCode,400);
   assert.equal((await post('/spatial-training/action',{...input,command:{kind:['move'],x:340,y:240}},playerCookie)).statusCode,400);
   assert.equal((await post('/spatial-training/action',{...input,seq:5},playerCookie)).statusCode,409);
   assert.equal((await post('/spatial-training/action',input,playerCookie,'127.0.0.1','https://foreign.invalid')).statusCode,403);
   const pair=await Promise.all([post('/spatial-training/action',input,playerCookie),post('/spatial-training/action',input,playerCookie)]);
   for(const p of pair){assert.equal(p.statusCode,200,p.body);assert.equal(p.json().state.seq,1);assert.equal(p.json().state.target.x,340);assert.ok(p.json().state.player.x<340);}
   const shot=await post('/spatial-training/action',{id:b.id,seq:2,command:{kind:'attack',x:600,y:240}},playerCookie);
   assert.equal(shot.statusCode,200,shot.body);assert.equal(shot.json().state.shots.length,1);
   assert.equal((await post('/spatial-training/action',{id:b.id,seq:3,command:{kind:'attack',x:600,y:240}},playerCookie)).json().error,'ACTION_WAIT');
   assert.equal((await get('/spatial-training',adminCookie)).statusCode,404);
   assert.equal((await post('/spatial-training/abandon',{id:b.id},playerCookie)).json().state.outcome,'abandoned');
   assert.equal((await get('/me',playerCookie)).json().character.gold,'0');
  });
  await t.test('durable reward battle, offline cap, duplicate claim, attribute and prestige gates',async()=>{
   const start={weapon:'staff',enemy:'training_slime'};
   assert.equal((await get('/progression')).statusCode,401);
   assert.equal((await post('/progression/battle/start',{...start,exp:999},playerCookie)).statusCode,400);
   assert.equal((await post('/progression/idle/start',{zone:0},playerCookie)).statusCode,409);
   assert.equal((await post('/progression/battle/start',{...start,enemy:'training_sentinel'},playerCookie)).statusCode,409);
   const started=await post('/progression/battle/start',start,playerCookie);assert.equal(started.statusCode,200,started.body);
   const b=started.json();assert.equal(b.rewardsEnabled,true);
   assert.equal((await post('/progression/idle/start',{zone:0},playerCookie)).json().error,'BATTLE_ACTIVE');
   assert.equal((await post('/progression/battle/action',{id:b.id,seq:1,command:{kind:'attack',x:600,y:240},damage:999},playerCookie)).statusCode,400);
   const c=(await owner.query('SELECT id FROM er.characters WHERE owner_id=$1',[playerId])).rows[0].id;
   // Disposable test owner sets near-victory state to exercise genuine final-hit path without wall-clock delays.
   const state={...b.state,player:{x:200,y:240},target:{x:200,y:240},foe:{x:250,y:240},enemyHp:1};
   await owner.query('UPDATE er.progress_battles SET state=$2 WHERE id=$1',[b.id,JSON.stringify(state)]);
   const command={id:b.id,seq:1,command:{kind:'skill',x:250,y:240}};
   const pair=await Promise.all([post('/progression/battle/action',command,playerCookie),post('/progression/battle/action',command,playerCookie)]);
   for(const v of pair){assert.equal(v.statusCode,200,v.body);assert.equal(v.json().state.seq,1);}
   await new Promise(resolve=>setTimeout(resolve,350));
   const finish=await Promise.all([get('/progression/battle',playerCookie),get('/progression/battle',playerCookie)]);
   for(const v of finish){assert.equal(v.statusCode,200,v.body);assert.equal(v.json().state.outcome,'victory');assert.equal(v.json().reward.exp,40);}
   const restarted=await buildApp({db:runtime,origin,secure:true});const saved=await restarted.inject({method:'GET',url:'/api/progression/battle',headers:{cookie:playerCookie}});assert.equal(saved.json().reward.gold,20);await restarted.close();
   assert.equal((await owner.query("SELECT count(*)::int n FROM er.reward_ledger WHERE source='battle' AND character_id=$1",[c])).rows[0].n,1);
   const idle=await post('/progression/idle/start',{zone:0},playerCookie);assert.equal(idle.statusCode,200,idle.body);const id=idle.json().id;
   assert.equal((await post('/progression/battle/start',start,playerCookie)).json().error,'IDLE_ACTIVE');
   assert.equal((await post('/progression/idle/start',{zone:0},playerCookie)).json().id,id);
   assert.equal((await post('/progression/idle/claim',{id,minutes:9999},playerCookie)).statusCode,400);
   await owner.query("UPDATE er.idle_runs SET started_at=clock_timestamp()-interval '20 hours' WHERE id=$1",[id]);
   const claims=await Promise.all([post('/progression/idle/claim',{id},playerCookie),post('/progression/idle/claim',{id},playerCookie)]);
   for(const v of claims){assert.equal(v.statusCode,200,v.body);assert.equal(v.json().minutes,720);assert.equal(v.json().reward.exp,2160);assert.equal(v.json().profile.exp,2200);assert.equal(v.json().profile.gold,1460);}
   assert.equal((await owner.query("SELECT count(*)::int n FROM er.reward_ledger WHERE source='idle' AND character_id=$1",[c])).rows[0].n,1);
   const p=(await get('/progression',playerCookie)).json().profile;
   assert.equal(p.level,5);assert.equal(p.weaponXp.staff,8);assert.equal(p.skillXp.staff,5);
   const a={revision:p.revision,attribute:'strength',count:1};
   const alloc=await Promise.all([post('/progression/allocate',a,playerCookie),post('/progression/allocate',a,playerCookie)]);
   assert.deepEqual(alloc.map(r=>r.statusCode).sort(),[200,409]);
   const fresh=(await get('/progression',playerCookie)).json().profile;assert.equal(fresh.attrs.strength,1);
   assert.equal((await post('/progression/ascend',{revision:fresh.revision},playerCookie)).statusCode,409);
   assert.equal((await post('/progression/rebirth',{revision:fresh.revision},playerCookie)).statusCode,409);
   const profile=(await get('/me',playerCookie)).json().character;assert.equal(profile.exp,'2200');assert.equal(profile.gold,'1460');assert.equal(profile.level,5);
   await assert.rejects(runtime!.query('DELETE FROM er.reward_ledger'));
  });
  await t.test('successful realm and rebirth transactions, cross-owner isolation and no reward on abandonment',async()=>{
   const second=await login('player_two','127.0.0.10');
   const made=await post('/characters',{name:'Realm Keeper',classId:'ranger'},second);
   assert.equal(made.statusCode,201,made.body);const cid=made.json().character.id;
   const mine=await get('/progression',second);assert.equal(mine.statusCode,200,mine.body);assert.equal(mine.json().profile.level,1);
   const original=(await owner.query('SELECT id FROM er.characters WHERE owner_id=$1',[playerId])).rows[0].id;
   const otherBattle=(await owner.query('SELECT id FROM er.progress_battles WHERE character_id=$1',[original])).rows[0].id;
   const otherIdle=(await owner.query('SELECT id FROM er.idle_runs WHERE character_id=$1',[original])).rows[0].id;
   assert.equal((await post('/progression/idle/claim',{id:otherIdle},second)).statusCode,404);
   assert.equal((await post('/progression/battle/abandon',{id:otherBattle},second)).statusCode,404);
   assert.equal((await post('/progression/battle/action',{id:otherBattle,seq:1,command:{kind:'guard'}},second)).statusCode,404);
   const battle=await post('/progression/battle/start',{weapon:'bow',enemy:'training_slime'},second);
   assert.equal(battle.statusCode,200,battle.body);
   const abandoned=await post('/progression/battle/abandon',{id:battle.json().id},second);
   assert.equal(abandoned.statusCode,200,abandoned.body);assert.equal(abandoned.json().state.outcome,'abandoned');assert.equal(abandoned.json().reward,null);
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.reward_ledger WHERE character_id=$1',[cid])).rows[0].n,0);
   // Seed a high-level test character only in isolated PostgreSQL, not through public API.
   await owner.query("UPDATE er.progression SET exp=2438100,gold=110000,attrs=$2,class_xp=400,weapon_xp=$3,skill_xp=$4,unlocked=3 WHERE character_id=$1",[cid,JSON.stringify({strength:12,vitality:20,intellect:5,agility:3}),JSON.stringify({bow:900}),JSON.stringify({bow:400})]);
   let p=(await get('/progression',second)).json().profile;
   assert.equal(p.level,100);assert.equal(p.points,257);
   const first={revision:p.revision};
   const race=await Promise.all([post('/progression/ascend',first,second),post('/progression/ascend',first,second)]);
   assert.deepEqual(race.map(r=>r.statusCode).sort(),[200,409]);
   p=race.find(r=>r.statusCode===200)!.json().profile;assert.equal(p.realm,1);assert.equal(p.gold,109000);
   for(const [realm,gold] of [[2,104000],[3,84000],[4,4000]]){
    const result=await post('/progression/ascend',{revision:p.revision},second);assert.equal(result.statusCode,200,result.body);p=result.json().profile;assert.equal(p.realm,realm);assert.equal(p.gold,gold);
   }
   assert.equal((await post('/progression/ascend',{revision:p.revision},second)).statusCode,409);
   const next={revision:p.revision};const reset=await Promise.all([post('/progression/rebirth',next,second),post('/progression/rebirth',next,second)]);
   assert.deepEqual(reset.map(r=>r.statusCode).sort(),[200,409]);
   const fresh=(await get('/progression',second)).json().profile;
   assert.equal(fresh.level,1);assert.equal(fresh.exp,0);assert.equal(fresh.realm,0);assert.equal(fresh.rebirth,1);assert.equal(fresh.gold,4000);assert.equal(fresh.classXp,400);assert.deepEqual(fresh.weaponXp,{bow:900});assert.deepEqual(fresh.skillXp,{bow:400});assert.equal(fresh.unlocked,3);assert.equal(fresh.points,0);assert.deepEqual(fresh.attrs,{strength:0,vitality:0,intellect:0,agility:0});
   assert.ok(fresh.power>mine.json().profile.power);
   const me=(await get('/me',second)).json().character;assert.equal(me.level,1);assert.equal(me.exp,'0');assert.equal(me.gold,'4000');
   const after=await post('/progression/battle/start',{weapon:'bow',enemy:'training_slime'},second);assert.equal(after.statusCode,200,after.body);assert.ok(after.json().state.maxHp>battle.json().state.maxHp);
   await post('/progression/battle/abandon',{id:after.json().id},second);
   assert.equal((await get('/me',playerCookie)).json().character.gold,'1460');
  });
  await t.test('economy transactions, ownership, replay, upgrade rollback and combat bonuses',async()=>{
   const {randomUUID}=await import('node:crypto');
   const state=async(cookie=playerCookie)=>{const r=await get('/economy',cookie);assert.equal(r.statusCode,200,r.body);return r.json();};
   const cmd=(v:object,cookie=playerCookie)=>post('/economy/command',v,cookie);
   assert.equal((await get('/economy')).statusCode,401);
   const catalog=(await get('/economy/catalog',playerCookie)).json();assert.equal(catalog.items.length,94);assert.equal(catalog.shops.length,6);
   let p=await state();assert.equal(p.gold,1460);assert.equal(p.gear.length,0);
   const buy={requestId:randomUUID(),revision:p.revision,action:'buy',item:'staff_0',quantity:1};
   assert.equal((await cmd({...buy,price:1})).statusCode,400);
   const pair=await Promise.all([cmd(buy),cmd(buy)]);
   for(const r of pair){assert.equal(r.statusCode,200,r.body);assert.equal(r.json().snapshot.gold,1360);assert.equal(r.json().snapshot.gear.length,1);}
   assert.deepEqual(pair[0].json().receipt,pair[1].json().receipt);
   assert.equal((await cmd({...buy,item:'sword_0'})).json().error,'REQUEST_CONFLICT');
   assert.equal((await cmd({...buy,requestId:randomUUID()})).json().error,'STALE_PROGRESS');
   p=await state();const id=p.gear[0].id;
   const second=await login('player_two','127.0.0.11');const their=await state(second);
   assert.equal((await cmd({requestId:randomUUID(),revision:their.revision,action:'sell',gearId:id},second)).statusCode,404);
   const mutate=async(v:object)=>{const r=await cmd({requestId:randomUUID(),revision:p.revision,...v});assert.equal(r.statusCode,200,r.body);p=r.json().snapshot;return r.json().receipt;};
   await mutate({action:'equip',gearId:id});assert.ok(p.equipmentPower>0);
   assert.equal((await cmd({requestId:randomUUID(),revision:p.revision,action:'sell',gearId:id})).json().error,'UNEQUIP_FIRST');
   const poor=await cmd({requestId:randomUUID(),revision:p.revision,action:'buy',item:'relic_eternal',quantity:1});assert.equal(poor.json().error,'NOT_ENOUGH_GOLD');
   assert.equal((await cmd({requestId:randomUUID(),revision:p.revision,action:'upgrade',gearId:id})).json().error,'MATERIAL_REQUIRED');
   await mutate({action:'buy',item:'ore',quantity:6});assert.equal(p.materials.ore,6);assert.equal(p.gold,1240);
   const upgrade={requestId:randomUUID(),revision:p.revision,action:'upgrade',gearId:id};
   const upgraded=await Promise.all([cmd(upgrade),cmd(upgrade)]);
   for(const r of upgraded){assert.equal(r.statusCode,200,r.body);assert.equal(r.json().snapshot.gear[0].upgrade,1);assert.equal(r.json().snapshot.materials.ore,5);assert.equal(r.json().snapshot.gold,1215);}
   p=await state();
   await mutate({action:'buy',item:'armor_0',quantity:1});const armor=p.gear.find((g:any)=>g.slot==='armor').id;
   await mutate({action:'equip',gearId:armor});assert.ok(p.equipmentPower>0);
   const arena=await post('/progression/battle/start',{weapon:'staff',enemy:'training_slime'},playerCookie);assert.equal(arena.statusCode,200,arena.body);assert.ok(arena.json().state.maxHp>=102);assert.ok(arena.json().state.bonuses.attack>=3);
   assert.equal((await cmd({requestId:randomUUID(),revision:p.revision,action:'unequip',gearId:id})).json().error,'BATTLE_ACTIVE');
   await post('/progression/battle/abandon',{id:arena.json().id},playerCookie);
   const c=(await owner.query('SELECT id FROM er.characters WHERE owner_id=$1',[playerId])).rows[0].id;
   await owner.query('UPDATE er.inventory_gear SET upgrade=4 WHERE id=$1',[id]);
   const before=await state();const failed=await cmd({requestId:randomUUID(),revision:before.revision,action:'upgrade',gearId:id});assert.equal(failed.json().error,'MATERIAL_REQUIRED');
   p=await state();assert.equal(p.gold,before.gold);assert.equal(p.revision,before.revision);assert.equal(p.materials.ore,before.materials.ore);assert.equal(p.gear.find((g:any)=>g.id===id).upgrade,4);
   await mutate({action:'unequip',gearId:id});const receipt=await mutate({action:'sell',gearId:id});assert.equal(receipt.goldDelta,40);assert.equal(p.gear.some((g:any)=>g.id===id),false);
   await mutate({action:'sellMaterial',item:'ore',quantity:1});assert.equal(p.materials.ore,4);assert.equal(p.gold,1163);
   assert.equal((await get('/me',playerCookie)).json().character.gold,String(p.gold));
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.economy_ledger WHERE character_id=$1',[c])).rows[0].n,9);
   await assert.rejects(runtime!.query('DELETE FROM er.economy_ledger'));
   await assert.rejects(runtime!.query("UPDATE er.inventory_materials SET quantity=-1 WHERE character_id=$1",[c]));
  });
  await t.test('inventory and wallet caps, concurrent distinct commands, slot replacement and persistent receipts',async()=>{
   const {randomUUID}=await import('node:crypto');
   const second=await login('player_two','127.0.0.12');
   const cid=(await owner.query("SELECT c.id FROM er.characters c JOIN er.users u ON u.id=c.owner_id WHERE u.username='player_two'")).rows[0].id;
   // Only disposable test fixtures; normal runtime cannot grant itself Gold via HTTP.
   await owner.query('UPDATE er.progression SET gold=1000 WHERE character_id=$1',[cid]);
   await owner.query("INSERT INTO er.inventory_gear(character_id,item_id,slot) SELECT $1,'bow_0','weapon' FROM generate_series(1,119)",[cid]);
   await owner.query("INSERT INTO er.inventory_materials(character_id,item_id,quantity) VALUES($1,'ore',998),($1,'crystal',20)",[cid]);
   const state=async()=>{const r=await get('/economy',second);assert.equal(r.statusCode,200,r.body);return r.json();};
   let p=await state();
   const send=(v:object)=>post('/economy/command',v,second);
   const cmd=(v:object)=>({requestId:randomUUID(),revision:p.revision,...v});
   const race=await Promise.all([send(cmd({action:'buy',item:'sword_0',quantity:1})),send(cmd({action:'buy',item:'dagger_0',quantity:1}))]);
   assert.deepEqual(race.map(r=>r.statusCode).sort(),[200,409]);p=await state();assert.equal(p.gear.length,120);assert.equal(p.gold,900);
   assert.equal((await send(cmd({action:'buy',item:'staff_0',quantity:1}))).json().error,'BAG_FULL');
   assert.equal((await send(cmd({action:'buy',item:'ore',quantity:2}))).json().error,'BAG_FULL');
   const mat=await send(cmd({action:'buy',item:'ore',quantity:1}));assert.equal(mat.statusCode,200,mat.body);p=mat.json().snapshot;assert.equal(p.materials.ore,999);assert.equal(p.gold,880);
   const one=p.gear[0].id,two=p.gear[1].id;
   for(const gearId of [one,two]){const r=await send(cmd({action:'equip',gearId}));assert.equal(r.statusCode,200,r.body);p=r.json().snapshot;}
   assert.deepEqual(p.gear.filter((g:any)=>g.equipped).map((g:any)=>g.id),[two]);
   await owner.query('UPDATE er.inventory_gear SET upgrade=9 WHERE id=$1',[two]);
   p=await state();const enhance=cmd({action:'upgrade',gearId:two});const r=await send(enhance);assert.equal(r.statusCode,200,r.body);p=r.json().snapshot;assert.equal(p.gear.find((g:any)=>g.id===two).upgrade,10);assert.equal(p.materials.ore,989);assert.equal(p.materials.crystal,17);assert.equal(p.gold,630);
   assert.equal((await send(cmd({action:'upgrade',gearId:two}))).json().error,'UPGRADE_CAP');
   const restarted=await buildApp({db:runtime,origin,secure:true});try{const replay=await restarted.inject({method:'POST',url:'/api/economy/command',payload:enhance,headers:{origin,cookie:second}});assert.equal(replay.statusCode,200,replay.body);assert.deepEqual(replay.json().receipt,r.json().receipt);assert.equal(replay.json().snapshot.gold,630);}finally{await restarted.close();}
   await owner.query('UPDATE er.progression SET gold=1000000000000 WHERE character_id=$1',[cid]);p=await state();const count=p.gear.length;
   assert.equal((await send(cmd({action:'sell',gearId:one}))).json().error,'GOLD_CAP');assert.equal((await send(cmd({action:'sellMaterial',item:'ore',quantity:1}))).json().error,'GOLD_CAP');p=await state();assert.equal(p.gear.length,count);assert.equal(p.materials.ore,989);
   await owner.query('UPDATE er.progression SET gold=100 WHERE character_id=$1',[cid]);p=await state();
   const sell=cmd({action:'sell',gearId:one});const sales=await Promise.all([send(sell),send(sell)]);for(const result of sales){assert.equal(result.statusCode,200,result.body);assert.equal(result.json().snapshot.gold,140);assert.equal(result.json().snapshot.gear.length,119);}
   p=await state();const buy=cmd({action:'buy',item:'sword_0',quantity:1});assert.equal((await post('/economy/command',buy,second,'127.0.0.12','https://foreign.invalid')).statusCode,403);
   const final=await send(buy);assert.equal(final.statusCode,200,final.body);p=final.json().snapshot;assert.equal(p.gold,40);assert.equal(p.gear.length,120);
   assert.equal((await send(cmd({action:'buy',item:'ore',quantity:3}))).json().error,'NOT_ENOUGH_GOLD');
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.economy_ledger WHERE character_id=$1',[cid])).rows[0].n,7);
  });
  await t.test('dungeon gates, room transitions, atomic victory loot, overflow and durable replay',async()=>{
   const second=await login('player_two','127.0.0.13'),cid=(await owner.query("SELECT c.id FROM er.characters c JOIN er.users u ON u.id=c.owner_id WHERE u.username='player_two'")).rows[0].id;
   assert.equal((await get('/progression/dungeons')).statusCode,401);
   const locked=await post('/progression/battle/start',{weapon:'sword',boss:'moss_king'},second);assert.equal(locked.json().error,'BOSS_LOCKED');
   await owner.query('UPDATE er.progression SET exp=206100 WHERE character_id=$1',[cid]);
   assert.equal((await post('/progression/battle/start',{weapon:'sword',boss:'moonfang'},second)).json().error,'BOSS_LOCKED');
   assert.equal((await post('/progression/battle/start',{weapon:'sword',boss:'moss_king',rarity:9},second)).statusCode,400);
   await owner.query("UPDATE er.inventory_materials SET quantity=998 WHERE character_id=$1 AND item_id='ore'",[cid]);
   const initial=(await get('/economy',second)).json();assert.equal(initial.gear.length,120);
   const start=await post('/progression/battle/start',{weapon:'sword',boss:'moss_king'},second);assert.equal(start.statusCode,200,start.body);const id=start.json().id;
   assert.equal(start.json().state.dungeon.room,1);assert.equal((await post('/progression/idle/start',{zone:0},second)).json().error,'BATTLE_ACTIVE');
   assert.equal((await post('/progression/battle/action',{id,seq:1,command:{kind:'guard'}},playerCookie)).statusCode,404);
   let state=start.json().state;
   for(let room=1;room<=3;room++){
    // Disposable fixture only: place the hero at a valid final-hit opportunity in each room.
    state={...state,player:{x:200,y:240},target:{x:200,y:240},foe:{x:245,y:240},enemyHp:1,nextActionAt:0,enemyReadyAt:state.now+100000};
    await owner.query('UPDATE er.progress_battles SET state=$2 WHERE id=$1',[id,JSON.stringify(state)]);
    const command={id,seq:state.seq+1,command:{kind:'attack',x:245,y:240}};
    const result=await Promise.all([post('/progression/battle/action',command,second),post('/progression/battle/action',command,second)]);
    for(const v of result){assert.equal(v.statusCode,200,v.body);assert.equal(v.json().state.seq,command.seq);}
    state=result[0].json().state;
    if(room<3){assert.equal(state.dungeon.room,room+1);assert.equal(state.outcome,'active');assert.equal(result[0].json().reward,null);}
    else {assert.equal(state.outcome,'victory');const receipt=result[0].json().reward;assert.deepEqual(receipt,result[1].json().reward);assert.equal(receipt.exp,180);assert.equal(receipt.gold,100);assert.equal(receipt.boss,'moss_king');assert.equal(receipt.loot.material.ore,1);assert.equal(receipt.loot.overflow.ore,2);assert.equal(receipt.loot.gear,null);assert.ok(receipt.loot.skippedGear);}
   }
   const inv=(await get('/economy',second)).json();assert.equal(inv.gold,initial.gold+100);assert.equal(inv.gear.length,120);assert.equal(inv.materials.ore,999);
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.boss_clears WHERE battle_id=$1',[id])).rows[0].n,1);
   assert.equal((await owner.query("SELECT count(*)::int n FROM er.reward_ledger WHERE source='battle' AND source_id=$1",[id])).rows[0].n,1);
   const restarted=await buildApp({db:runtime,origin,secure:true});try{const r=await restarted.inject({method:'GET',url:'/api/progression/battle',headers:{cookie:second}});assert.equal(r.json().reward.boss,'moss_king');assert.equal(r.json().reward.loot.material.ore,1);}finally{await restarted.close();}
   const list=(await get('/progression/dungeons',second)).json().bosses;assert.equal(list.length,5);assert.equal(list[0].clears,1);assert.equal(list[1].unlocked,true);assert.equal(list[2].unlocked,false);
   const next=await post('/progression/battle/start',{weapon:'sword',boss:'moonfang'},second);assert.equal(next.statusCode,200,next.body);assert.equal((await post('/progression/battle/abandon',{id:next.json().id},second)).json().reward,null);
   await assert.rejects(runtime!.query('DELETE FROM er.boss_clears'));
  });
  await t.test('normal hunt loot is granted once and matches the durable inventory receipt',async()=>{
   const cid=(await owner.query('SELECT id FROM er.characters WHERE owner_id=$1',[playerId])).rows[0].id;
   const initial=(await get('/economy',playerCookie)).json();
   const start=await post('/progression/battle/start',{weapon:'sword',enemy:'training_slime',loot:true},playerCookie);assert.equal(start.statusCode,200,start.body);
   const b=start.json(),state={...b.state,player:{x:200,y:240},target:{x:200,y:240},foe:{x:245,y:240},enemyHp:1,enemyReadyAt:b.state.now+100000};
   await owner.query('UPDATE er.progress_battles SET state=$2 WHERE id=$1',[b.id,JSON.stringify(state)]);
   const command={id:b.id,seq:1,command:{kind:'attack',x:245,y:240}},pair=await Promise.all([post('/progression/battle/action',command,playerCookie),post('/progression/battle/action',command,playerCookie)]);
   for(const v of pair){assert.equal(v.statusCode,200,v.body);assert.equal(v.json().state.outcome,'victory');assert.equal(v.json().reward.loot.material.ore,1);}
   assert.deepEqual(pair[0].json().reward,pair[1].json().reward);
   const loot=pair[0].json().reward.loot,after=(await get('/economy',playerCookie)).json();assert.equal(after.materials.ore,initial.materials.ore+1);assert.equal(after.gear.length,initial.gear.length+(loot.gear?1:0));if(loot.gear)assert.ok(after.gear.some((g:any)=>g.id===loot.gear.id&&g.item_id===loot.gear.itemId));
   assert.equal(after.gold,initial.gold+20);assert.equal((await owner.query("SELECT count(*)::int n FROM er.reward_ledger WHERE source='battle' AND source_id=$1",[b.id])).rows[0].n,1);
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('quest progress, concurrent claims, UTC periods and earned backlog survive absence',async()=>{
   const {periodFor,DAY,WEEK}=await import('../../packages/game-core/src/quest-tower.ts');
   const cid=(await owner.query('SELECT id FROM er.characters WHERE owner_id=$1',[playerId])).rows[0].id;
   assert.equal((await get('/progression/quests')).statusCode,401);
   let board=(await get('/progression/quests',playerCookie)).json();assert.equal(board.current.length,30);
   const entry=(id:string)=>board.current.find((q:any)=>q.id===id);
   assert.equal(entry('m01').amount,2);assert.equal(entry('m01').status,'ready');assert.equal(entry('m02').status,'locked');assert.equal(entry('s04').amount,720);assert.equal(entry('s04').status,'ready');
   const cmd={questId:'m01',period:-1};
   assert.equal((await post('/progression/quests/claim',{...cmd,exp:100000},playerCookie)).statusCode,400);
   assert.equal((await post('/progression/quests/claim',{questId:'m02',period:-1},playerCookie)).json().error,'QUEST_NOT_READY');
   const before=(await get('/progression',playerCookie)).json().profile;
   const pair=await Promise.all([post('/progression/quests/claim',cmd,playerCookie),post('/progression/quests/claim',cmd,playerCookie)]);
   for(const v of pair){assert.equal(v.statusCode,200,v.body);assert.equal(v.json().reward.gold,40);assert.equal(v.json().profile.gold,before.gold+40);}
   assert.deepEqual(pair[0].json().reward,pair[1].json().reward);
   board=(await get('/progression/quests',playerCookie)).json();assert.equal(entry('m01').status,'claimed');assert.equal(entry('m02').status,'progress');assert.equal(entry('m01').amount,2);
   const restarted=await buildApp({db:runtime,origin,secure:true});try{const r=await restarted.inject({method:'POST',url:'/api/progression/quests/claim',payload:cmd,headers:{origin,cookie:playerCookie}});assert.equal(r.statusCode,200,r.body);assert.deepEqual(r.json().reward,pair[0].json().reward);}finally{await restarted.close();}
   const day=board.day-DAY*10,week=board.week-WEEK*3;
   // Archived-period counters represent completed events in a disposable test fixture.
   await owner.query("INSERT INTO er.quest_counters(character_id,scope,period,metric,amount) VALUES($1,'day',$2,'hunt',3),($1,'week',$3,'idle',240)",[cid,day,week]);
   board=(await get('/progression/quests',playerCookie)).json();assert.ok(board.backlog.some((q:any)=>q.id==='d01'&&q.period===day));assert.ok(board.backlog.some((q:any)=>q.id==='w03'&&q.period===week));
   assert.equal((await post('/progression/quests/claim',{questId:'d01',period:board.day+DAY},playerCookie)).statusCode,400);
   assert.equal((await post('/progression/quests/claim',{questId:'d01',period:day+1},playerCookie)).statusCode,400);
   const past=await post('/progression/quests/claim',{questId:'d01',period:day},playerCookie);assert.equal(past.statusCode,200,past.body);
   const pastWeek=await post('/progression/quests/claim',{questId:'w03',period:week},playerCookie);assert.equal(pastWeek.statusCode,200,pastWeek.body);
   const replay=await post('/progression/quests/claim',{questId:'d01',period:day},playerCookie);assert.deepEqual(replay.json().reward,past.json().reward);
   board=(await get('/progression/quests',playerCookie)).json();assert.ok(!board.backlog.some((q:any)=>q.id==='d01'&&q.period===day));
   assert.equal((await owner.query("SELECT count(*)::int n FROM er.reward_ledger WHERE character_id=$1 AND source='quest'",[cid])).rows[0].n,3);
   await assert.rejects(runtime!.query('DELETE FROM er.quest_claims'));
  });
  await t.test('tower sequential floor gate, durable clear, unique rewards and no practice or loss progress',async()=>{
   const {towerFloor}=await import('../../packages/game-core/src/quest-tower.ts');
   const second=await login('player_two','127.0.0.14'),cid=(await owner.query("SELECT c.id FROM er.characters c JOIN er.users u ON u.id=c.owner_id WHERE u.username='player_two'")).rows[0].id;
   let record=(await get('/progression/tower',second)).json();assert.equal(record.highest,0);assert.equal(record.next.floor,1);
   assert.equal((await post('/progression/battle/start',{weapon:'sword',floor:2},second)).json().error,'TOWER_LOCKED');
   assert.equal((await post('/progression/battle/start',{weapon:'sword',floor:101},second)).statusCode,400);
   assert.equal((await post('/progression/battle/start',{weapon:'sword',floor:1,reward:999},second)).statusCode,400);
   const start=await post('/progression/battle/start',{weapon:'sword',floor:1},second);assert.equal(start.statusCode,200,start.body);const b=start.json();assert.equal(b.state.tower.floor,1);assert.equal(b.state.enemyHp,towerFloor(1)!.hp);
   assert.equal((await post('/progression/battle/action',{id:b.id,seq:1,command:{kind:'guard'}},playerCookie)).statusCode,404);
   assert.equal((await post('/progression/battle/abandon',{id:b.id},second)).json().reward,null);
   assert.equal((await get('/progression/tower',second)).json().highest,0);
   const again=await post('/progression/battle/start',{weapon:'sword',floor:1},second);assert.equal(again.statusCode,200,again.body);const battle=again.json(),state={...battle.state,player:{x:200,y:240},target:{x:200,y:240},foe:{x:245,y:240},enemyHp:1,enemyReadyAt:battle.state.now+100000};
   await owner.query('UPDATE er.progress_battles SET state=$2 WHERE id=$1',[battle.id,JSON.stringify(state)]);
   const command={id:battle.id,seq:1,command:{kind:'attack',x:245,y:240}},pair=await Promise.all([post('/progression/battle/action',command,second),post('/progression/battle/action',command,second)]);
   for(const v of pair){assert.equal(v.statusCode,200,v.body);assert.equal(v.json().state.outcome,'victory');assert.equal(v.json().reward.floor,1);assert.equal(v.json().reward.exp,48);assert.equal(v.json().reward.gold,24);}
   assert.deepEqual(pair[0].json().reward,pair[1].json().reward);
   record=(await get('/progression/tower',second)).json();assert.equal(record.highest,1);assert.equal(record.next.floor,2);assert.equal(record.clears.length,1);assert.ok(record.totalMs>=0&&record.totalMs<=120000);
   assert.equal((await post('/progression/battle/start',{weapon:'sword',floor:1},second)).json().error,'TOWER_LOCKED');
   const q=(await get('/progression/quests',second)).json().current;assert.equal(q.find((e:any)=>e.id==='m06').amount,1);assert.equal(q.find((e:any)=>e.id==='m05').amount,1);
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.tower_clears WHERE character_id=$1',[cid])).rows[0].n,1);
   assert.equal((await owner.query("SELECT count(*)::int n FROM er.reward_ledger WHERE source='battle' AND source_id=$1",[battle.id])).rows[0].n,1);
   await assert.rejects(runtime!.query('DELETE FROM er.tower_clears'));
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('all thirty quest templates claim exact rewards once; chain and period isolation',async()=>{
   const {quests}=await import('../../packages/content/src/quests.ts');
   const {periodFor,DAY,WEEK}=await import('../../packages/game-core/src/quest-tower.ts');
   const second=await login('player_two','127.0.0.15'),cid=(await owner.query("SELECT c.id FROM er.characters c JOIN er.users u ON u.id=c.owner_id WHERE u.username='player_two'")).rows[0].id;
   const now=Number((await owner.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms')).rows[0].ms);
   // Isolated fixture simulates completed prior activities, not a public progress endpoint.
   const current=(await get('/progression/quests',second)).json();
   for(const scope of ['life','day','week'] as const){
    const period=scope==='life'?-1:scope==='day'?current.day:current.week;
    for(const metric of ['hunt','boss','tower','idle','gear','ore']){
     await owner.query('INSERT INTO er.quest_counters(character_id,scope,period,metric,amount) VALUES($1,$2,$3,$4,1000) ON CONFLICT(character_id,scope,period,metric) DO UPDATE SET amount=EXCLUDED.amount',[cid,scope,period,metric]);
    }
   }
   const before=(await get('/progression',second)).json().profile;
   assert.equal((await post('/progression/quests/claim',{questId:'m10',period:-1},second)).json().error,'QUEST_NOT_READY');
   let exp=0,gold=0;
   for(const q of quests){
    const period=q.scope==='life'?-1:q.scope==='day'?current.day:current.week;
    const r=await post('/progression/quests/claim',{questId:q.id,period},second);
    assert.equal(r.statusCode,200,q.id+' '+r.body);assert.equal(r.json().reward.exp,q.exp);assert.equal(r.json().reward.gold,q.gold);
    exp+=q.exp;gold+=q.gold;assert.equal(r.json().profile.exp,before.exp+exp);assert.equal(r.json().profile.gold,before.gold+gold);
   }
   const board=(await get('/progression/quests',second)).json();assert.equal(board.current.length,30);assert.ok(board.current.every((q:any)=>q.status==='claimed'));
   for(const id of ['m01','d01','w01']){
    const q=quests.find(q=>q.id===id)!;const r=await post('/progression/quests/claim',{questId:id,period:q.scope==='life'?-1:q.scope==='day'?current.day:current.week},second);
    assert.equal(r.statusCode,200,r.body);assert.equal(r.json().profile.gold,before.gold+gold);assert.equal(r.json().profile.exp,before.exp+exp);
   }
   assert.equal((await owner.query("SELECT count(*)::int n FROM er.quest_claims WHERE character_id=$1",[cid])).rows[0].n,30);
   assert.equal((await owner.query("SELECT count(*)::int n FROM er.reward_ledger WHERE character_id=$1 AND source='quest'",[cid])).rows[0].n,30);
   const oldDay=current.day-DAY*20;
   const oldWeek=current.week-WEEK*10;
   assert.ok(oldDay<=periodFor('day',now)&&oldWeek<=periodFor('week',now));
   assert.equal((await post('/progression/quests/claim',{questId:'d01',period:oldDay},second)).json().error,'QUEST_NOT_READY');
   assert.equal((await post('/progression/quests/claim',{questId:'w01',period:oldWeek},second)).json().error,'QUEST_NOT_READY');
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('floor 100 boss milestone, capped record, loot replay and dungeon gate isolation',async()=>{
   const {towerFloor}=await import('../../packages/game-core/src/quest-tower.ts');
   const {xpAt}=await import('../../packages/game-core/src/progression.ts');
   const second=await login('player_two','127.0.0.16'),cid=(await owner.query("SELECT c.id FROM er.characters c JOIN er.users u ON u.id=c.owner_id WHERE u.username='player_two'")).rows[0].id;
   // Seed only historical floor records 2–99 in disposable PostgreSQL.
   await owner.query("WITH made AS (INSERT INTO er.progress_battles(character_id,state,active,completed_at) SELECT $1,jsonb_build_object('outcome','victory','tower',jsonb_build_object('floor',f)),false,clock_timestamp() FROM generate_series(2,99) f RETURNING id,state) INSERT INTO er.tower_clears(character_id,floor,battle_id,elapsed_ms) SELECT $1,(state->'tower'->>'floor')::int,id,1000 FROM made",[cid]);
   await owner.query('UPDATE er.progression SET exp=$2 WHERE character_id=$1',[cid,xpAt(50)]);
   await owner.query('DELETE FROM er.inventory_gear WHERE id=(SELECT id FROM er.inventory_gear WHERE character_id=$1 AND NOT equipped LIMIT 1)',[cid]);
   const before=(await get('/economy',second)).json(),dungeons=(await get('/progression/dungeons',second)).json().bosses;
   const record=(await get('/progression/tower',second)).json();assert.equal(record.highest,99);assert.equal(record.next.floor,100);assert.equal(record.next.unlocked,true);
   const start=await post('/progression/battle/start',{weapon:'sword',floor:100},second);assert.equal(start.statusCode,200,start.body);const b=start.json();
   assert.equal(b.state.dungeon.id,towerFloor(100)!.boss);assert.equal(b.state.dungeon.room,3);assert.equal(b.state.enemyHp,towerFloor(100)!.hp);
   const state={...b.state,player:{x:200,y:240},target:{x:200,y:240},foe:{x:245,y:240},enemyHp:1,enemyReadyAt:b.state.now+100000};
   await owner.query('UPDATE er.progress_battles SET state=$2 WHERE id=$1',[b.id,JSON.stringify(state)]);
   const command={id:b.id,seq:1,command:{kind:'attack',x:245,y:240}},pair=await Promise.all([post('/progression/battle/action',command,second),post('/progression/battle/action',command,second)]);
   for(const r of pair){assert.equal(r.statusCode,200,r.body);assert.equal(r.json().state.outcome,'victory');assert.equal(r.json().reward.floor,100);assert.equal(r.json().reward.exp,940);assert.equal(r.json().reward.gold,500);assert.ok(r.json().reward.loot.gear);}
   assert.deepEqual(pair[0].json().reward,pair[1].json().reward);
   const after=(await get('/progression/tower',second)).json();assert.equal(after.highest,100);assert.equal(after.next,null);assert.equal(after.clears.length,100);assert.ok(after.totalMs>=record.totalMs);
   const inv=(await get('/economy',second)).json();assert.equal(inv.gold,before.gold+500);assert.equal(inv.gear.length,before.gear.length+1);assert.ok(inv.gear.some((g:any)=>g.id===pair[0].json().reward.loot.gear.id));
   const afterDungeons=(await get('/progression/dungeons',second)).json().bosses;assert.deepEqual(afterDungeons.map((b:any)=>b.clears),dungeons.map((b:any)=>b.clears));
   assert.equal((await post('/progression/battle/start',{weapon:'sword',floor:100},second)).json().error,'TOWER_LOCKED');
   assert.equal((await owner.query("SELECT count(*)::int n FROM er.reward_ledger WHERE source='battle' AND source_id=$1",[b.id])).rows[0].n,1);
  });
  await t.test('level above 100 persists through account and progression API',async()=>{
   const {xpAt}=await import('../../packages/game-core/src/progression.ts');
   const cid=(await owner.query('SELECT id FROM er.characters WHERE owner_id=$1',[playerId])).rows[0].id;
   await owner.query('UPDATE er.progression SET exp=$2 WHERE character_id=$1',[cid,xpAt(150)]);
   const p=(await get('/progression',playerCookie)).json().profile;assert.equal(p.level,150);assert.equal(p.exp,xpAt(150));
   const me=(await get('/me',playerCookie)).json().character;assert.equal(me.level,150);assert.equal(me.exp,String(xpAt(150)));assert.ok(p.points>=0);
   await assert.rejects(owner.query('UPDATE er.progression SET exp=9007199254740992 WHERE character_id=$1',[cid]));
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('PvP opt-in, normalized snapshots, concurrent matchmaking and rounds, private replay and rating isolation',async()=>{
   const {randomUUID}=await import('node:crypto');
   const second=await login('player_two','127.0.0.17');
   const a=(await get('/me',playerCookie)).json().character.id,b=(await get('/me',second)).json().character.id;
   const profile=(mode:string,enabled=true)=>({mode,enabled,weapon:'sword',tactic:'attack'});
   const start={requestId:randomUUID(),mode:'balanced',weapon:'sword'};
   assert.equal((await get('/pvp')).statusCode,401);
   assert.equal((await post('/pvp/start',start,playerCookie)).json().error,'OPT_IN_REQUIRED');
   assert.equal((await post('/pvp/profile',{...profile('balanced'),rating:999999},playerCookie)).statusCode,400);
   assert.equal((await post('/pvp/profile',profile('balanced'),playerCookie)).statusCode,200);
   assert.equal((await post('/pvp/start',start,playerCookie)).json().error,'NO_OPPONENT');
   assert.equal((await post('/pvp/profile',profile('balanced'),second)).statusCode,200);
   assert.equal((await post('/pvp/profile',profile('power'),playerCookie)).statusCode,200);
   assert.equal((await post('/pvp/profile',profile('power'),second)).statusCode,200);
   const before=(await get('/me',playerCookie)).json().character;
   const starts=await Promise.all([post('/pvp/start',start,playerCookie),post('/pvp/start',start,playerCookie)]);
   for(const r of starts)assert.equal(r.statusCode,200,r.body);
   const m=starts[0].json();assert.equal(m.id,starts[1].json().id);assert.equal(m.state.a.hp,120);assert.equal(m.state.b.hp,120);assert.equal(m.state.a.attack,m.state.b.attack);assert.equal(m.role,'challenger');
   assert.equal((await post('/pvp/start',{...start,mode:'power'},playerCookie)).json().error,'REQUEST_CONFLICT');
   assert.equal((await post('/pvp/start',{...start,requestId:randomUUID()},second)).json().error,'MATCH_ACTIVE');
   assert.equal((await post('/pvp/profile',profile('balanced',false),second)).json().error,'MATCH_ACTIVE');
   assert.equal((await get('/pvp/match/'+m.id,second)).json().role,'defender');
   assert.equal((await post('/pvp/action',{id:m.id,seq:1,action:'attack'},second)).statusCode,404);
   assert.equal((await post('/pvp/action',{id:m.id,seq:1,action:'attack',damage:99999},playerCookie)).statusCode,400);
   const cmd={id:m.id,seq:1,action:'skill'},pair=await Promise.all([post('/pvp/action',cmd,playerCookie),post('/pvp/action',cmd,playerCookie)]);
   for(const r of pair){assert.equal(r.statusCode,200,r.body);assert.equal(r.json().state.round,1);}
   assert.deepEqual(pair[0].json().state,pair[1].json().state);
   assert.equal((await post('/pvp/action',{id:m.id,seq:1,action:'attack'},playerCookie)).json().error,'STALE_ACTION');
   assert.equal((await post('/pvp/action',{id:m.id,seq:2,action:'skill'},playerCookie)).json().error,'SKILL_UNAVAILABLE');
   const restarted=await buildApp({db:runtime,origin,secure:true});try{const r=await restarted.inject({url:'/api/pvp/match/'+m.id,headers:{cookie:playerCookie}});assert.deepEqual(r.json().state,pair[0].json().state);}finally{await restarted.close();}
   let duel=pair[0].json();for(let n=2;n<=24&&duel.active;n++){const r=await post('/pvp/action',{id:m.id,seq:n,action:'attack'},playerCookie);assert.equal(r.statusCode,200,r.body);duel=r.json();}
   assert.equal(duel.active,false);assert.ok(duel.receipt);assert.equal(duel.receipt.challengerDelta+duel.receipt.defenderDelta,0);
   const repeat=await post('/pvp/action',cmd,playerCookie);assert.deepEqual(repeat.json().receipt,duel.receipt);
   const board=(await get('/pvp',playerCookie)).json();assert.equal(board.profiles.find((p:any)=>p.mode==='balanced').rating,duel.receipt.challengerAfter);assert.equal(board.profiles.find((p:any)=>p.mode==='power').rating,1000);assert.equal(board.history.length,1);
   assert.equal((await post('/pvp/start',{...start,requestId:randomUUID()},second)).json().error,'NO_OPPONENT');
   assert.deepEqual((await get('/me',playerCookie)).json().character,before);
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.pvp_matches WHERE challenger=$1 AND defender=$2',[a,b])).rows[0].n,1);
   await assert.rejects(runtime!.query('DELETE FROM er.pvp_matches'));
   await assert.rejects(runtime!.query('UPDATE er.pvp_matches SET challenger_rating=9999'));
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('PvP power mode expiration, opt-out, UTC pair guard and no inactivity decay',async()=>{
   const {randomUUID}=await import('node:crypto');
   const second=await login('player_two','127.0.0.18'),a=(await get('/me',playerCookie)).json().character.id,b=(await get('/me',second)).json().character.id;
   const start={requestId:randomUUID(),mode:'power',weapon:'sword'};
   assert.equal((await post('/pvp/start',start,playerCookie,'127.0.0.18','https://foreign.invalid')).statusCode,403);
   const r=await post('/pvp/start',start,playerCookie);assert.equal(r.statusCode,200,r.body);const m=r.json();assert.notEqual(m.state.a.hp,m.state.b.hp);
   // Disposable fixture simulates timeout without waiting ten minutes.
   await owner.query("UPDATE er.pvp_matches SET deadline=clock_timestamp()-interval '1 second' WHERE id=$1",[m.id]);
   const invalid=await post('/pvp/action',{id:m.id,seq:0,action:'attack'},playerCookie);assert.equal(invalid.statusCode,400);
   const ended=(await get('/pvp/match/'+m.id,playerCookie)).json();assert.equal(ended.state.result,'expired');assert.equal(ended.receipt.challengerAfter,988);assert.equal(ended.receipt.defenderAfter,1000);
   const again=await post('/pvp/start',start,playerCookie);assert.deepEqual(again.json().receipt,ended.receipt);
   const defender=(await get('/pvp',second)).json();assert.equal(defender.profiles.find((p:any)=>p.mode==='power').rating,1000);
   assert.equal((await post('/pvp/start',{...start,requestId:randomUUID()},second)).json().error,'NO_OPPONENT');
   assert.equal((await post('/pvp/profile',{mode:'power',enabled:false,weapon:'sword',tactic:'attack'},second)).statusCode,200);
   assert.equal((await get('/pvp',second)).json().profiles.find((p:any)=>p.mode==='power').enabled,false);
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.pvp_matches WHERE active AND (challenger=$1 OR defender=$2)',[a,b])).rows[0].n,0);
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('real power victory, immutable snapshots, third-party privacy and distinct start race',async()=>{
   const {randomUUID}=await import('node:crypto');
   const second=await login('player_two','127.0.0.19'),a=(await get('/me',playerCookie)).json().character.id,b=(await get('/me',second)).json().character.id;
   const adminChar=await post('/characters',{name:'Arena Observer',classId:'ranger'},adminCookie);assert.equal(adminChar.statusCode,201,adminChar.body);
   // Reopen the pair on a different UTC day in this disposable fixture.
   await owner.query("UPDATE er.pvp_matches SET day=day-86400000 WHERE mode='power' AND (challenger=$1 OR defender=$1)",[a]);
   await owner.query('UPDATE er.progression SET exp=9000000000000 WHERE character_id=$1',[a]);
   assert.equal((await post('/pvp/profile',{mode:'power',enabled:true,weapon:'sword',tactic:'attack'},second)).statusCode,200);
   // A rating gap above 400 disqualifies the otherwise opted-in defender.
   await owner.query("UPDATE er.pvp_profiles SET rating=2000 WHERE character_id=$1 AND mode='power'",[b]);
   const start=()=>({requestId:randomUUID(),mode:'power',weapon:'sword'});
   assert.equal((await post('/pvp/start',start(),playerCookie)).json().error,'NO_OPPONENT');
   await owner.query("UPDATE er.pvp_profiles SET rating=1000 WHERE character_id=$1 AND mode='power'",[b]);
   const before=(await get('/pvp',playerCookie)).json().profiles.find((p:any)=>p.mode==='power').rating;
   const race=await Promise.all([post('/pvp/start',start(),playerCookie),post('/pvp/start',start(),second)]);
   assert.deepEqual(race.map(r=>r.statusCode).sort(),[200,409]);
   const index=race.findIndex(r=>r.statusCode===200),cookie=index===0?playerCookie:second,m=race[index].json();
   assert.equal((await get('/pvp/match/'+m.id,adminCookie)).statusCode,404);
   assert.equal((await post('/pvp/abandon',{id:m.id},adminCookie)).statusCode,404);
   assert.equal((await get('/pvp',adminCookie)).json().history.length,0);
   const snapshot=m.state;
   await owner.query('UPDATE er.progression SET exp=0 WHERE character_id=$1',[a]);
   const reread=(await get('/pvp/match/'+m.id,cookie)).json();assert.deepEqual(reread.state,snapshot);
   let duel=m;
   for(let n=1;n<=24&&duel.active;n++){const r=await post('/pvp/action',{id:m.id,seq:n,action:'attack'},cookie);assert.equal(r.statusCode,200,r.body);duel=r.json();}
   assert.equal(duel.active,false);assert.equal(duel.state.result,index===0?'win':'loss');
   const r=await post('/pvp/action',{id:m.id,seq:duel.state.round,action:'attack'},cookie);assert.deepEqual(r.json().receipt,duel.receipt);
   assert.ok((await get('/pvp',playerCookie)).json().profiles.find((p:any)=>p.mode==='power').rating>before);
   assert.equal((await get('/pvp/match/'+m.id,adminCookie)).statusCode,404);
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.pvp_matches WHERE id=$1 AND NOT active',[m.id])).rows[0].n,1);
  });
  await t.test('session rotation, logout, expiration, suspension',async()=>{
   const r=await post('/login',{username:'player_one',password},playerCookie);assert.equal(r.statusCode,200);const fresh=String(r.headers['set-cookie']).split(';')[0];
   assert.equal((await get('/me',playerCookie)).statusCode,401);assert.equal((await get('/me',fresh)).statusCode,200);
   assert.equal((await post('/logout',{},fresh)).statusCode,200);assert.equal((await get('/me',fresh)).statusCode,401);
   const again=await login('player_one','127.0.0.3');await owner.query("UPDATE er.sessions SET expires_at=now()-interval '1 second' WHERE token_hash=$1",[tokenHash(again.split('=')[1])]);assert.equal((await get('/me',again)).statusCode,401);
   const suspended=await login('player_one','127.0.0.3');await owner.query("UPDATE er.users SET status='suspended' WHERE id=$1",[playerId]);assert.equal((await get('/me',suspended)).statusCode,401);await owner.query("UPDATE er.users SET status='active' WHERE id=$1",[playerId]);
  });
  await t.test('rate limiting and unavailable database',async()=>{
   // Use isolated names so this IP-quota test does not lock the admin account used by later cases.
   for(let i=0;i<8;i++)assert.equal((await post('/login',{username:'rate_fixture_'+i,password:'wrong-password-123'},undefined,'127.0.0.4')).statusCode,401);
   assert.equal((await post('/login',{username:'admin_test',password},undefined,'127.0.0.4')).statusCode,429);
   const empty=await buildApp({origin});assert.equal((await empty.inject('/ready')).statusCode,503);assert.equal((await empty.inject('/api/me')).statusCode,503);await empty.close();
  });
  await t.test('49/50/51 capacity, concurrent invites, rollback invariants',async()=>{
   // Fill only the disposable CI database; use owner fixtures to avoid 46 password hashes.
   const stored=await hashPassword(password);
   await owner.query("INSERT INTO er.users(username,password_hash,slot) SELECT 'fixture_'||n,$1,n FROM generate_series(4,48)n",[stored]);await owner.query('UPDATE er.account_capacity SET used=48 WHERE id=1');
   const shared=await issue();const dup=await Promise.all([register('race_a',shared.invite,'127.0.0.5'),register('race_b',shared.invite,'127.0.0.6')]);assert.deepEqual(dup.map(r=>r.statusCode).sort(),[201,409]);
   assert.equal((await owner.query('SELECT used FROM er.account_capacity')).rows[0].used,49);
   const a=await issue(),b=await issue();const results=await Promise.all([register('final_a',a.invite,'127.0.0.7'),register('final_b',b.invite,'127.0.0.8')]);assert.deepEqual(results.map(r=>r.statusCode).sort(),[201,409]);
   assert.equal((await owner.query('SELECT used FROM er.account_capacity')).rows[0].used,50);assert.equal((await owner.query('SELECT count(*)::int n FROM er.users')).rows[0].n,50);
   const losing=results[0].statusCode===409?a:b;const inv=(await owner.query('SELECT redeemed_at FROM er.invites WHERE id=$1',[losing.id])).rows[0];assert.equal(inv.redeemed_at,null);
   assert.equal((await register('overflow',losing.invite,'127.0.0.9')).statusCode,409);
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.audit_events')).rows[0].n>=8,true);
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('five match daily cap counts both roles and both modes; capped defenders excluded',async()=>{
   const {randomUUID}=await import('node:crypto');
   // Reuse accounts created by the disposable capacity test, not external accounts.
   await owner.query('UPDATE er.pvp_profiles SET enabled=false');
   const players:{cookie:string;id:string}[]=[];
   for(let n=4;n<=7;n++){
    const cookie=await login('fixture_'+n,'127.0.0.'+(30+n));
    const made=await post('/characters',{name:'Cap Hero '+n,classId:'ranger'},cookie);assert.equal(made.statusCode,201,made.body);
    players.push({cookie,id:made.json().character.id});
   }
   const [target,first,...rest]=players;
   const profile=async(p:typeof target,mode:string,enabled=true)=>{const r=await post('/pvp/profile',{mode,enabled,weapon:'sword',tactic:'attack'},p.cookie);assert.equal(r.statusCode,200,r.body);};
   const start=(mode:string)=>({requestId:randomUUID(),mode,weapon:'sword'});
   await profile(target,'balanced');await profile(target,'power');await profile(first,'balanced');
   const incoming=await post('/pvp/start',start('balanced'),first.cookie);assert.equal(incoming.statusCode,200,incoming.body);
   assert.equal((await get('/pvp',target.cookie)).json().active.role,'defender');
   assert.equal((await post('/pvp/abandon',{id:incoming.json().id},first.cookie)).statusCode,200);
   await profile(first,'power');for(const p of rest){await profile(p,'balanced');await profile(p,'power');}
   for(const mode of ['balanced','balanced','power','power']){
    const r=await post('/pvp/start',start(mode),target.cookie);assert.equal(r.statusCode,200,r.body);
    const ended=await post('/pvp/abandon',{id:r.json().id},target.cookie);assert.equal(ended.statusCode,200,ended.body);assert.equal(ended.json().receipt.defenderDelta,0);
   }
   for(const mode of ['balanced','power'])assert.equal((await post('/pvp/start',start(mode),target.cookie)).json().error,'DAILY_CAP');
   const rows=(await owner.query("SELECT challenger,defender,mode FROM er.pvp_matches WHERE challenger=$1 OR defender=$1",[target.id])).rows;
   assert.equal(rows.length,5);assert.equal(rows.filter(m=>m.defender===target.id).length,1);
   const used=new Set(rows.filter(m=>m.mode==='power').map(m=>m.challenger===target.id?m.defender:m.challenger));
   const remaining=players.slice(1).find(p=>!used.has(p.id))!;assert.ok(remaining);
   for(const p of players.slice(1))if(p.id!==remaining.id)await profile(p,'power',false);
   assert.equal((await post('/pvp/start',start('power'),remaining.cookie)).json().error,'NO_OPPONENT');
   const board=(await get('/pvp',target.cookie)).json();assert.equal(board.history.length,5);assert.equal(board.profiles.find((p:any)=>p.mode==='balanced').rating,976);assert.equal(board.profiles.find((p:any)=>p.mode==='power').rating,976);
   const me=(await get('/me',target.cookie)).json().character;assert.equal(me.exp,'0');assert.equal(me.gold,'0');
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('marketplace escrow, concurrent fixed sale, exact asset identity and conserved Gold',async()=>{
   const {randomUUID}=await import('node:crypto');
   const players=[] as {cookie:string;id:string}[];
   for(let n=4;n<=7;n++){const cookie=await login('fixture_'+n,'127.0.0.'+(50+n)),id=(await get('/me',cookie)).json().character.id;players.push({cookie,id});await owner.query('INSERT INTO er.progression(character_id,gold) VALUES($1,1000) ON CONFLICT(character_id) DO UPDATE SET gold=1000',[id]);}
   const [a,b,c,d]=players;
   const state=async(p:typeof a)=>(await get('/marketplace',p.cookie)).json();
   const cmd=(v:object)=>({requestId:randomUUID(),...v});
   const send=(p:typeof a,v:object)=>post('/marketplace/command',v,p.cookie);
   const ok=async(p:typeof a,v:object)=>{const r=await send(p,v);assert.equal(r.statusCode,200,r.body);return r.json();};
   const gear=(await owner.query("INSERT INTO er.inventory_gear(character_id,item_id,slot,upgrade) VALUES($1,'sword_0','weapon',2) RETURNING id",[a.id])).rows[0].id;
   assert.equal((await get('/marketplace')).statusCode,401);
   assert.equal((await send(a,cmd({action:'sell',gearId:gear,price:1000000000}))).json().error,'PRICE_RANGE');
   assert.equal((await state(a)).gear.length,1);
   assert.equal((await send(b,cmd({action:'sell',gearId:gear,price:100}))).statusCode,404);
   const listing=cmd({action:'sell',gearId:gear,price:200}),made=await ok(a,listing),id=made.receipt.orderId;
   assert.equal(made.snapshot.gear.length,0);assert.equal((await ok(a,listing)).receipt.orderId,id);
   assert.equal((await send(a,{...listing,price:300})).json().error,'REQUEST_CONFLICT');
   assert.equal((await send(a,cmd({action:'accept',orderId:id}))).json().error,'SELF_TRADE');
   const eco=(await get('/economy',a.cookie)).json();assert.equal((await post('/economy/command',{requestId:randomUUID(),revision:eco.revision,action:'sell',gearId:gear},a.cookie)).statusCode,404);
   const bCmd=cmd({action:'accept',orderId:id}),cCmd=cmd({action:'accept',orderId:id});
   const race=await Promise.all([send(b,bCmd),send(c,cCmd)]);assert.deepEqual(race.map(r=>r.statusCode).sort(),[200,404]);
   const win=race[0].statusCode===200?b:c,lose=win===b?c:b,winning=win===b?bCmd:cCmd;
   const paid=race.find(r=>r.statusCode===200)!.json();assert.equal(paid.receipt.tax,10);assert.equal(paid.receipt.net,190);
   assert.equal((await state(win)).gold,800);assert.equal((await state(lose)).gold,1000);
   assert.equal((await state(win)).deliveries[0].id,gear);assert.equal((await state(a)).credits[0].amount,190);
   assert.equal((await send(lose,cmd({action:'claimGear',gearId:gear}))).statusCode,404);
   const claim=cmd({action:'claimGear',gearId:gear}),pair=await Promise.all([ok(win,claim),ok(win,claim)]);assert.deepEqual(pair[0].receipt,pair[1].receipt);
   assert.equal((await get('/economy',win.cookie)).json().gear.find((g:any)=>g.id===gear).upgrade,2);
   const credit=(await state(a)).credits[0].id;await ok(a,cmd({action:'claimGold',creditId:credit}));assert.equal((await state(a)).gold,1190);
   const restarted=await buildApp({db:runtime,origin,secure:true});try{const r=await restarted.inject({method:'POST',url:'/api/marketplace/command',payload:winning,headers:{origin,cookie:win.cookie}});assert.equal(r.statusCode,200,r.body);assert.deepEqual(r.json().receipt,paid.receipt);}finally{await restarted.close();}
   assert.equal((await state(win)).gold,800);assert.equal((await state(a)).history.length,1);assert.equal((await state(d)).prices[0].price,200);
   assert.equal((await owner.query('SELECT sum(gold)::bigint AS n FROM er.progression WHERE character_id=ANY($1::uuid[])',[players.map(p=>p.id)])).rows[0].n,'3990');
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.market_assets WHERE id=$1',[gear])).rows[0].n,0);
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.inventory_gear WHERE id=$1',[gear])).rows[0].n,1);
   await assert.rejects(runtime!.query('DELETE FROM er.market_trades'));await assert.rejects(runtime!.query('UPDATE er.market_commands SET receipt=\'{}\''));
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('marketplace buy orders, direct privacy, auction outbid refund and expiry settlement',async()=>{
   const {randomUUID}=await import('node:crypto');
   const players=[] as {cookie:string;id:string}[];
   for(let n=4;n<=7;n++){const cookie=await login('fixture_'+n,'127.0.0.'+(60+n)),id=(await get('/me',cookie)).json().character.id;players.push({cookie,id});await owner.query('UPDATE er.progression SET gold=2000 WHERE character_id=$1',[id]);}
   const [a,b,c,d]=players;
   const state=async(p:typeof a)=>(await get('/marketplace',p.cookie)).json();
   const cmd=(v:object)=>({requestId:randomUUID(),...v});
   const send=(p:typeof a,v:object)=>post('/marketplace/command',v,p.cookie);
   const ok=async(p:typeof a,v:object)=>{const r=await send(p,v);assert.equal(r.statusCode,200,r.body);return r.json();};
   const make=async()=> (await owner.query("INSERT INTO er.inventory_gear(character_id,item_id,slot,upgrade) VALUES($1,'bow_0','weapon',1) RETURNING id",[a.id])).rows[0].id;
   const g=await make(),order=(await ok(b,cmd({action:'buy',item:'bow_0',upgrade:1,price:400}))).receipt.orderId;
   assert.equal((await state(b)).gold,1600);
   assert.equal((await send(b,cmd({action:'fill',orderId:order,gearId:g}))).json().error,'SELF_TRADE');
   const fill=await ok(a,cmd({action:'fill',orderId:order,gearId:g}));assert.equal(fill.receipt.tax,20);
   assert.equal((await state(b)).deliveries.find((x:any)=>x.id===g).upgrade,1);
   await ok(b,cmd({action:'claimGear',gearId:g}));
   const directGear=await make(),direct=(await ok(a,cmd({action:'direct',gearId:directGear,price:300,target:'Cap Hero 6'}))).receipt.orderId;
   assert.ok((await state(c)).orders.some((x:any)=>x.id===direct));assert.ok(!(await state(d)).orders.some((x:any)=>x.id===direct));
   assert.equal((await send(d,cmd({action:'accept',orderId:direct}))).statusCode,404);
   await ok(c,cmd({action:'accept',orderId:direct}));assert.equal((await state(c)).gold,1700);assert.equal((await state(d)).prices.some((x:any)=>x.kind==='direct'),false);
   const auctionGear=await make(),auction=(await ok(a,cmd({action:'auction',gearId:auctionGear,price:500}))).receipt.orderId;
   assert.equal((await send(a,cmd({action:'bid',orderId:auction,price:500}))).json().error,'SELF_TRADE');
   await ok(b,cmd({action:'bid',orderId:auction,price:500}));assert.equal((await state(b)).gold,1100);
   assert.equal((await send(a,cmd({action:'cancel',orderId:auction}))).json().error,'BID_EXISTS');
   assert.equal((await send(c,cmd({action:'bid',orderId:auction,price:524}))).json().error,'BID_TOO_LOW_OR_HIGH');
   await ok(c,cmd({action:'bid',orderId:auction,price:550}));assert.equal((await state(c)).gold,1150);
   const refund=(await state(b)).credits.find((x:any)=>x.reason==='refund');assert.equal(refund.amount,500);
   await ok(b,cmd({action:'claimGold',creditId:refund.id}));assert.equal((await state(b)).gold,1600);
   assert.equal((await send(a,cmd({action:'settle',orderId:auction}))).json().error,'AUCTION_ACTIVE');
   await owner.query("UPDATE er.market_orders SET end_at=clock_timestamp()-interval '1 second' WHERE id=$1",[auction]);
   assert.equal((await send(b,cmd({action:'bid',orderId:auction,price:600}))).json().error,'AUCTION_CLOSED');
   const settled=await Promise.all([send(a,cmd({action:'settle',orderId:auction})),send(c,cmd({action:'settle',orderId:auction}))]);assert.deepEqual(settled.map(r=>r.statusCode).sort(),[200,404]);
   assert.equal(settled.find(r=>r.statusCode===200)!.json().receipt.tax,28);
   assert.ok((await state(c)).deliveries.some((x:any)=>x.id===auctionGear));
   const aBoard=await state(a);assert.equal(aBoard.credits.reduce((n:number,x:any)=>n+x.amount,0),1187);
   const cancelled=(await ok(d,cmd({action:'buy',item:'sword_0',upgrade:0,price:200}))).receipt.orderId;
   await ok(d,cmd({action:'cancel',orderId:cancelled}));const refund2=(await state(d)).credits.find((x:any)=>x.reason==='refund');assert.equal(refund2.amount,200);
   await owner.query('UPDATE er.progression SET gold=1000000000000 WHERE character_id=$1',[d.id]);
   assert.equal((await send(d,cmd({action:'claimGold',creditId:refund2.id}))).json().error,'GOLD_CAP');assert.ok((await state(d)).credits.some((x:any)=>x.id===refund2.id));
   await owner.query('UPDATE er.progression SET gold=1800 WHERE character_id=$1',[d.id]);await ok(d,cmd({action:'claimGold',creditId:refund2.id}));assert.equal((await state(d)).gold,2000);
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.market_trades WHERE order_id=ANY($1::uuid[])',[[order,direct,auction]])).rows[0].n,3);
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('marketplace full bag, NPC races, equipped gear, unbid auction and ten-order cap',async()=>{
   const {randomUUID}=await import('node:crypto');
   const actor=async(n:number)=>{const cookie=await login('fixture_'+n,'127.0.0.'+(70+n));return {cookie,id:(await get('/me',cookie)).json().character.id};};
   const a=await actor(4),b=await actor(5),c=await actor(6);
   for(const p of [a,b,c])await owner.query('UPDATE er.progression SET gold=2000 WHERE character_id=$1',[p.id]);
   const state=async(p:typeof a)=>(await get('/marketplace',p.cookie)).json();
   const cmd=(v:object)=>({requestId:randomUUID(),...v}),send=(p:typeof a,v:object)=>post('/marketplace/command',v,p.cookie);
   const ok=async(p:typeof a,v:object)=>{const r=await send(p,v);assert.equal(r.statusCode,200,r.body);return r.json();};
   const make=async(equipped=false)=>(await owner.query("INSERT INTO er.inventory_gear(character_id,item_id,slot,upgrade,equipped) VALUES($1,'sword_0','weapon',0,$2) RETURNING id",[a.id,equipped])).rows[0].id;
   const worn=await make(true);assert.equal((await send(a,cmd({action:'sell',gearId:worn,price:100}))).json().error,'UNEQUIP_FIRST');
   const g=await make(),listing=(await ok(a,cmd({action:'sell',gearId:g,price:200}))).receipt.orderId;
   await owner.query("INSERT INTO er.inventory_gear(character_id,item_id,slot) SELECT $1,'sword_0','weapon' FROM generate_series(1,120-(SELECT count(*)::int FROM er.inventory_gear WHERE character_id=$1))",[b.id]);
   await ok(b,cmd({action:'accept',orderId:listing}));
   const claim=cmd({action:'claimGear',gearId:g});
   assert.equal((await send(b,claim)).json().error,'BAG_FULL');assert.ok((await state(b)).deliveries.some((x:any)=>x.id===g));
   const inv=(await get('/economy',b.cookie)).json(),free=inv.gear.find((x:any)=>!x.equipped);
   assert.equal((await post('/economy/command',cmd({revision:inv.revision,action:'sell',gearId:free.id}),b.cookie)).statusCode,200);
   await ok(b,claim);assert.equal((await get('/economy',b.cookie)).json().gear.length,120);
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.inventory_gear WHERE id=$1 AND character_id=$2',[g,b.id])).rows[0].n,1);
   const raceGear=await make(),eco=(await get('/economy',a.cookie)).json();
   const race=await Promise.all([send(a,cmd({action:'sell',gearId:raceGear,price:100})),post('/economy/command',cmd({revision:eco.revision,action:'equip',gearId:raceGear}),a.cookie)]);
   assert.deepEqual(race.map(x=>x.statusCode).sort(),[200,409]);
   if(race[0].statusCode===200){const id=race[0].json().receipt.orderId;await ok(a,cmd({action:'cancel',orderId:id}));await ok(a,cmd({action:'claimGear',gearId:raceGear}));}
   else assert.equal((await get('/economy',a.cookie)).json().gear.find((x:any)=>x.id===raceGear).equipped,true);
   const auctionGear=await make(),auction=(await ok(a,cmd({action:'auction',gearId:auctionGear,price:100}))).receipt.orderId;
   await owner.query("UPDATE er.market_orders SET end_at=clock_timestamp()-interval '1 second' WHERE id=$1",[auction]);
   assert.equal((await send(c,cmd({action:'settle',orderId:auction}))).statusCode,404);
   await ok(a,cmd({action:'settle',orderId:auction}));await ok(a,cmd({action:'claimGear',gearId:auctionGear}));
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.market_trades WHERE order_id=$1',[auction])).rows[0].n,0);
   // The same wallet lock prevents NPC spending and marketplace spending the same Gold.
   const spendGear=await make(),spendOrder=(await ok(a,cmd({action:'sell',gearId:spendGear,price:200}))).receipt.orderId;
   await owner.query('UPDATE er.progression SET gold=200 WHERE character_id=$1',[c.id]);
   const cInv=(await get('/economy',c.cookie)).json();
   const spend=await Promise.all([send(c,cmd({action:'accept',orderId:spendOrder})),post('/economy/command',cmd({revision:cInv.revision,action:'buy',item:'sword_0',quantity:1}),c.cookie)]);
   assert.deepEqual(spend.map(x=>x.statusCode).sort(),[200,409]);
   assert.equal((await state(c)).gold,spend[0].statusCode===200?0:100);
   if(spend[0].statusCode!==200)await ok(a,cmd({action:'cancel',orderId:spendOrder}));
   await owner.query('UPDATE er.progression SET gold=1000 WHERE character_id=$1',[b.id]);
   const orders=[] as string[];
   for(let n=0;n<10;n++)orders.push((await ok(b,cmd({action:'buy',item:'sword_0',upgrade:0,price:20}))).receipt.orderId);
   assert.equal((await state(b)).gold,800);
   assert.equal((await send(b,cmd({action:'buy',item:'sword_0',upgrade:0,price:20}))).json().error,'ORDER_CAP');
   for(const id of orders)await ok(b,cmd({action:'cancel',orderId:id}));
   const board=await state(b);assert.equal(board.orders.filter((x:any)=>x.mine).length,0);assert.equal(board.credits.filter((x:any)=>x.reason==='refund').reduce((n:number,x:any)=>n+x.amount,0),200);
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('material lots conserve quantity, stack cap, buy order, cancellation and NPC race',async()=>{
   const {randomUUID}=await import('node:crypto');
   const actor=async(n:number)=>{const cookie=await login('fixture_'+n,'127.0.0.'+(80+n));return {cookie,id:(await get('/me',cookie)).json().character.id};};
   const a=await actor(4),b=await actor(5),c=await actor(6);
   for(const p of [a,b,c])await owner.query('UPDATE er.progression SET gold=2000 WHERE character_id=$1',[p.id]);
   for(const [id,ore,crystal] of [[a.id,100,10],[b.id,995,0],[c.id,995,0]])await owner.query("INSERT INTO er.inventory_materials(character_id,item_id,quantity) VALUES($1,'ore',$2),($1,'crystal',$3) ON CONFLICT(character_id,item_id) DO UPDATE SET quantity=EXCLUDED.quantity",[id,ore,crystal]);
   const state=async(p:typeof a)=>(await get('/marketplace',p.cookie)).json();
   const cmd=(v:object)=>({requestId:randomUUID(),...v}),send=(p:typeof a,v:object)=>post('/marketplace/command',v,p.cookie);
   const ok=async(p:typeof a,v:object)=>{const r=await send(p,v);assert.equal(r.statusCode,200,r.body);return r.json();};
   for(const quantity of [0,100,1.5])assert.equal((await send(a,cmd({action:'sellMaterial',item:'ore',quantity,price:100}))).statusCode,400);
   assert.equal((await send(a,cmd({action:'sellMaterial',item:'sword_0',quantity:5,price:100}))).statusCode,400);
   assert.equal((await send(a,cmd({action:'sellMaterial',item:'ore',quantity:20,price:401}))).json().error,'PRICE_RANGE');
   const create=cmd({action:'sellMaterial',item:'ore',quantity:20,price:300}),made=await ok(a,create),order=made.receipt.orderId;
   assert.equal(made.snapshot.materials.ore,80);assert.deepEqual((await ok(a,create)).receipt,made.receipt);
   const accept=cmd({action:'accept',orderId:order}),race=await Promise.all([send(b,accept),send(c,cmd({action:'accept',orderId:order}))]);
   assert.deepEqual(race.map(x=>x.statusCode).sort(),[200,404]);
   const winner=race[0].statusCode===200?b:c,loser=winner===b?c:b;
   const paid=race.find(x=>x.statusCode===200)!.json(),asset=paid.receipt.gearId;assert.equal(paid.receipt.quantity,20);assert.equal(paid.receipt.tax,15);
   assert.equal((await send(loser,cmd({action:'claimGear',gearId:asset}))).statusCode,404);
   // Both buyers start at 995, so either race winner hits the real stack cap.
   const claim=cmd({action:'claimGear',gearId:asset});
   assert.equal((await send(winner,claim)).json().error,'BAG_FULL');
   assert.equal((await state(winner)).deliveries.find((x:any)=>x.id===asset).quantity,20);
   const inv=(await get('/economy',winner.cookie)).json();
   assert.equal((await post('/economy/command',cmd({action:'sellMaterial',revision:inv.revision,item:'ore',quantity:20}),winner.cookie)).statusCode,200);
   const claims=await Promise.all([ok(winner,claim),ok(winner,claim)]);assert.deepEqual(claims[0].receipt,claims[1].receipt);
   assert.equal((await state(winner)).materials.ore,995);
   assert.equal((await owner.query("SELECT sum(quantity)::int n FROM er.inventory_materials WHERE character_id=ANY($1::uuid[]) AND item_id='ore'",[[a.id,b.id,c.id]])).rows[0].n,2070);
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.market_assets WHERE id=$1',[asset])).rows[0].n,0);
   const buy=(await ok(b,cmd({action:'buyMaterial',item:'crystal',quantity:5,price:400}))).receipt.orderId;
   assert.equal((await send(b,cmd({action:'fillMaterial',orderId:buy}))).json().error,'SELF_TRADE');
   const filled=await ok(a,cmd({action:'fillMaterial',orderId:buy}));assert.equal(filled.receipt.quantity,5);assert.equal((await state(a)).materials.crystal,5);
   await ok(b,cmd({action:'claimGear',gearId:filled.receipt.gearId}));assert.equal((await state(b)).materials.crystal,5);
   const cancelled=(await ok(a,cmd({action:'sellMaterial',item:'ore',quantity:10,price:100}))).receipt.orderId;
   const beforeCancel=(await owner.query('SELECT asset_id FROM er.market_orders WHERE id=$1',[cancelled])).rows[0].asset_id;
   await ok(a,cmd({action:'cancel',orderId:cancelled}));await ok(a,cmd({action:'claimGear',gearId:beforeCancel}));assert.equal((await state(a)).materials.ore,80);
   const eco=(await get('/economy',a.cookie)).json();
   const simultaneous=await Promise.all([send(a,cmd({action:'sellMaterial',item:'ore',quantity:60,price:600})),post('/economy/command',cmd({action:'sellMaterial',item:'ore',quantity:60,revision:eco.revision}),a.cookie)]);
   assert.deepEqual(simultaneous.map(x=>x.statusCode).sort(),[200,409]);assert.equal((await state(a)).materials.ore,20);
   if(simultaneous[0].statusCode===200){const id=simultaneous[0].json().receipt.orderId,g=(await owner.query('SELECT asset_id FROM er.market_orders WHERE id=$1',[id])).rows[0].asset_id;await ok(a,cmd({action:'cancel',orderId:id}));await ok(a,cmd({action:'claimGear',gearId:g}));assert.equal((await state(a)).materials.ore,80);}
   const publicPrices=(await state(c)).prices;assert.ok(publicPrices.some((x:any)=>x.item_id==='ore'&&x.quantity===20&&x.price===300));assert.ok(publicPrices.some((x:any)=>x.item_id==='crystal'&&x.quantity===5&&x.price===400));
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.market_trades WHERE order_id=ANY($1::uuid[])',[[order,buy]])).rows[0].n,2);
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('six ranking boards, weekly events, power peak, ties, Hall of Fame and profile privacy',async()=>{
   const {randomUUID}=await import('node:crypto');
   const {xpAt}=await import('../../packages/game-core/src/progression.ts');
   const {periodFor,WEEK}=await import('../../packages/game-core/src/quest-tower.ts');
   const {boards}=await import('../../packages/game-core/src/leaderboard.ts');
   const actor=async(n:number)=>{const cookie=await login('fixture_'+n,'127.0.0.'+(90+n));const r=await post('/characters',{name:'Rank Hero '+n,classId:'ranger'},cookie);assert.equal(r.statusCode,201,r.body);return {cookie,id:r.json().character.id};};
   const a=await actor(8),b=await actor(9),c=await actor(10);
   for(const p of [a,b,c])await owner.query('INSERT INTO er.progression(character_id,exp,gold) VALUES($1,$2,1000) ON CONFLICT(character_id) DO UPDATE SET exp=EXCLUDED.exp,gold=1000',[p.id,xpAt(p===c?1500:1200)]);
   const now=Number((await owner.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms')).rows[0].ms),start=periodFor('week',now),last=new Date(start-WEEK+1000);
   // Historical receipt/clear fixtures in disposable owner DB; real current quest and gear mutations through API.
   for(const p of [a,b,c])await owner.query("INSERT INTO er.reward_ledger(character_id,source,source_id,reward,created_at) VALUES($1,'quest',$2,$3,$4)",[p.id,randomUUID(),JSON.stringify({exp:p===c?9999:777}),last]);
   await owner.query("INSERT INTO er.quest_counters(character_id,scope,period,metric,amount) VALUES($1,'life',-1,'hunt',1)",[a.id]);
   const claim=await post('/progression/quests/claim',{questId:'m01',period:-1},a.cookie);assert.equal(claim.statusCode,200,claim.body);assert.equal(claim.json().reward.exp,60);
   await owner.query('UPDATE er.progression SET exp=$2 WHERE character_id=$1',[b.id,xpAt(1200)+60]);
   const gear=(await owner.query("INSERT INTO er.inventory_gear(character_id,item_id,slot,upgrade) VALUES($1,'sword_0','weapon',2) RETURNING id",[a.id])).rows[0].id;
   let inv=(await get('/economy',a.cookie)).json();const equip=await post('/economy/command',{requestId:randomUUID(),revision:inv.revision,action:'equip',gearId:gear},a.cookie);assert.equal(equip.statusCode,200,equip.body);
   const peak=(await get('/progression',a.cookie)).json().profile.power;
   inv=(await get('/economy',a.cookie)).json();const unequip=await post('/economy/command',{requestId:randomUUID(),revision:inv.revision,action:'unequip',gearId:gear},a.cookie);assert.equal(unequip.statusCode,200,unequip.body);
   const current=(await get('/progression',a.cookie)).json().profile.power;assert.ok(peak>current);
   const stored=await owner.query("SELECT score FROM er.leaderboard_peaks WHERE character_id=$1 AND metric='power' AND period=$2",[a.id,start]);assert.equal(Number(stored.rows[0].score),peak);
   async function battle(p:typeof a){return (await owner.query("INSERT INTO er.progress_battles(character_id,state,active,completed_at) VALUES($1,'{\"outcome\":\"victory\"}',false,clock_timestamp()) RETURNING id",[p.id])).rows[0].id;}
   for(const p of [a,b])for(let f=1;f<=2;f++)await owner.query('INSERT INTO er.tower_clears(character_id,floor,battle_id,elapsed_ms,cleared_at) VALUES($1,$2,$3,$4,$5)',[p.id,f,await battle(p),p===a?100:200,new Date(now)]);
   for(const p of [a,b])await owner.query("INSERT INTO er.boss_clears(character_id,boss_id,battle_id,cleared_at) VALUES($1,'moss_king',$2,$3)",[p.id,await battle(p),last]);
   await owner.query("INSERT INTO er.boss_clears(character_id,boss_id,battle_id,cleared_at) VALUES($1,'moss_king',$2,$3)",[a.id,await battle(a),new Date(now)]);
   await owner.query('UPDATE er.pvp_profiles SET enabled=false');
   for(const mode of ['power','balanced']){
    for(const p of [a,b]){const r=await post('/pvp/profile',{mode,enabled:true,weapon:'sword',tactic:'attack'},p.cookie);assert.equal(r.statusCode,200,r.body);}
    const r=await post('/pvp/start',{requestId:randomUUID(),mode,weapon:'sword'},a.cookie);assert.equal(r.statusCode,200,r.body);
    const done=await post('/pvp/abandon',{id:r.json().id},a.cookie);assert.equal(done.statusCode,200,done.body);assert.equal(done.json().receipt.challengerDelta,-12);
   }
   await owner.query("UPDATE er.users SET status='suspended' WHERE username='fixture_10'");
   assert.equal((await get('/leaderboard')).statusCode,401);
   assert.equal((await get('/leaderboard?board=__proto__',a.cookie)).statusCode,400);
   assert.equal((await get('/leaderboard?period=tomorrow',a.cookie)).statusCode,400);
   assert.equal((await get('/leaderboard?board=level&score=9999',a.cookie)).statusCode,400);
   const board=async(id:string,period='all')=>{const r=await get('/leaderboard?board='+id+'&period='+period,a.cookie);assert.equal(r.statusCode,200,r.body);assert.equal(r.headers['cache-control'],'no-store');const v=r.json();assert.ok(!v.rows.some((x:any)=>x.id===c.id));assert.ok(v.rows.length<=50);return v;};
   const allLevel=await board('level');assert.equal(allLevel.rows[0].rank,1);assert.equal(allLevel.rows[1].rank,1);assert.equal(allLevel.rows[0].score,1200);assert.equal(allLevel.viewerRank,1);assert.deepEqual(new Set(allLevel.rows.slice(0,2).map((r:any)=>r.id)),new Set([a.id,b.id]));
   assert.equal((await board('level','week')).rows.find((r:any)=>r.id===a.id).score,60);
   assert.equal((await board('power')).rows.find((r:any)=>r.id===a.id).score,current);
   assert.equal((await board('power','week')).rows.find((r:any)=>r.id===a.id).score,peak);
   for(const period of ['all','week']){
    const tower=await board('tower',period);const ar=tower.rows.find((r:any)=>r.id===a.id),br=tower.rows.find((r:any)=>r.id===b.id);assert.equal(ar.score,2);assert.equal(ar.timeMs,200);assert.ok(ar.rank<br.rank);
    assert.equal((await board('boss',period)).rows.find((r:any)=>r.id===a.id).score,period==='all'?2:1);
    for(const mode of ['pvp_power','pvp_balanced']){const v=await board(mode,period);assert.equal(v.rows.find((r:any)=>r.id===a.id).score,period==='all'?988:-12);assert.equal(v.rows.find((r:any)=>r.id===b.id).score,period==='all'?1000:0);}
   }
   const profile=await get('/leaderboard/profile/'+a.id,b.cookie);assert.equal(profile.statusCode,200,profile.body);const p=profile.json();assert.equal(p.level,1200);assert.equal(p.power,current);assert.equal(p.ranks.length,6);assert.deepEqual(p.equipment,[]);
   assert.deepEqual(Object.keys(p).sort(),['id','name','classId','level','power','realm','rebirth','tower','towerMs','boss','pvpPower','pvpBalanced','equipment','style','ranks'].sort());
   assert.equal((await get('/leaderboard/profile/'+c.id,b.cookie)).statusCode,404);
   assert.equal((await get('/leaderboard/profile/not-a-uuid',b.cookie)).statusCode,400);
   assert.equal((await post('/leaderboard',{board:'level',score:9999},b.cookie)).statusCode,404);
   const hall=(await get('/leaderboard/hall',b.cookie)).json();assert.equal(hall.weeks.length,4);assert.equal(hall.weeks[0].weekStart,start-WEEK);assert.equal(hall.weeks[0].champions.length,boards.length);
   const champions=hall.weeks[0].champions.find((x:any)=>x.board==='level').rows;assert.deepEqual(new Set(champions.map((x:any)=>x.id)),new Set([a.id,b.id]));assert.ok(champions.every((x:any)=>x.score===777&&x.rank===1));
   assert.equal((await get('/leaderboard',c.cookie)).statusCode,401);
   await assert.rejects(runtime!.query('DELETE FROM er.leaderboard_peaks'));
   await assert.rejects(runtime!.query('UPDATE er.leaderboard_peaks SET period=0'));
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('ranking boundary receipts, rebirth retention, safe high level and full community privacy',async()=>{
   const {randomUUID}=await import('node:crypto');
   const {xpAt,levelFor,MAX_EXP}=await import('../../packages/game-core/src/progression.ts');
   const {periodFor,WEEK}=await import('../../packages/game-core/src/quest-tower.ts');
   const actor=async(n:number)=>{const cookie=await login('fixture_'+n,'127.0.0.'+(100+n));const r=await post('/characters',{name:'Boundary Hero '+n,classId:'ranger'},cookie);assert.equal(r.statusCode,201,r.body);return {cookie,id:r.json().character.id};};
   const a=await actor(11),b=await actor(12),observer=await login('fixture_13','127.0.0.113');
   assert.equal((await get('/leaderboard',observer)).statusCode,409);
   assert.equal((await get('/leaderboard/hall')).statusCode,401);
   assert.equal((await get('/leaderboard/profile/'+a.id)).statusCode,401);
   await owner.query('INSERT INTO er.progression(character_id,exp,realm) VALUES($1,$2,4),($3,$4,0) ON CONFLICT(character_id) DO UPDATE SET exp=EXCLUDED.exp,realm=EXCLUDED.realm',[a.id,xpAt(201),b.id,MAX_EXP]);
   const now=Number((await owner.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms')).rows[0].ms),start=periodFor('week',now);
   for(const [ms,exp] of [[start-4*WEEK-1,9000],[start-4*WEEK,2500],[start-1,8000],[start,100],[start+WEEK,1000000]])await owner.query("INSERT INTO er.reward_ledger(character_id,source,source_id,reward,created_at) VALUES($1,'quest',$2,$3,$4)",[a.id,randomUUID(),JSON.stringify({exp}),new Date(ms)]);
   const board=async(id:string,period='all')=>{const r=await get('/leaderboard?board='+id+'&period='+period,a.cookie);assert.equal(r.statusCode,200,r.body);return r.json();};
   assert.equal((await board('level')).rows[0].id,b.id);assert.equal((await board('level')).rows[0].score,levelFor(MAX_EXP));assert.ok(levelFor(MAX_EXP)>100000);
   assert.equal((await board('level','week')).rows.find((r:any)=>r.id===a.id).score,100);
   await owner.query("INSERT INTO er.quest_counters(character_id,scope,period,metric,amount) VALUES($1,'life',-1,'hunt',1)",[a.id]);
   const pair=await Promise.all([post('/progression/quests/claim',{questId:'m01',period:-1},a.cookie),post('/progression/quests/claim',{questId:'m01',period:-1},a.cookie)]);
   for(const r of pair){assert.equal(r.statusCode,200,r.body);assert.equal(r.json().reward.exp,60);}
   assert.equal((await board('level','week')).rows.find((r:any)=>r.id===a.id).score,160);
   const before=(await get('/progression',a.cookie)).json().profile;
   const g=(await owner.query("INSERT INTO er.inventory_gear(character_id,item_id,slot,upgrade) VALUES($1,'sword_0','weapon',3) RETURNING id",[a.id])).rows[0].id;
   const eq=await post('/economy/command',{requestId:randomUUID(),revision:before.revision,action:'equip',gearId:g},a.cookie);assert.equal(eq.statusCode,200,eq.body);
   const p=(await get('/progression',a.cookie)).json().profile;
   const publicProfile=(await get('/leaderboard/profile/'+a.id,b.cookie)).json();assert.deepEqual(publicProfile.equipment,[{itemId:'sword_0',upgrade:3,slot:'weapon'}]);assert.ok(!JSON.stringify(publicProfile).includes(g));
   const reset=await post('/progression/rebirth',{revision:p.revision},a.cookie);assert.equal(reset.statusCode,200,reset.body);assert.equal(reset.json().profile.level,1);
   assert.equal((await board('level')).rows.find((r:any)=>r.id===a.id).score,1);
   assert.equal((await board('level','week')).rows.find((r:any)=>r.id===a.id).score,160);
   assert.equal((await board('power','week')).rows.find((r:any)=>r.id===a.id).score,p.power);
   const hall=(await get('/leaderboard/hall',a.cookie)).json();
   assert.equal(hall.weeks[0].champions.find((x:any)=>x.board==='level').rows.find((r:any)=>r.id===a.id).score,8000);
   assert.equal(hall.weeks[3].champions.find((x:any)=>x.board==='level').rows.find((r:any)=>r.id===a.id).score,2500);
   // Remove synthetic future receipt so fixture does not leave impossible future history.
   await owner.query('DELETE FROM er.reward_ledger WHERE character_id=$1 AND created_at>=to_timestamp($2::double precision/1000)',[a.id,start+WEEK]);
   // Full-capacity fixture only: existing 50 accounts each have one character.
   await owner.query("INSERT INTO er.characters(owner_id,name,name_key,class_id) SELECT u.id,'Capacity Hero '||u.slot,'capacity hero '||u.slot,'ranger' FROM er.users u WHERE NOT EXISTS(SELECT 1 FROM er.characters c WHERE c.owner_id=u.id)");
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.characters')).rows[0].n,50);
   await owner.query("UPDATE er.users SET status='active' WHERE username='fixture_10'");
   const full=await board('level');assert.equal(full.rows.length,50);assert.equal(new Set(full.rows.map((r:any)=>r.id)).size,50);
   assert.ok(full.rows.every((r:any)=>Object.keys(r).sort().join(',')==='classId,id,name,rank,score'));
   const allPower=await board('power');assert.equal(allPower.rows.length,50);assert.ok(allPower.rows.every((r:any)=>Number.isSafeInteger(r.score)));
   await owner.query("UPDATE er.users SET status='suspended' WHERE username='fixture_12'");
   const filtered=await board('level');assert.equal(filtered.rows.length,49);assert.ok(!filtered.rows.some((r:any)=>r.id===b.id));
   assert.equal((await get('/leaderboard/profile/'+b.id,a.cookie)).statusCode,404);
   assert.equal((await get('/leaderboard',b.cookie)).statusCode,401);
   await owner.query("UPDATE er.users SET status='active' WHERE username='fixture_12'");
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('season reward receipts, festival milestones, community raid concurrency, archive and cosmetic claims',async()=>{
   const {randomUUID}=await import('node:crypto');
   const {xpAt}=await import('../../packages/game-core/src/progression.ts');
   const {DAY_MS,SEASON_MS,ATTEMPT_CAP}=await import('../../packages/game-core/src/season.ts');
   const actor=async(n:number)=>{const cookie=await login('fixture_'+n,'127.0.0.'+(120+n));return {cookie,id:(await get('/me',cookie)).json().character.id};};
   const a=await actor(14),b=await actor(15),c=await actor(16);
   for(const p of [a,b,c])await owner.query('INSERT INTO er.progression(character_id,exp,gold) VALUES($1,$2,1000) ON CONFLICT(character_id) DO UPDATE SET exp=EXCLUDED.exp,gold=1000',[p.id,xpAt(50)]);
   // Move only the disposable owner clock anchor into the festival window.
   const now=Number((await owner.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms')).rows[0].ms);
   await owner.query('UPDATE er.season_clock SET anchor_ms=$1 WHERE id=1',[now-24*DAY_MS]);
   const board=async(p:typeof a)=>{const r=await get('/season',p.cookie);assert.equal(r.statusCode,200,r.body);return r.json();};
   const send=(p:typeof a,path:string,v:object)=>post('/season/'+path,v,p.cookie);
   const ok=async(p:typeof a,path:string,v:object)=>{const r=await send(p,path,v);assert.equal(r.statusCode,200,r.body);return r.json();};
   const init=await board(a);assert.equal(init.window.id,1);assert.equal(init.window.end-init.window.start,SEASON_MS);assert.ok(init.asOf>=init.window.eventStart);assert.equal(init.mine,null);
   assert.equal((await get('/season')).statusCode,401);
   assert.equal((await send(a,'claim',{season:1,cosmetic:'participant'})).statusCode,400);
   assert.equal((await send(a,'raid/start',{requestId:randomUUID(),damage:3600})).statusCode,400);
   assert.equal((await post('/season/raid/start',{requestId:randomUUID()},a.cookie,'127.0.0.134','https://foreign.invalid')).statusCode,403);
   // Each of five new floors uses a real terminal command from an isolated near-victory fixture.
   for(let floor=1;floor<=5;floor++){
    const r=await post('/progression/battle/start',{weapon:'sword',floor},a.cookie);assert.equal(r.statusCode,200,r.body);const fight=r.json();
    const state={...fight.state,player:{x:200,y:240},target:{x:200,y:240},foe:{x:245,y:240},enemyHp:1,enemyReadyAt:fight.state.now+100000};
    await owner.query('UPDATE er.progress_battles SET state=$2 WHERE id=$1',[fight.id,JSON.stringify(state)]);
    const cmd={id:fight.id,seq:1,command:{kind:'attack',x:245,y:240}};
    const pair=await Promise.all([post('/progression/battle/action',cmd,a.cookie),post('/progression/battle/action',cmd,a.cookie)]);
    for(const r of pair){assert.equal(r.statusCode,200,r.body);assert.equal(r.json().state.outcome,'victory');}
    assert.deepEqual(pair[0].json().reward,pair[1].json().reward);
   }
   let progress=(await board(a)).mine;assert.equal(progress.points,15);assert.equal(progress.eventWins,5);
   await owner.query("INSERT INTO er.quest_counters(character_id,scope,period,metric,amount) VALUES($1,'life',-1,'hunt',1) ON CONFLICT DO NOTHING",[a.id]);
   const q={questId:'m01',period:-1};
   for(const r of await Promise.all([post('/progression/quests/claim',q,a.cookie),post('/progression/quests/claim',q,a.cookie)]))assert.equal(r.statusCode,200,r.body);
   progress=(await board(a)).mine;assert.equal(progress.points,17);assert.equal(progress.eventWins,5);
   const before=(await get('/progression',a.cookie)).json().profile;
   // Seed only remaining shared HP, then both actors fight the full normalized eight rounds.
   await owner.query('INSERT INTO er.season_boss(season,hp) VALUES(1,150)');
   const start={requestId:randomUUID()},starts=await Promise.all([ok(a,'raid/start',start),ok(a,'raid/start',start)]);
   assert.equal(starts[0].id,starts[1].id);assert.equal((await board(a)).boss.attempts,1);
   const ar=starts[0],br=await ok(b,'raid/start',{requestId:randomUUID()});
   assert.equal((await send(b,'raid/action',{id:ar.id,seq:1,move:'attack'})).statusCode,404);
   assert.equal((await send(a,'raid/action',{id:ar.id,seq:1,move:'skill',damage:999999})).statusCode,400);
   assert.equal((await send(a,'raid/action',{id:ar.id,seq:2,move:'skill'})).json().error,'STALE_ACTION');
   const sequence=['skill','attack','guard','skill','attack','guard','skill','attack'];
   for(let n=0;n<7;n++){const [x,y]=await Promise.all([ok(a,'raid/action',{id:ar.id,seq:n+1,move:sequence[n]}),ok(b,'raid/action',{id:br.id,seq:n+1,move:sequence[n]})]);assert.equal(x.state.round,n+1);assert.equal(y.state.round,n+1);}
   const finishA={id:ar.id,seq:8,move:'attack'},finishB={id:br.id,seq:8,move:'attack'};
   const result=await Promise.all([ok(a,'raid/action',finishA),ok(b,'raid/action',finishB),ok(a,'raid/action',finishA)]);
   assert.equal(result[0].credited,result[2].credited);assert.equal(result[0].credited+result[1].credited,150);assert.ok(result[0].credited>0&&result[1].credited>0);
   assert.equal((await board(a)).boss.hp,0);assert.equal((await board(b)).mine.damage,result[1].credited);
   assert.equal((await send(c,'raid/start',{requestId:randomUUID()})).json().error,'BOSS_DEFEATED');
   assert.deepEqual((await get('/progression',a.cookie)).json().profile,before);
   // Equal standings fixture verifies shared first rank and stable immutable archive.
   await owner.query('UPDATE er.season_scores SET points=1000000 WHERE season=1 AND character_id=ANY($1::uuid[])',[[a.id,b.id]]);
   assert.equal((await board(a)).mine.rank,1);assert.equal((await board(b)).mine.rank,1);
   await owner.query('UPDATE er.season_clock SET anchor_ms=$1 WHERE id=1',[now-61*DAY_MS]);
   const rolled=await board(a);assert.equal(rolled.window.id,3);assert.equal(rolled.mine,null);assert.equal(rolled.boss.hp,3600);
   assert.deepEqual(new Set(rolled.backlog.filter((x:any)=>x.season===1).map((x:any)=>x.cosmetic)),new Set(['participant','champion','event_aura','raid_frame']));
   assert.deepEqual((await get('/progression',a.cookie)).json().profile,before);
   const hist=(await get('/season/history/1',a.cookie)).json();assert.equal(hist.bossDefeated,true);assert.equal(hist.rows.find((r:any)=>r.id===a.id).rank,1);assert.equal(hist.rows.find((r:any)=>r.id===b.id).rank,1);
   assert.equal((await get('/season/history/3',a.cookie)).statusCode,400);
   assert.equal((await send(c,'claim',{season:1,cosmetic:'champion'})).json().error,'NOT_EARNED');
   assert.equal((await send(a,'style',{kind:'title',season:1,cosmetic:'champion'})).json().error,'NOT_OWNED');
   const title={season:1,cosmetic:'champion'},claims=await Promise.all([ok(a,'claim',title),ok(a,'claim',title)]);assert.deepEqual(claims[0],claims[1]);
   for(const cosmetic of ['participant','event_aura','raid_frame'])await ok(a,'claim',{season:1,cosmetic});
   await ok(a,'style',{kind:'title',season:1,cosmetic:'champion'});await ok(a,'style',{kind:'appearance',season:1,cosmetic:'raid_frame'});
   const styled=(await get('/leaderboard/profile/'+a.id,b.cookie)).json();assert.deepEqual(styled.style,{title_season:1,title:'champion',appearance_season:1,appearance:'raid_frame'});
   assert.deepEqual((await get('/progression',a.cookie)).json().profile,before);
   assert.equal((await board(a)).backlog.length,0);assert.equal((await board(a)).owned.length,4);
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.season_cosmetics WHERE character_id=$1',[a.id])).rows[0].n,4);
   // Attempts do not reset daily; abandoned or expired attempts do not damage boss.
   for(let n=0;n<ATTEMPT_CAP;n++){const r=await ok(c,'raid/start',{requestId:randomUUID()});if(n===0){await owner.query("UPDATE er.season_raids SET deadline=clock_timestamp()-interval '1 second' WHERE id=$1",[r.id]);const ended=await ok(c,'raid/action',{id:r.id,seq:1,move:'attack'});assert.equal(ended.state.result,'expired');}else{const ended=await ok(c,'raid/abandon',{id:r.id});assert.equal(ended.state.result,'abandoned');assert.equal(ended.credited,0);}}
   assert.equal((await send(c,'raid/start',{requestId:randomUUID()})).json().error,'ATTEMPT_CAP');assert.equal((await board(c)).boss.hp,3600);assert.equal((await board(c)).mine,null);
   assert.deepEqual((await get('/season/history/1',a.cookie)).json(),hist);
   await assert.rejects(runtime!.query('DELETE FROM er.season_results'));
   await assert.rejects(runtime!.query('UPDATE er.season_archives SET boss_defeated=false'));
   await assert.rejects(runtime!.query('UPDATE er.season_clock SET anchor_ms=0'));
   await owner.query("UPDATE er.users SET status='suspended' WHERE username='fixture_15'");
   assert.ok(!(await get('/season/history/1',a.cookie)).json().rows.some((r:any)=>r.id===b.id));
   await owner.query("UPDATE er.users SET status='active' WHERE username='fixture_15'");
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('full community boss 3600 HP through 36 actual raids and simultaneous final overkill',async()=>{
   const {randomUUID}=await import('node:crypto');
   const {COMMUNITY_HP}=await import('../../packages/game-core/src/season.ts');
   const actors=[] as {cookie:string;id:string}[];
   for(let n=17;n<=34;n++){const cookie=await login('fixture_'+n,'127.0.0.'+(140+n));actors.push({cookie,id:(await get('/me',cookie)).json().character.id});}
   const send=(p:typeof actors[number],path:string,v:object)=>post('/season/'+path,v,p.cookie);
   const ok=async(p:typeof actors[number],path:string,v:object)=>{const r=await send(p,path,v);assert.equal(r.statusCode,200,r.body);return r.json();};
   const board=async(p:typeof actors[number])=>{const r=await get('/season',p.cookie);assert.equal(r.statusCode,200,r.body);return r.json();};
   const initial=await board(actors[0]);assert.equal(initial.window.id,3);assert.equal(initial.boss.hp,COMMUNITY_HP);assert.equal(initial.mine,null);
   assert.equal((await owner.query('SELECT count(*)::int n FROM er.season_boss WHERE season=3')).rows[0].n,0);
   const before=await Promise.all(actors.map(async p=>(await get('/progression',p.cookie)).json().profile));
   const moves=['skill','attack','guard','skill','attack','guard','skill','attack'];
   let total=0,zero=0,partial=0;
   for(let wave=0;wave<2;wave++){
    for(let n=0;n<actors.length;n+=3){
     const group=actors.slice(n,n+3);
     const raids=await Promise.all(group.map(p=>ok(p,'raid/start',{requestId:randomUUID()})));
     assert.ok(raids.every(r=>r.active&&r.state.round===0&&r.state.damage===0));
     for(let seq=1;seq<=7;seq++){
      const responses=await Promise.all(group.map((p,k)=>ok(p,'raid/action',{id:raids[k].id,seq,move:moves[seq-1]})));
      assert.ok(responses.every(r=>r.active&&r.state.round===seq&&r.credited===0));
     }
     const commands=raids.map(r=>({id:r.id,seq:8,move:'attack'}));
     const ended=await Promise.all([...group.map((p,k)=>ok(p,'raid/action',commands[k])),ok(group[0],'raid/action',commands[0])]);
     assert.deepEqual(ended[0],ended[3]);
     for(const r of ended.slice(0,3)){assert.equal(r.state.result,'complete');assert.equal(r.state.damage,108);assert.equal(r.state.frames.length,8);assert.equal(r.active,false);assert.ok(r.credited>=0&&r.credited<=108);total+=r.credited;if(r.credited===0)zero++;else if(r.credited<108)partial++;}
     const hp=(await board(group[0])).boss.hp;assert.equal(hp,COMMUNITY_HP-total);
    }
   }
   assert.equal(total,3600);assert.equal(zero,2);assert.equal(partial,1);
   const all=await board(actors[0]);assert.equal(all.boss.hp,0);assert.equal(all.rows.length,18);assert.equal(all.rows.reduce((n:number,r:any)=>n+r.damage,0),3600);
   const ledger=(await owner.query("SELECT count(*)::int n,sum(credited)::int damage,count(*) FILTER(WHERE credited=0)::int zero FROM er.season_raids WHERE season=3 AND state->>'result'='complete'")).rows[0];
   assert.deepEqual(ledger,{n:36,damage:3600,zero:2});
   for(let n=0;n<actors.length;n++){const p=actors[n],s=await board(p);assert.equal(s.boss.attempts,2);assert.equal(s.mine.damage,(await owner.query('SELECT sum(credited)::int n FROM er.season_raids WHERE season=3 AND character_id=$1',[p.id])).rows[0].n);assert.deepEqual((await get('/progression',p.cookie)).json().profile,before[n]);}
   assert.equal((await send(actors[0],'raid/start',{requestId:randomUUID()})).json().error,'BOSS_DEFEATED');
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('multi-season backlog, festival before/after, expired crossover and immutable archives',async()=>{
   const {randomUUID}=await import('node:crypto');
   const {DAY_MS}=await import('../../packages/game-core/src/season.ts');
   const {xpAt}=await import('../../packages/game-core/src/progression.ts');
   const cookie=await login('fixture_17','127.0.0.201'),id=(await get('/me',cookie)).json().character.id;
   const other=await login('fixture_18','127.0.0.202');
   const now=Number((await owner.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms')).rows[0].ms);
   const advance=async(days:number)=>{await owner.query('UPDATE er.season_clock SET anchor_ms=$1 WHERE id=1',[now-days*DAY_MS]);};
   const board=async()=>{const r=await get('/season',cookie);assert.equal(r.statusCode,200,r.body);return r.json();};
   const send=(path:string,v:object)=>post('/season/'+path,v,cookie);
   const ok=async(path:string,v:object)=>{const r=await send(path,v);assert.equal(r.statusCode,200,r.body);return r.json();};
   await advance(91);let s=await board();assert.equal(s.window.id,4);assert.equal(s.boss.hp,3600);assert.equal(s.mine,null);assert.equal(s.boss.attempts,0);assert.ok(s.backlog.some((x:any)=>x.season===3&&x.cosmetic==='raid_frame'));
   const old=(await owner.query('SELECT * FROM er.season_results WHERE season=3 ORDER BY character_id')).rows;assert.equal(old.length,18);
   await owner.query('UPDATE er.progression SET exp=$2 WHERE character_id=$1',[id,xpAt(50)]);
   async function floor(f:number){
    const r=await post('/progression/battle/start',{weapon:'sword',floor:f},cookie);assert.equal(r.statusCode,200,r.body);const b=r.json(),state={...b.state,player:{x:200,y:240},target:{x:200,y:240},foe:{x:245,y:240},enemyHp:1,enemyReadyAt:b.state.now+100000};
    await owner.query('UPDATE er.progress_battles SET state=$2 WHERE id=$1',[b.id,JSON.stringify(state)]);
    const result=await post('/progression/battle/action',{id:b.id,seq:1,command:{kind:'attack',x:245,y:240}},cookie);assert.equal(result.statusCode,200,result.body);assert.equal(result.json().state.outcome,'victory');
   }
   await floor(1);s=await board();assert.equal(s.mine.points,3);assert.equal(s.mine.eventWins,0);
   await advance(114);for(let f=2;f<=6;f++)await floor(f);s=await board();assert.equal(s.mine.points,18);assert.equal(s.mine.eventWins,5);
   const unfinished=await ok('raid/start',{requestId:randomUUID()});await ok('raid/action',{id:unfinished.id,seq:1,move:'skill'});
   const before=(await get('/progression',cookie)).json().profile;
   // Advance simulated season clock in disposable owner DB only, leaving all combat state intact.
   await advance(121);await app.close();app=await buildApp({db:runtime,origin,secure:true});s=await board();assert.equal(s.window.id,5);assert.equal(s.mine,null);assert.equal(s.boss.hp,3600);assert.equal(s.boss.attempts,0);
   const expired=await ok('raid/action',{id:unfinished.id,seq:2,move:'attack'});assert.equal(expired.state.result,'expired');assert.equal(expired.credited,0);
   assert.equal((await board()).boss.hp,3600);assert.deepEqual((await get('/progression',cookie)).json().profile,before);
   assert.ok(s.backlog.some((x:any)=>x.season===4&&x.cosmetic==='event_aura'));
   const raid=await ok('raid/start',{requestId:randomUUID()});const moves=['skill','attack','guard','skill','attack','guard','skill','attack'];
   for(let seq=1;seq<=8;seq++)await ok('raid/action',{id:raid.id,seq,move:moves[seq-1]});
   assert.equal((await board()).mine.points,10);
   await advance(211);await app.close();app=await buildApp({db:runtime,origin,secure:true});s=await board();assert.equal(s.window.id,8);assert.equal(s.mine,null);assert.equal(s.boss.hp,3600);
   for(const n of [3,4,5])assert.ok(s.backlog.some((x:any)=>x.season===n&&x.cosmetic==='participant'));
   assert.ok(s.backlog.some((x:any)=>x.season===3&&x.cosmetic==='raid_frame'));assert.ok(s.backlog.some((x:any)=>x.season===4&&x.cosmetic==='event_aura'));
   assert.ok(!s.backlog.some((x:any)=>x.season===5&&x.cosmetic==='raid_frame'));
   const backlog=s.backlog as {season:number;cosmetic:string}[];
   assert.equal((await send('claim',{season:5,cosmetic:'raid_frame'})).json().error,'NOT_EARNED');
   for(const a of backlog){await ok('claim',a);await ok('claim',a);}
   assert.equal((await board()).backlog.length,0);assert.equal((await board()).owned.length,backlog.length);
   await ok('style',{kind:'title',season:5,cosmetic:'participant'});await ok('style',{kind:'appearance',season:4,cosmetic:'event_aura'});
   const profile=(await get('/leaderboard/profile/'+id,other)).json();assert.deepEqual(profile.style,{title_season:5,title:'participant',appearance_season:4,appearance:'event_aura'});
   await ok('style',{kind:'appearance',season:null,cosmetic:null});assert.equal((await board()).style.appearance,null);
   const h3=(await get('/season/history/3',cookie)).json(),h4=(await get('/season/history/4',cookie)).json(),h5=(await get('/season/history/5',cookie)).json(),empty=(await get('/season/history/6',cookie)).json();
   assert.equal(h3.bossDefeated,true);assert.equal(h3.rows.reduce((n:number,r:any)=>n+r.damage,0),3600);assert.equal(h4.bossDefeated,false);assert.equal(h4.rows.find((r:any)=>r.id===id).eventWins,5);assert.equal(h5.rows.find((r:any)=>r.id===id).points,10);assert.deepEqual(empty.rows,[]);
   assert.deepEqual((await owner.query('SELECT * FROM er.season_results WHERE season=3 ORDER BY character_id')).rows,old);
   assert.deepEqual((await get('/progression',cookie)).json().profile,before);
   await assert.rejects(runtime!.query("UPDATE er.season_results SET points=0 WHERE season=3"));
   await assert.rejects(runtime!.query("DELETE FROM er.season_cosmetics WHERE season=3"));
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('admin scope isolation, audited moderation, revocation and no competitive edits',async()=>{
   const actor=async(n:number)=>{const name='fixture_'+n,cookie=await login(name,'127.0.0.'+(210+n-35)),me=(await get('/me',cookie)).json();return {name,cookie,id:me.user.id,char:me.character.id};};
   const a=await actor(35),b=await actor(36),c=await actor(37),d=await actor(38);
   const adminSession=await login('admin_test','127.0.0.209');
   const status=(id:string,value:string,reason:string,cookie:string)=>post('/admin/players/'+id+'/status',{value,reason},cookie);
   const staff=(id:string,value:string,reason:string,cookie:string)=>post('/admin/players/'+id+'/staff',{value,reason},cookie);
   const ok=async(r:Promise<any>)=>{const x=await r;assert.equal(x.statusCode,200,x.body);return x.json();};
   assert.equal((await get('/admin/overview')).statusCode,401);
   for(const path of ['access','overview','players','invites','audit'])assert.equal((await get('/admin/'+path,a.cookie)).statusCode,403);
   const players=await ok(get('/admin/players',adminSession));assert.equal(players.rows.length,50);assert.equal(new Set(players.rows.map((r:any)=>r.id)).size,50);assert.ok(players.rows.every((r:any)=>!Object.hasOwn(r,'password_hash')&&!Object.hasOwn(r,'token_hash')));
   const overview=await ok(get('/admin/overview',adminSession));assert.equal(overview.scope,'owner');assert.equal(overview.metrics.used,50);assert.equal(overview.metrics.schema,12);assert.equal(overview.signals.duplicate_asset_ids,0);assert.equal(overview.signals.escrow_mismatch,0);
   assert.equal(overview.metrics.wallet_gold,(await owner.query('SELECT COALESCE(sum(gold),0)::text n FROM er.progression')).rows[0].n);
   const invites=await ok(get('/admin/invites',adminSession));assert.ok(invites.rows.length>0);assert.ok(invites.rows.every((r:any)=>Object.keys(r).sort().join(',')==='created_at,expires_at,id,status'));
   assert.equal((await staff(a.id,'admin','staff_assignment',adminSession)).statusCode,400);
   assert.equal((await staff(a.id,'moderator','staff_assignment',c.cookie)).statusCode,403);
   assert.equal((await staff(admin.id,'auditor','staff_assignment',adminSession)).statusCode,403);
   assert.equal((await status(admin.id,'suspended','security_review',adminSession)).statusCode,403);
   assert.equal((await status(c.id,'suspended','appeal_resolved',adminSession)).statusCode,400);
   assert.equal((await post('/admin/players/'+c.id+'/status',{value:'suspended',reason:'security_review',gold:999},adminSession)).statusCode,400);
   assert.equal((await post('/admin/players/'+c.id+'/status',{value:'suspended',reason:'security_review'},adminSession,'127.0.0.209','https://foreign.invalid')).statusCode,403);
   await ok(staff(a.id,'moderator','staff_assignment',adminSession));await ok(staff(b.id,'auditor','staff_assignment',adminSession));
   assert.equal((await get('/me',a.cookie)).statusCode,401);assert.equal((await get('/me',b.cookie)).statusCode,401);
   a.cookie=await login(a.name,'127.0.0.210');b.cookie=await login(b.name,'127.0.0.211');
   assert.equal((await ok(get('/admin/access',a.cookie))).scope,'moderator');assert.equal((await ok(get('/admin/access',b.cookie))).scope,'auditor');
   assert.equal((await ok(get('/admin/overview',b.cookie))).scope,'auditor');
   for(const path of ['players','audit','invites'])assert.equal((await get('/admin/'+path,b.cookie)).statusCode,403);
   assert.equal((await status(c.id,'suspended','security_review',b.cookie)).statusCode,403);
   assert.equal((await staff(c.id,'auditor','staff_assignment',a.cookie)).statusCode,403);
   assert.equal((await status(b.id,'suspended','security_review',a.cookie)).statusCode,403);
   assert.equal((await status(a.id,'suspended','security_review',a.cookie)).statusCode,403);
   assert.equal((await post('/admin/invites',{},a.cookie)).statusCode,403);
   const before=(await get('/progression',c.cookie)).json().profile;
   const same=await Promise.all([ok(status(c.id,'suspended','security_review',a.cookie)),ok(status(c.id,'suspended','security_review',a.cookie))]);assert.deepEqual(same.map(x=>x.changed).sort(),[false,true]);
   assert.equal((await get('/me',c.cookie)).statusCode,401);
   assert.equal((await get('/season',c.cookie)).statusCode,401);
   assert.equal((await post('/login',{username:c.name,password},undefined,'127.0.0.212')).statusCode,401);
   await ok(status(c.id,'active','appeal_resolved',a.cookie));assert.equal((await get('/me',c.cookie)).statusCode,401);
   c.cookie=await login(c.name,'127.0.0.212');assert.deepEqual((await get('/progression',c.cookie)).json().profile,before);
   await ok(staff(a.id,'none','staff_removal',adminSession));assert.equal((await get('/admin/players',a.cookie)).statusCode,401);
   a.cookie=await login(a.name,'127.0.0.210');assert.equal((await get('/admin/players',a.cookie)).statusCode,403);
   await ok(staff(b.id,'none','staff_removal',adminSession));assert.equal((await get('/admin/overview',b.cookie)).statusCode,401);
   assert.equal((await post('/admin/players/'+d.id+'/gold',{amount:999},adminSession)).statusCode,404);
   assert.equal((await post('/admin/players/'+d.id+'/exp',{amount:999},adminSession)).statusCode,404);
   assert.equal((await post('/admin/season',{season:1,points:999},adminSession)).statusCode,404);
   await app.close();app=await buildApp({db:runtime,origin,secure:true});
   const log=await ok(get('/admin/audit',adminSession));assert.ok(log.rows.some((x:any)=>x.action==='account_suspended'&&x.target_id===c.id&&x.detail.reason==='security_review'));assert.ok(log.rows.some((x:any)=>x.action==='account_restored'&&x.target_id===c.id));
   assert.equal(log.rows.filter((x:any)=>x.action==='account_suspended'&&x.target_id===c.id).length,1);
   if(log.next){const older=await ok(get('/admin/audit?before='+log.next,adminSession));assert.ok(older.rows.every((r:any)=>BigInt(r.id)<BigInt(log.next)));}
   assert.equal((await get('/admin/audit?before=invalid',adminSession)).statusCode,400);
   await assert.rejects(runtime!.query("UPDATE er.users SET status='suspended'"));
   await assert.rejects(runtime!.query("INSERT INTO er.admin_staff(user_id,scope) VALUES($1,'moderator')",[d.id]));
   await assert.rejects(runtime!.query("UPDATE er.audit_events SET detail='{}'"));
   await assert.rejects(runtime!.query('DELETE FROM er.audit_events'));
   assert.equal((await owner.query('SELECT used FROM er.account_capacity WHERE id=1')).rows[0].used,50);
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('admin lock races reject stale sessions after grant, revoke, logout and suspension',async()=>{
   const actor=async(n:number)=>{const name='fixture_'+n,cookie=await login(name,'127.0.0.'+(220+n-39)),me=(await get('/me',cookie)).json();return {name,cookie,id:me.user.id,char:me.character.id};};
   const a=await actor(39),b=await actor(40),adminSession=await login('admin_test','127.0.0.219'),hash=(cookie:string)=>tokenHash(cookie.slice('er_session='.length));
   const ownerHash=hash(adminSession);
   // Hold the same lock used by HTTP routes. Verify the runtime is actually
   // blocked in PostgreSQL before changing status/session in the fixture.
   async function race<T>(request:()=>Promise<T>,change:(client:import('../../apps/server/src/db.ts').Tx)=>Promise<void>){
    const hold=await owner.connect();let pending:Promise<T>|undefined;
    try{
     await hold.query('BEGIN');await hold.query('SELECT pg_advisory_xact_lock(874312)');
     pending=request();
     let waiting=false;for(let n=0;n<150;n++){const r=await owner.query("SELECT EXISTS(SELECT 1 FROM pg_locks WHERE locktype='advisory' AND classid=0 AND objid=874312 AND objsubid=1 AND NOT granted) AS waiting");if(r.rows[0].waiting){waiting=true;break;}await new Promise(resolve=>setTimeout(resolve,20));}
     assert.equal(waiting,true,'runtime must be waiting on actual DB lock');
     await change(hold);await hold.query('COMMIT');
     return await pending;
    }finally{await hold.query('ROLLBACK');hold.release();if(pending)await pending.catch(()=>{});}
   }
   const change=async(tx:any,id:string,op:string,value:string,reason:string)=>assert.equal((await tx.query('SELECT er.admin_change($1,$2,$3,$4,$5) AS code',[ownerHash,id,op,value,reason])).rows[0].code,'OK');
   const queued=await race(()=>get('/admin/players',a.cookie),tx=>change(tx,a.id,'staff','moderator','staff_assignment'));
   assert.equal(queued.statusCode,401);assert.equal((await get('/me',a.cookie)).statusCode,401);
   a.cookie=await login(a.name,'127.0.0.220');assert.equal((await get('/admin/players',a.cookie)).statusCode,200);
   const rejected=await race(()=>post('/admin/players/'+b.id+'/status',{value:'suspended',reason:'security_review'},a.cookie),tx=>change(tx,a.id,'staff','none','staff_removal'));
   assert.equal(rejected.statusCode,401);assert.equal((await get('/me',b.cookie)).statusCode,200);
   const other=await login(b.name,'127.0.0.221');
   const racingLogin=await race(()=>post('/login',{username:b.name,password},undefined,'127.0.0.221'),tx=>change(tx,b.id,'status','suspended','security_review'));
   assert.equal(racingLogin.statusCode,401);assert.equal(racingLogin.json().error,'INVALID_CREDENTIALS');assert.equal(racingLogin.headers['set-cookie'],undefined);
   assert.equal((await get('/me',b.cookie)).statusCode,401);assert.equal((await get('/me',other)).statusCode,401);
   const n=(await owner.query('SELECT count(*)::int n FROM er.sessions WHERE user_id=$1 AND revoked_at IS NULL AND expires_at>now()',[b.id])).rows[0].n;assert.equal(n,0);
   assert.equal((await post('/admin/players/'+b.id+'/status',{value:'active',reason:'appeal_resolved'},adminSession)).statusCode,200);
   assert.equal((await get('/me',other)).statusCode,401);b.cookie=await login(b.name,'127.0.0.221');
   const admin2=await login('admin_test','127.0.0.219');
   const issueBefore=(await owner.query("SELECT count(*)::int n FROM er.audit_events WHERE action='invite_issued'")).rows[0].n;
   const queuedInvite=await race(()=>post('/admin/invites',{},admin2,'127.0.0.219'),async tx=>{await tx.query('UPDATE er.sessions SET revoked_at=clock_timestamp() WHERE token_hash=$1',[hash(admin2)]);});
   assert.equal(queuedInvite.statusCode,401);assert.equal((await owner.query("SELECT count(*)::int n FROM er.audit_events WHERE action='invite_issued'")).rows[0].n,issueBefore);
   const sqlCode=async(h:string|null,id:string,op:string,v:string|null,r:string|null)=>(await runtime!.query('SELECT er.admin_change($1,$2,$3,$4,$5) AS code',[h,id,op,v,r])).rows[0].code;
   assert.equal(await sqlCode(hash(b.cookie),a.id,'staff','moderator','staff_assignment'),'FORBIDDEN');
   assert.equal(await sqlCode(hash(admin2),a.id,'status','suspended','security_review'),'FORBIDDEN');
   assert.equal(await sqlCode(null,a.id,'status','suspended','security_review'),'FORBIDDEN');
   assert.equal(await sqlCode(ownerHash,a.id,'status','suspended',null),'INVALID_INPUT');
   assert.equal(await sqlCode(ownerHash,a.id,'staff',null,'staff_assignment'),'INVALID_INPUT');
   assert.equal((await runtime!.query("SELECT code FROM er.admin_invite($1,'issue',NULL,$2)",[hash(b.cookie),'a'.repeat(64)])).rows[0].code,'FORBIDDEN');
   await assert.rejects(runtime!.query("INSERT INTO er.audit_events(actor_id,action,target_id) VALUES($1,'account_suspended',$2)",[admin.id,a.id]));
   await assert.rejects(runtime!.query("INSERT INTO er.invites(token_hash,issued_by,expires_at) VALUES($1,$2,now()+interval '7 days')",['b'.repeat(64),admin.id]));
   await assert.rejects(runtime!.query("UPDATE er.invites SET revoked_at=now()"));
   const issued=await post('/admin/invites',{},adminSession,'127.0.0.219');assert.equal(issued.statusCode,201,issued.body);const invite=issued.json();
   assert.match(invite.invite,/^[A-Za-z0-9_-]{43}$/);
   const pair=await Promise.all([post('/admin/invites/'+invite.id+'/revoke',{},adminSession),post('/admin/invites/'+invite.id+'/revoke',{},adminSession)]);assert.deepEqual(pair.map(r=>r.statusCode).sort(),[200,404]);
   const rows=(await owner.query('SELECT action,detail FROM er.audit_events WHERE target_id=$1 ORDER BY id',[invite.id])).rows;assert.deepEqual(rows,[{action:'invite_issued',detail:{}},{action:'invite_revoked',detail:{}}]);
   const list=(await get('/admin/invites',adminSession)).json();assert.equal(list.rows.find((r:any)=>r.id===invite.id).status,'revoked');assert.ok(!JSON.stringify(list).includes(invite.invite)&&!JSON.stringify(list).includes(tokenHash(invite.invite)));
   // Seed a second page through the authorized runtime function in the disposable database.
   const fixtureHashes=Array.from({length:51},()=>tokenHash(randomToken()));
   const seeded=await runtime!.query(
    "SELECT result.code FROM unnest($2::text[]) AS fixture(hash) CROSS JOIN LATERAL er.admin_invite($1,'issue',NULL,fixture.hash) AS result",
    [ownerHash,fixtureHashes]
   );
   assert.deepEqual(seeded.rows.map(row=>row.code),fixtureHashes.map(()=>'OK'));

   const audit=await owner.query('SELECT id::text FROM er.audit_events ORDER BY er.audit_events.id DESC');
   const expectedIds=audit.rows.map(row=>row.id);
   const pageSize=50;
   assert.ok(expectedIds.length>pageSize);
   let cursor:string|null=null;
   for(let offset=0;offset<expectedIds.length;offset+=pageSize){
    const response=await get('/admin/audit'+(cursor?'?before='+cursor:''),adminSession);
    assert.equal(response.statusCode,200,response.body);
    assert.ok(!response.body.includes(invite.invite));
    assert.ok(!response.body.includes(tokenHash(invite.invite)));
    const page=response.json() as {rows:{id:string}[];next:string|null};
    const end=offset+pageSize;
    assert.deepEqual(page.rows.map(row=>row.id),expectedIds.slice(offset,end));
    assert.equal(page.next,end<expectedIds.length?expectedIds[end-1]:null);
    cursor=page.next;
   }
  });
  await app.close();app=await buildApp({db:runtime,origin,secure:true});
  await t.test('admin monitoring detects seeded anomalies and reports exact economic totals without mutation',async()=>{
   const {randomUUID}=await import('node:crypto');
   const adminSession=await login('admin_test','127.0.0.230');
   const a=(await owner.query("SELECT c.id FROM er.characters c JOIN er.users u ON u.id=c.owner_id WHERE u.username='fixture_41'")).rows[0].id;
   const b=(await owner.query("SELECT c.id FROM er.characters c JOIN er.users u ON u.id=c.owner_id WHERE u.username='fixture_42'")).rows[0].id;
   const view=async()=>{const r=await get('/admin/overview',adminSession);assert.equal(r.statusCode,200,r.body);assert.equal(r.headers['cache-control'],'no-store');return r.json();};
   const baseline=await view();
   const g=(await owner.query("INSERT INTO er.inventory_gear(character_id,item_id,slot) VALUES($1,'sword_0','weapon') RETURNING id",[a])).rows[0].id;
   await owner.query("INSERT INTO er.market_assets(id,character_id,item_id,slot,upgrade) VALUES($1,$2,'sword_0','weapon',0)",[g,a]);
   const auction=(await owner.query("INSERT INTO er.market_orders(owner_id,kind,item_id,upgrade,asset_id,price,end_at) VALUES($1,'auction','sword_0',0,$2,100,clock_timestamp()-interval '1 second') RETURNING id",[a,randomUUID()])).rows[0].id;
   const orders=[] as string[];
   for(let n=0;n<5;n++){
    const asset=randomUUID(),order=(await owner.query("INSERT INTO er.market_orders(owner_id,kind,item_id,upgrade,asset_id,price,status) VALUES($1,'sell','sword_0',0,$2,100,'filled') RETURNING id",[a,asset])).rows[0].id;orders.push(order);
    await owner.query("INSERT INTO er.market_trades(order_id,seller_id,buyer_id,asset_id,item_id,upgrade,price,tax,kind) VALUES($1,$2,$3,$4,'sword_0',0,100,5,'sell')",[order,a,b,asset]);
   }
   await owner.query("INSERT INTO er.reward_ledger(character_id,source,source_id,reward) SELECT $1,'quest',gen_random_uuid(),'{\"exp\":0}'::jsonb FROM generate_series(1,100)",[a]);
   const old=(await owner.query("SELECT * FROM er.pvp_matches WHERE NOT active LIMIT 1")).rows[0];
   assert.ok(old);
   const pv=(await owner.query("INSERT INTO er.pvp_matches(request_id,challenger,defender,mode,weapon,day,state,defense_tactic,challenger_rating,defender_rating,deadline) VALUES($1,$2,$3,'balanced','sword',999999,$4,'attack',1000,1000,clock_timestamp()-interval '1 second') RETURNING id",[randomUUID(),a,b,JSON.stringify(old.state)])).rows[0].id;
   const signal=await view();for(const k of ['overdue_auctions','overdue_pvp','repeated_trade_pairs','high_reward_rate','duplicate_asset_ids','escrow_mismatch'])assert.equal(signal.signals[k],baseline.signals[k]+1,k);
   assert.equal(BigInt(signal.metrics.volume_24h)-BigInt(baseline.metrics.volume_24h),500n);assert.equal(BigInt(signal.metrics.tax_total)-BigInt(baseline.metrics.tax_total),25n);assert.equal(signal.metrics.trades_24h-baseline.metrics.trades_24h,5);
   const totals=(await owner.query("SELECT (SELECT COALESCE(sum(gold),0)::text FROM er.progression) AS wallet_gold,(SELECT COALESCE(sum(price),0)::text FROM er.market_orders WHERE status='open' AND (kind='buy' OR kind='auction' AND bidder_id IS NOT NULL)) AS escrow_gold,(SELECT COALESCE(sum(amount),0)::text FROM er.market_gold WHERE claimed_at IS NULL) AS pending_gold")).rows[0];
   for(const k of Object.keys(totals))assert.equal(signal.metrics[k],totals[k]);
   assert.equal((await owner.query('SELECT status FROM er.users u JOIN er.characters c ON c.owner_id=u.id WHERE c.id=$1',[a])).rows[0].status,'active');
   assert.deepEqual((await view()).signals,signal.signals);
   await owner.query('DELETE FROM er.pvp_matches WHERE id=$1',[pv]);await owner.query("DELETE FROM er.reward_ledger WHERE character_id=$1 AND source='quest'",[a]);await owner.query('DELETE FROM er.market_trades WHERE order_id=ANY($1::uuid[])',[orders]);await owner.query('DELETE FROM er.market_orders WHERE id=ANY($1::uuid[])',[[auction,...orders]]);await owner.query('DELETE FROM er.market_assets WHERE id=$1',[g]);await owner.query('DELETE FROM er.inventory_gear WHERE id=$1',[g]);
   assert.deepEqual((await view()).signals,baseline.signals);
  });
 }finally{await app?.close();await runtime?.end();await owner.end();}
});
