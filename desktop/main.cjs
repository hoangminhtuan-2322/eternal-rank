'use strict';
const {app,BrowserWindow,dialog,Menu,session}=require('electron');
const {join}=require('node:path');

const origin='https://eternal-rank-beta.onrender.com';
const gameURL=origin+'/';
const partition='persist:eternal-rank';
let window;

function isGameURL(value){
 try{
  const url=new URL(value);
  return url.origin===origin&&url.protocol==='https:'&&!url.username&&!url.password;
 }catch{
  return false;
 }
}

function keepGameNavigation(event){
 if(!isGameURL(event.url))event.preventDefault();
}

async function connect(target){
 try{
  await target.loadURL(gameURL);
 }catch{
  if(target.isDestroyed())return;
  const retry=await dialog.showMessageBox(target,{
   type:'warning',
   title:'ETERNAL RANK',
   message:'Chưa kết nối được máy chủ',
   detail:'Kiểm tra kết nối Internet rồi thử lại để mở game và tải tiến trình.',
   buttons:['Thử lại','Thoát'],
   defaultId:0,
   cancelId:1,
  });
  if(target.isDestroyed())return;
  if(retry.response===0)await connect(target);
  else target.close();
 }
}

function createWindow(){
 const gameSession=session.fromPartition(partition);
 gameSession.setPermissionCheckHandler((_contents,permission,requestingOrigin,details)=>{
  return permission==='clipboard-sanitized-write'&&details.isMainFrame&&isGameURL(requestingOrigin);
 });
 gameSession.setPermissionRequestHandler((_contents,permission,callback,details)=>{
  callback(permission==='clipboard-sanitized-write'&&details.isMainFrame&&isGameURL(details.requestingUrl));
 });

 window=new BrowserWindow({
  title:'ETERNAL RANK',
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
  },
 });

 window.webContents.on('will-frame-navigate',keepGameNavigation);
 window.webContents.on('will-redirect',keepGameNavigation);
 window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 window.on('closed',()=>{window=undefined;});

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

if(!app.requestSingleInstanceLock()){
 app.quit();
}else{
 app.on('second-instance',()=>{
  if(!window)return;
  if(window.isMinimized())window.restore();
  window.focus();
 });
 app.whenReady().then(createWindow);
 app.on('window-all-closed',()=>app.quit());
}
