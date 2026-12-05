'use strict';
const {app,BrowserWindow,dialog,Menu,session}=require('electron');
const {join}=require('node:path');
const {mkdirSync}=require('node:fs');
const {productName:displayName}=require('./package.json');

const origin='https://eternal-rank-beta.onrender.com';
const gameURL=origin+'/';
const partition='persist:eternal-rank';
let window;
const connecting=new WeakSet();
const connectionTimeout=90000;
const appId="com.mtunz.eternalrank";

function isGameURL(value){
 try{
  const url=new URL(value);
  return url.origin===origin&&url.protocol==='https:'&&!url.username&&!url.password;
 }catch{
  return false;
 }
}

function keepGameNavigation(event,url){
 if(!isGameURL(event.url??url))event.preventDefault();
}

async function loadGame(target){
 let timer,onClosed,onNavigate,onGone;
 const contents=target.webContents;
 try{
  const interrupted=new Promise((_,reject)=>{
   timer=setTimeout(()=>reject(Error('connection timeout')),connectionTimeout);
   onClosed=()=>reject(Error('window closed'));
   onNavigate=(_event,url,code)=>{
    if(!isGameURL(url)||code>=400)reject(Error('main document unavailable'));
   };
   onGone=()=>reject(Error('renderer exited'));
   target.once('closed',onClosed);
   contents.on('did-navigate',onNavigate);
   contents.once('render-process-gone',onGone);
  });
  await Promise.race([interrupted,target.loadURL(gameURL)]);
 }finally{
  clearTimeout(timer);
  if(onClosed)target.removeListener('closed',onClosed);
  if(onNavigate)contents.removeListener('did-navigate',onNavigate);
  if(onGone)contents.removeListener('render-process-gone',onGone);
 }
}

async function connect(target,rendererFailed=false){
 if(target.isDestroyed()||connecting.has(target))return;
 connecting.add(target);
 try{
  while(!target.isDestroyed()){
   try{
    if(rendererFailed){rendererFailed=false;throw Error('renderer exited');}
    await loadGame(target);
    return;
   }catch{
    if(target.isDestroyed())return;
    target.webContents.stop();
    target.emit('er-show-game');
    const retry=await dialog.showMessageBox(target,{
     type:'warning',title:displayName,message:'Chưa kết nối được máy chủ',
     detail:'Kiểm tra kết nối Internet hoặc thử tải lại nếu cửa sổ game gặp sự cố.',
     buttons:['Thử lại','Thoát'],defaultId:0,cancelId:1,
    });
    if(target.isDestroyed())return;
    if(retry.response!==0){target.close();return;}
   }
  }
 }catch{
  if(!target.isDestroyed())target.close();
 }finally{
  connecting.delete(target);
 }
}

function createSplash(){
 const splashSession=session.fromPartition('er-brand-splash');
 splashSession.setPermissionCheckHandler(()=>false);
 splashSession.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
 const splash=new BrowserWindow({
  title:`${displayName} — Starting`,width:420,height:280,resizable:false,minimizable:false,maximizable:false,
  frame:false,skipTaskbar:true,show:false,backgroundColor:'#0a101a',
  icon:join(__dirname,'eternal-rank.ico'),
  webPreferences:{partition:'er-brand-splash',nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,devTools:false,webviewTag:false},
 });
 splash.webContents.on('will-navigate',event=>event.preventDefault());
 splash.webContents.on('will-attach-webview',event=>event.preventDefault());
 splash.webContents.on('will-frame-navigate',event=>event.preventDefault());
 splash.webContents.on('will-redirect',event=>event.preventDefault());
 splash.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 return splash;
}

// Explicit offline smoke mode for packaging checks. No game cookies or network URL.
function createSmokeWindow(){
 const smokeSession=session.fromPartition('er-portable-smoke');
 smokeSession.setPermissionCheckHandler(()=>false);
 smokeSession.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
 smokeSession.webRequest.onBeforeRequest((details,callback)=>callback({cancel:!details.url.startsWith('file:')}));
 window=new BrowserWindow({
  show:false,title:`${displayName} — Portable smoke test`,width:720,height:520,backgroundColor:'#0a101a',
  icon:join(__dirname,'eternal-rank.ico'),
  webPreferences:{partition:'er-portable-smoke',nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,devTools:false,webviewTag:false,backgroundThrottling:true},
 });
 const game=window;
 for(const event of ['will-navigate','will-frame-navigate','will-redirect','will-attach-webview'])game.webContents.on(event,e=>e.preventDefault());
 game.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 game.on('closed',()=>{window=undefined;});
 game.loadFile(join(__dirname,'splash.html')).then(()=>{
  if(!game.isDestroyed()){game.setTitle(`${displayName} — Portable smoke ready`);game.show();}
 }).catch(()=>{if(!game.isDestroyed())game.close();});
}

function createWindow(){
 const gameSession=session.fromPartition(partition);
 gameSession.setPermissionCheckHandler((_contents,permission,requestingOrigin,details)=>{
  return permission==='clipboard-sanitized-write'&&details?.isMainFrame===true&&isGameURL(requestingOrigin);
 });
 gameSession.setPermissionRequestHandler((_contents,permission,callback,details)=>{
  callback(permission==='clipboard-sanitized-write'&&details?.isMainFrame===true&&isGameURL(details?.requestingUrl));
 });

 const splash=createSplash();
 window=new BrowserWindow({
  show:false,
  title:displayName,
  icon:join(__dirname,'eternal-rank.ico'),
  width:1440,
  height:900,
  minWidth:720,
  minHeight:520,
  backgroundColor:'#0a101a',
  webPreferences:{
   partition,
   nodeIntegration:false,
   contextIsolation:true,
   sandbox:true,
   webSecurity:true,
   webviewTag:false,
   devTools:false,
   backgroundThrottling:true,
  },
 });

 window.webContents.on('will-navigate',keepGameNavigation);
 window.webContents.on('will-attach-webview',event=>event.preventDefault());
 window.webContents.on('will-frame-navigate',keepGameNavigation);
 window.webContents.on('will-redirect',keepGameNavigation);
 window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 const game=window;
 game.webContents.on('render-process-gone',()=>{if(!connecting.has(game))void connect(game,true);});
 let revealed=false;
 const reveal=()=>{
  if(revealed)return;
  revealed=true;
  clearTimeout(fallback);
  if(!splash.isDestroyed())splash.destroy();
  if(!game.isDestroyed())game.show();
 };
 const fallback=setTimeout(reveal,10000);
 game.once('ready-to-show',reveal);
 game.once('er-show-game',reveal);
 game.on('closed',()=>{
  revealed=true;clearTimeout(fallback);
  if(!splash.isDestroyed())splash.destroy();
  window=undefined;
 });
 splash.once('ready-to-show',()=>{if(!revealed&&!splash.isDestroyed())splash.show();});
 splash.loadFile(join(__dirname,'splash.html')).catch(reveal);

 Menu.setApplicationMenu(Menu.buildFromTemplate([
  {label:'Game',submenu:[
   {label:'Tải lại',accelerator:'Ctrl+R',click:()=>{if(window)void connect(window);}},
   {label:'Toàn màn hình',accelerator:'F11',click:()=>{if(window)window.setFullScreen(!window.isFullScreen());}},
   {type:'separator'},
   {label:'Thoát',role:'quit'},
  ]},
  {label:'Chỉnh sửa',submenu:[{role:'copy',label:'Sao chép'},{role:'paste',label:'Dán'},{role:'selectAll',label:'Chọn tất cả'}]},
  {label:'Hiển thị',submenu:[{role:'zoomIn',label:'Phóng to'},{role:'zoomOut',label:'Thu nhỏ'},{role:'resetZoom',label:'Kích thước mặc định'}]},
 ]));

 void connect(window);
}

// Keep the existing Windows profile and its persisted session under the new brand.
const profile=join(app.getPath('appData'),'ETERNAL RANK');
mkdirSync(profile,{recursive:true});
app.setPath('userData',profile);
app.setPath('sessionData',profile);

if(!app.requestSingleInstanceLock()){
 app.quit();
}else{
 app.on('second-instance',()=>{
  if(!window)return;
  if(window.isMinimized())window.restore();
  window.emit('er-show-game');
  window.focus();
 });
 app.whenReady().then(()=>{
  if(process.platform==='win32')app.setAppUserModelId(appId);
  if(process.argv?.includes('--er-smoke-test'))createSmokeWindow();else createWindow();
 });
 app.on('window-all-closed',()=>app.quit());
}
