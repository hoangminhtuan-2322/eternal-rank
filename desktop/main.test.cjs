'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {EventEmitter}=require('node:events');
const {test}=require('node:test');

test('desktop window uses the existing game origin and isolates remote web content',async()=>{
 const app=new EventEmitter();
 app.requestSingleInstanceLock=()=>true;
 app.whenReady=()=>Promise.resolve();
 app.quit=()=>{};
 const permissions={};
 let contents,target,settings,popup;
 class BrowserWindow extends EventEmitter {
  constructor(options){super();settings=options;contents=new EventEmitter();this.webContents=contents;contents.setWindowOpenHandler=fn=>{popup=fn;};}
  isDestroyed(){return false;}
  setTitle(){}
  async loadURL(url){target=url;}
 }
 const electron={app,BrowserWindow,dialog:{},Menu:{buildFromTemplate:x=>x,setApplicationMenu(){}},session:{fromPartition:()=>({
  setPermissionCheckHandler(fn){permissions.check=fn;},
  setPermissionRequestHandler(fn){permissions.request=fn;},
 })}};
 runInNewContext(readFileSync(__dirname+'/main.cjs','utf8'),{
  require:name=>{assert.equal(name,'electron');return electron;},
  URL,Promise,setTimeout,clearTimeout,
 });
 await Promise.resolve();
 assert.equal(target,'https://eternal-rank-beta.onrender.com/');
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
 assert.equal(permissions.check(null,'clipboard-read',target,{isMainFrame:true}),false);
 assert.equal(permissions.check(null,'clipboard-sanitized-write',target,{isMainFrame:false}),false);
 assert.equal(permissions.check(null,'clipboard-sanitized-write','https://example.com',{isMainFrame:true}),false);
});


test('repeated reloads share one request and a failed connection can retry',async()=>{
 const app=new EventEmitter();app.requestSingleInstanceLock=()=>true;app.whenReady=()=>Promise.resolve();app.quit=()=>{};
 let menu,win,attempts=0,dialogs=0,rejectFirst,resolveSecond;
 class BrowserWindow extends EventEmitter{
  constructor(){super();win=this;this.webContents=new EventEmitter();this.webContents.setWindowOpenHandler=()=>{};this.webContents.stop=()=>{};}
  isDestroyed(){return false;}setTitle(){}
  loadURL(){attempts++;return new Promise((resolve,reject)=>{if(attempts===1)rejectFirst=reject;else resolveSecond=resolve;});}
 }
 const electron={app,BrowserWindow,dialog:{async showMessageBox(){dialogs++;return {response:0};}},Menu:{buildFromTemplate:x=>x,setApplicationMenu:x=>{menu=x;}},session:{fromPartition:()=>({setPermissionCheckHandler(){},setPermissionRequestHandler(){}})}};
 runInNewContext(readFileSync(__dirname+'/main.cjs','utf8'),{require:()=>electron,URL,Promise,setTimeout,clearTimeout});
 await new Promise(setImmediate);
 const reload=menu[0].submenu[0].click;
 reload();reload();assert.equal(attempts,1);
 rejectFirst(Error('offline'));await new Promise(setImmediate);
 assert.equal(dialogs,1);assert.equal(attempts,2);
 reload();assert.equal(attempts,2);
 resolveSecond();await new Promise(setImmediate);
 reload();assert.equal(attempts,3);resolveSecond();await new Promise(setImmediate);
 assert.ok(win);
});
