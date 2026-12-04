import assert from 'node:assert/strict';
import {openDb,transaction,type Db} from '../../apps/server/src/db.ts';
import {bootstrap} from '../../apps/server/src/bootstrap.ts';
import {migrate} from '../../apps/server/src/migrate.ts';
import {buildApp} from '../../apps/server/src/app.ts';
import {randomToken,tokenHash} from '../../apps/server/src/crypto.ts';

const origin='http://localhost:5173';
const adminName='beta_owner';
const password='disposable-beta-password-123';
const source='eternal_beta';
const target='eternal_beta_restore';
const controlUrl=new URL(process.env.ER_TEST_OWNER_URL??'http://invalid');
assert.equal(controlUrl.protocol,'postgresql:');
assert.equal(controlUrl.hostname,'127.0.0.1');
assert.equal(controlUrl.port,'5432');
assert.equal(controlUrl.username,'er_ci_owner');
assert.equal(controlUrl.pathname,'/eternal_test');
assert.equal(controlUrl.search+controlUrl.hash,'');

function database(name:typeof source|typeof target, runtime=false){
 const url=new URL(controlUrl);
 url.pathname='/'+name;
 if(runtime){
  url.username='er_ci_login';
  url.password='ephemeral-ci-only-password';
 }
 return openDb(url.toString());
}

type App=Awaited<ReturnType<typeof buildApp>>;

function post(app:App,path:string,payload:object,slot:number,cookie?:string){
 return app.inject({method:'POST',url:'/api'+path,payload,
  remoteAddress:'127.0.0.'+slot,
  headers:{origin,...(cookie?{cookie}:{})}
 });
}

async function login(app:App,username:string,slot:number){
 const response=await post(app,'/login',{username,password},slot);
 assert.equal(response.statusCode,200,'Fixture login must succeed');
 const header=response.headers['set-cookie'];
 assert.equal(typeof header,'string');
 return String(header).split(';',1)[0];
}

async function mixedTraffic(app:App,cookies:string[]){
 const address=await app.listen({host:'127.0.0.1',port:0});
 const paths=['/me','/progression','/leaderboard'];
 const samples:number[]=[];
 for(let round=0;round<paths.length;round++){
  const finished=await Promise.all(cookies.map(async(cookie,index)=>{
   const path=paths[(index+round)%paths.length];
   const start=performance.now();
   const response=await fetch(address+'/api'+path,{headers:{cookie},signal:AbortSignal.timeout(15000)});
   assert.equal(response.status,200,path);
   const data=await response.json() as Record<string,unknown>;
   if(path==='/me')assert.equal((data.user as {username:string}).username,index===0?adminName:'beta_'+(index+1));
   return performance.now()-start;
  }));
  samples.push(...finished);
 }
 samples.sort((a,b)=>a-b);
 const p95=samples[Math.ceil(samples.length*.95)-1];
 console.log(JSON.stringify({sample:'loopback-mixed-traffic',accounts:cookies.length,requests:samples.length,p95Ms:Math.round(p95),maxMs:Math.round(samples.at(-1)!)}));
}

async function prepare(){
 const control=openDb(controlUrl.toString());
 try {
  const {rows:[identity]}=await control.query("SELECT current_database() AS name,current_user AS owner,current_setting('server_version_num')::int AS version");
  assert.equal(identity.name,'eternal_test');
  assert.equal(identity.owner,'er_ci_owner');
  assert.equal(Math.floor(identity.version/10000),17);
  await control.query('CREATE DATABASE eternal_beta');
  await control.query('CREATE DATABASE eternal_beta_restore');
 } finally {await control.end();}

 const owner=database(source);
 const runtime=database(source,true);
 let app:App|undefined;
 try {
  await migrate(owner);
  await bootstrap(owner,adminName,password);
  const api=app=await buildApp({db:runtime,origin,secure:true});
  const adminCookie=await login(api,adminName,1);
  assert.equal((await post(api,'/characters',{name:'Beta Keeper',classId:'elementalist'},1,adminCookie)).statusCode,201);

  // Generate invitations through the authorized SQL routine while keeping
  // HTTP invite rate limits and production handlers intact.
  const tokens=Array.from({length:50},()=>randomToken());
  const hashes=tokens.map(tokenHash);
  const adminHash=tokenHash(adminCookie.slice('er_session='.length));
  const issued=await runtime.query(
   "SELECT issued.code FROM unnest($2::text[]) AS fixture(hash) CROSS JOIN LATERAL er.admin_invite($1,'issue',NULL,fixture.hash) AS issued",
   [adminHash,hashes]
  );
  assert.deepEqual(issued.rows.map(row=>row.code),hashes.map(()=>'OK'));

  const cookies=[adminCookie];
  for(let first=2;first<=50;first+=3){
   const batch=Array.from({length:Math.min(3,51-first)},(_,index)=>first+index);
   const signedIn=await Promise.all(batch.map(async slot=>{
    const username='beta_'+slot;
    const response=await post(api,'/register',{username,password,invite:tokens[slot-2]},slot);
    assert.equal(response.statusCode,201,'Fixture registration must succeed');
    const cookie=await login(api,username,slot);
    const created=await post(api,'/characters',{name:'Beta Hero '+slot,classId:'ranger'},slot,cookie);
    assert.equal(created.statusCode,201,'Fixture character creation must succeed');
    return cookie;
   }));
   cookies.push(...signedIn);
  }

  const overflow=await post(api,'/register',{username:'beta_overflow',password,invite:tokens[49]},51);
  assert.equal(overflow.statusCode,409);
  assert.equal(overflow.json().error,'REGISTRATION_REJECTED');
  const {rows:[counts]}=await owner.query(`SELECT
   (SELECT used FROM er.account_capacity WHERE id=1) AS used,
   (SELECT count(*)::int FROM er.users) AS accounts,
   (SELECT count(*)::int FROM er.characters) AS characters,
   (SELECT count(*)::int FROM er.invites WHERE redeemed_at IS NOT NULL) AS redeemed,
   (SELECT count(*)::int FROM er.invites WHERE redeemed_at IS NULL AND revoked_at IS NULL) AS unused`);
  assert.deepEqual(counts,{used:50,accounts:50,characters:50,redeemed:49,unused:1});
  await mixedTraffic(api,cookies);
 } finally {
  await app?.close();
  await Promise.all([runtime.end(),owner.end()]);
 }
}

async function snapshot(db:Db){
 const sql=`SELECT
  (SELECT used FROM er.account_capacity WHERE id=1) AS capacity,
  (SELECT jsonb_agg(to_jsonb(u) - 'password_hash' ORDER BY u.slot) FROM er.users u) AS players,
  (SELECT jsonb_agg(to_jsonb(c) ORDER BY c.owner_id) FROM er.characters c) AS characters,
  (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.character_id) FROM er.progression p) AS progression,
  (SELECT jsonb_agg(to_jsonb(i) - 'token_hash' ORDER BY i.id) FROM er.invites i) AS invites,
  (SELECT jsonb_agg(to_jsonb(a) ORDER BY a.id) FROM er.audit_events a) AS audit,
  (SELECT jsonb_agg(version ORDER BY version) FROM er.schema_migrations) AS migrations`;
 return (await db.query(sql)).rows[0];
}

async function verify(){
 const before=database(source);
 const restored=database(target);
 const runtime=database(target,true);
 let app:App|undefined;
 try {
  const [expected,actual]=await Promise.all([snapshot(before),snapshot(restored)]);
  assert.equal(expected.capacity,50);
  assert.equal(Array.isArray(actual.players)&&actual.players.length,50);
  assert.equal(JSON.stringify(actual)===JSON.stringify(expected),true,'Recovered data must match the fixture source');
  const api=app=await buildApp({db:runtime,origin,secure:true});
  assert.equal((await api.inject('/ready')).statusCode,200);
  const cookie=await login(api,'beta_50',50);
  const me=(activeCookie:string)=>api.inject({url:'/api/me',headers:{cookie:activeCookie}});
  assert.equal((await me(cookie)).json().character.name,'Beta Hero 50');
  await transaction(restored,async tx=>{
   await tx.query('UPDATE er.sessions SET revoked_at=clock_timestamp() WHERE revoked_at IS NULL');
   const invalidated=await tx.query('UPDATE er.invites SET revoked_at=clock_timestamp() WHERE redeemed_at IS NULL AND revoked_at IS NULL');
   assert.equal(invalidated.rowCount,1);
  });
  assert.equal((await me(cookie)).statusCode,401);
  const signedIn=await login(api,'beta_50',50);
  assert.equal((await me(signedIn)).json().character.name,'Beta Hero 50');
  console.log('Restored 50 accounts, character and progression data, invitations and audit history; verified invalidation and fresh login.');
 } finally {
  await app?.close();
  await Promise.all([runtime.end(),restored.end(),before.end()]);
 }
}

const mode=process.argv[2];
if(mode==='prepare')await prepare();
else if(mode==='verify')await verify();
else throw Error('Use prepare or verify on a fresh disposable PostgreSQL test cluster.');
