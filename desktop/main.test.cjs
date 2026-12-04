'use strict';
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {EventEmitter}=require('node:events');
const {test}=require('node:test');

test('desktop window uses the existing game origin and isolates remote web content',async()=>{
 const app=new EventEmitter();
 app.requestSingleInstanceLock=()=>true;
 app.whenReady=()=>Promise.resolve();
 app.quit=()=>{};
 app.setAppUserModelId=value=>{appId=value;};
 const permissions={};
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
 const electron={app,BrowserWindow,dialog:{},Menu:{buildFromTemplate:x=>x,setApplicationMenu(){}},session:{fromPartition:()=>({
  setPermissionCheckHandler(fn){permissions.check=fn;},
  setPermissionRequestHandler(fn){permissions.request=fn;},
 })}};
 runInNewContext(readFileSync(__dirname+'/main.cjs','utf8'),{
  require:name=>name==='electron'?electron:require(name),
  __dirname,URL,Promise,process:{platform:'win32'},setTimeout,clearTimeout,
 });
 await Promise.resolve();
 assert.equal(target,'https://eternal-rank-beta.onrender.com/');
 assert.equal(appId,'com.mtunz.eternalrank');
 const [splash,game]=windows;
 assert.equal(splashPath,join(__dirname,'splash.html'));
 assert.equal(splash.settings.skipTaskbar,true);
 assert.equal(splash.settings.title,'ETERNAL RANK — Starting');
 assert.equal(settings.title,'ETERNAL RANK');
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
 for(const name of ['will-frame-navigate','will-redirect']){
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
