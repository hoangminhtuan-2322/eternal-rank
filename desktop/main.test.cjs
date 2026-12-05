'use strict';
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {EventEmitter}=require('node:events');
const {test}=require('node:test');

function mockProfile(app){
 const paths=new Map([['appData',join(__dirname,'fixture-appdata')]]);
 app.getPath=name=>paths.get(name);
 app.setPath=(name,value)=>paths.set(name,value);
 return paths;
}

test('desktop window uses the existing game origin and isolates remote web content',async()=>{
 const app=new EventEmitter();
 const paths=mockProfile(app);
 app.requestSingleInstanceLock=()=>true;
 app.whenReady=()=>Promise.resolve();
 app.quit=()=>{};
 app.setAppUserModelId=value=>{appId=value;};
 const permissions={};const splashPermissions={};
 let contents,target,settings,popup;
 const windows=[];let splashPath,appId;
 class BrowserWindow extends EventEmitter {
  constructor(options){super();this.settings=options;this.webContents=new EventEmitter();this.webContents.setWindowOpenHandler=fn=>{this.popup=fn;};windows.push(this);}
  async loadURL(url){target=url;settings=this.settings;contents=this.webContents;popup=this.popup;}
  async loadFile(path){splashPath=path;this.emit('ready-to-show');}
  isDestroyed(){return !!this.destroyed;}
  destroy(){this.destroyed=true;}
  show(){this.shown=true;}
 }
 const electron={app,BrowserWindow,dialog:{},Menu:{buildFromTemplate:x=>x,setApplicationMenu(){}},session:{fromPartition:partition=>({
  setPermissionCheckHandler(fn){(partition==='er-brand-splash'?splashPermissions:permissions).check=fn;},
  setPermissionRequestHandler(fn){(partition==='er-brand-splash'?splashPermissions:permissions).request=fn;},
 })}};
 runInNewContext(readFileSync(__dirname+'/main.cjs','utf8'),{
  require:name=>name==='electron'?electron:name==='node:fs'?{mkdirSync(){}}:require(name),
  __dirname,URL,Promise,process:{platform:'win32'},setTimeout,clearTimeout,
 });
 await Promise.resolve();
 assert.equal(target,'https://eternal-rank-beta.onrender.com/');
 assert.equal(appId,'com.mtunz.eternalrank');
 assert.equal(paths.get('userData'),join(paths.get('appData'),'ETERNAL RANK'));
 assert.equal(paths.get('sessionData'),paths.get('userData'));
 const [splash,game]=windows;
 assert.equal(splashPath,join(__dirname,'splash.html'));
 assert.equal(splash.settings.skipTaskbar,true);
 assert.equal(splash.settings.title,'EXTERNAL RANK — Starting');
 assert.equal(settings.title,'EXTERNAL RANK');
 assert.equal(splash.settings.webPreferences.sandbox,true);
 assert.notEqual(splash.settings.webPreferences.partition,settings.webPreferences.partition);
 assert.equal(splash.popup().action,'deny');
 let blocked=false;
 splash.webContents.emit('will-frame-navigate',{preventDefault(){blocked=true;}});
 assert.equal(blocked,true);
 assert.equal(splash.shown,true);
 assert.equal(settings.show,false);
 game.emit('ready-to-show');
 assert.equal(game.shown,true);
 assert.equal(splash.destroyed,true);
 game.emit('er-show-game');
 assert.equal(settings.icon,join(__dirname,'eternal-rank.ico'));
 assert.equal(settings.webPreferences.nodeIntegration,false);
 assert.equal(settings.webPreferences.contextIsolation,true);
 assert.equal(settings.webPreferences.sandbox,true);
 assert.match(settings.webPreferences.partition,/^persist:/);
 assert.equal(popup().action,'deny');
 for(const name of ['will-navigate','will-frame-navigate','will-redirect']){
  for(const url of [target,target+'?state=1','http://eternal-rank-beta.onrender.com/','https://eternal-rank-beta.onrender.com.example.com/','file:///x']){
   let blocked=false;
   contents.emit(name,{url,preventDefault(){blocked=true;}});
   assert.equal(blocked,!url.startsWith(target),url);
  }
 }
 assert.equal(permissions.check(null,'clipboard-sanitized-write',target,{isMainFrame:true}),true);
 assert.equal(splashPermissions.check(),false);
 splashPermissions.request(null,'clipboard-sanitized-write',allowed=>assert.equal(allowed,false));
 assert.equal(permissions.check(null,'clipboard-sanitized-write',target,undefined),false);
 permissions.request(null,'clipboard-sanitized-write',allowed=>assert.equal(allowed,false),undefined);
 assert.equal(permissions.check(null,'clipboard-read',target,{isMainFrame:true}),false);
 assert.equal(permissions.check(null,'clipboard-sanitized-write',target,{isMainFrame:false}),false);
 assert.equal(permissions.check(null,'clipboard-sanitized-write','https://example.com',{isMainFrame:true}),false);
});

async function fixture({loads=[],answers=[]}={}){
 const app=new EventEmitter();mockProfile(app);app.requestSingleInstanceLock=()=>true;app.whenReady=()=>Promise.resolve();app.quit=()=>{};app.setAppUserModelId=()=>{};
 const windows=[],timers=new Map();let nextTimer=0,menu,loadsCount=0,dialogs=0,stops=0;
 class Window extends EventEmitter{
  constructor(options){super();this.options=options;this.webContents=new EventEmitter();this.webContents.setWindowOpenHandler=()=>{};this.webContents.stop=()=>{stops++;};windows.push(this);}
  loadURL(){const task=loads[loadsCount++];return task?task():Promise.resolve();}
  async loadFile(){this.emit('ready-to-show');}
  isDestroyed(){return !!this.destroyed;}
  destroy(){this.destroyed=true;this.emit('closed');}
  close(){this.destroy();}
  show(){this.shown=true;}
  isMinimized(){return false;}
  focus(){}
 }
 const electron={app,BrowserWindow:Window,dialog:{showMessageBox(){const f=answers[dialogs++];return f?f():Promise.resolve({response:1});}},Menu:{buildFromTemplate:x=>x,setApplicationMenu:x=>{menu=x;}},session:{fromPartition:()=>({setPermissionCheckHandler(){},setPermissionRequestHandler(){}})}};
 runInNewContext(readFileSync(__dirname+'/main.cjs','utf8'),{require:name=>name==='electron'?electron:name==='node:fs'?{mkdirSync(){}}:require(name),__dirname,URL,Promise,process:{platform:'win32'},setTimeout:(fn,ms)=>{const id=++nextTimer;timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id)});
 const flush=()=>new Promise(resolve=>setImmediate(resolve));await flush();
 return {game:windows[1],splash:windows[0],flush,reload:()=>menu[0].submenu[0].click(),timers,fire:ms=>{for(const [id,t] of timers)if(t.ms===ms){timers.delete(id);t.fn();}},counts:()=>({loads:loadsCount,dialogs,stops})};
}
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};

test('repeated reloads during connection or error dialog do not create parallel navigation',async()=>{
 const load=deferred(),answer=deferred();const f=await fixture({loads:[()=>load.promise],answers:[()=>answer.promise]});
 f.reload();f.reload();assert.equal(f.counts().loads,1);
 load.reject(Error('offline'));await f.flush();assert.equal(f.counts().dialogs,1);assert.equal(f.game.shown,true);
 f.reload();assert.equal(f.counts().loads,1);answer.resolve({response:0});await f.flush();
 assert.deepEqual(f.counts(),{loads:2,dialogs:1,stops:1});assert.equal(f.timers.size,0);
 f.reload();await f.flush();assert.equal(f.counts().loads,3);
});

test('network timeout stops pending navigation, reveals game and offers exit',async()=>{
 const f=await fixture({loads:[()=>new Promise(()=>{})]});f.fire(90000);await f.flush();
 assert.deepEqual(f.counts(),{loads:1,dialogs:1,stops:1});assert.equal(f.game.destroyed,true);assert.equal(f.splash.destroyed,true);assert.equal(f.timers.size,0);
});

test('closing window while connecting clears timers without an error dialog',async()=>{
 const f=await fixture({loads:[()=>new Promise(()=>{})]});f.game.close();await f.flush();
 assert.equal(f.counts().dialogs,0);assert.equal(f.timers.size,0);assert.equal(f.splash.destroyed,true);
});

test('dialog failure closes safely without unhandled rejection',async()=>{
 const f=await fixture({loads:[()=>Promise.reject(Error('offline'))],answers:[()=>Promise.reject(Error('dialog failure'))]});
 assert.equal(f.game.destroyed,true);assert.equal(f.timers.size,0);
});

test('webview attachment blocked in both windows',async()=>{
 const f=await fixture();for(const w of [f.game,f.splash]){let blocked=false;w.webContents.emit('will-attach-webview',{preventDefault(){blocked=true;}});assert.equal(blocked,true);}f.game.close();
});


test('HTTP 503 main document triggers recovery even when loadURL resolves',async()=>{
 const load=deferred();const f=await fixture({loads:[()=>load.promise],answers:[()=>Promise.resolve({response:0})]});
 f.game.webContents.emit('did-navigate',{},'https://eternal-rank-beta.onrender.com/',503,'Unavailable');
 load.resolve();await f.flush();
 assert.deepEqual(f.counts(),{loads:2,dialogs:1,stops:1});
 assert.equal(f.game.webContents.listenerCount('did-navigate'),0);
 assert.equal(f.game.webContents.listenerCount('render-process-gone'),1);
 assert.equal(f.timers.size,0);
 f.game.close();
});

test('successful main navigation does not trigger error recovery',async()=>{
 const load=deferred();const f=await fixture({loads:[()=>load.promise]});
 f.game.webContents.emit('did-navigate',{},'https://eternal-rank-beta.onrender.com/',200,'OK');
 load.resolve();await f.flush();
 assert.deepEqual(f.counts(),{loads:1,dialogs:0,stops:0});
 assert.equal(f.timers.size,1); // splash fallback remains until ready-to-show
 f.game.close();assert.equal(f.timers.size,0);
});

test('renderer crash during connection opens only one recovery dialog',async()=>{
 const load=deferred(),answer=deferred();const f=await fixture({loads:[()=>load.promise],answers:[()=>answer.promise]});
 f.game.webContents.emit('render-process-gone',{},{reason:'crashed'});await f.flush();
 f.game.webContents.emit('render-process-gone',{},{reason:'crashed'});await f.flush();
 assert.equal(f.counts().dialogs,1);
 answer.resolve({response:0});await f.flush();
 assert.deepEqual(f.counts(),{loads:2,dialogs:1,stops:1});
 f.game.close();
});

test('renderer crash after successful connection offers explicit retry',async()=>{
 const answer=deferred();const f=await fixture({answers:[()=>answer.promise]});
 f.game.webContents.emit('render-process-gone',{},{reason:'oom'});await f.flush();
 f.reload();assert.deepEqual(f.counts(),{loads:1,dialogs:1,stops:1});
 answer.resolve({response:0});await f.flush();
 assert.deepEqual(f.counts(),{loads:2,dialogs:1,stops:1});
 f.game.close();
});

test('portable smoke uses only a local file, separate session and denied network',async()=>{
 const app=new EventEmitter();mockProfile(app);app.requestSingleInstanceLock=()=>true;app.whenReady=()=>Promise.resolve();app.quit=()=>{};app.setAppUserModelId=()=>{};
 let options,contents,file,partition,network,permission,shown=false,title;
 class Window extends EventEmitter{
  constructor(o){super();options=o;contents=new EventEmitter();this.webContents=contents;contents.setWindowOpenHandler=()=>{};}
  async loadFile(path){file=path;}
  isDestroyed(){return false;}
  setTitle(value){title=value;}
  show(){shown=true;}
  loadURL(){assert.fail('smoke must not load the live server');}
 }
 const electron={app,BrowserWindow:Window,session:{fromPartition:p=>{partition=p;return {setPermissionCheckHandler:f=>{permission=f;},setPermissionRequestHandler(){},webRequest:{onBeforeRequest:f=>{network=f;}}};}}};
 runInNewContext(readFileSync(__dirname+'/main.cjs','utf8'),{require:name=>name==='electron'?electron:name==='node:fs'?{mkdirSync(){}}:require(name),__dirname,URL,Promise,process:{platform:'win32',argv:['--er-smoke-test']},setTimeout,clearTimeout});
 await Promise.resolve();
 await new Promise(setImmediate);
 assert.equal(options.show,false);assert.equal(shown,true);assert.equal(title,'EXTERNAL RANK — Portable smoke ready');
 assert.equal(partition,'er-portable-smoke');assert.equal(file,join(__dirname,'splash.html'));
 assert.equal(options.webPreferences.sandbox,true);assert.equal(options.webPreferences.nodeIntegration,false);
 assert.equal(permission(),false);
 for(const url of ['https://eternal-rank-beta.onrender.com/','https://example.com/','file:///local/splash.html']){
  network({url},result=>assert.equal(result.cancel,!url.startsWith('file:')));
 }
 for(const event of ['will-navigate','will-frame-navigate','will-redirect','will-attach-webview']){
  let blocked=false;contents.emit(event,{preventDefault(){blocked=true;}});assert.ok(blocked);
 }
});
