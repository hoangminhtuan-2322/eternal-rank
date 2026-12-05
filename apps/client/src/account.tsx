import {lazy,useEffect,useId,useRef,useState,type FormEvent,type InputHTMLAttributes} from 'react';
import {ReadFence} from './sync-guard.ts';
import {createAccountChannel} from './network-sync.ts';
import {ACCOUNT_CODE_PATTERN,PASSWORD_MAX_LENGTH,PASSWORD_MIN_LENGTH} from '../../../packages/shared/src/account-policy.ts';
import {DeferredPanel} from './deferred-panel.tsx';
import type {Locale} from '../../../packages/shared/src/config.ts';
const AdminPanel=lazy(()=>import('./admin-panel.tsx').then(module=>({default:module.AdminPanel})));
type User={id:string;username:string;role:'admin'|'player'};
type Character={id:string;name:string;class_id:string;level:number;exp:string;gold:string};
type Profile={user:User;character:Character|null};
const labels={
 vi:{title:'Cổng mạo hiểm',login:'Đăng nhập',register:'Đăng ký bằng mã mời',username:'Tên tài khoản',password:'Mật khẩu',invite:'Mã mời',logout:'Đăng xuất',character:'Tạo nhân vật',name:'Tên nhân vật',class:'Nghề nghiệp',berserker:'Cuồng chiến binh',ranger:'Cung thủ',elementalist:'Pháp sư nguyên tố',createInvite:'Tạo mã mời',revoke:'Thu hồi mã mời',copy:'Sao chép',copied:'Đã sao chép',copyFailed:'Không thể sao chép, hãy sao chép thủ công.',issued:'Mã mời dùng một lần, hết hạn sau 7 ngày. Hãy lưu lại trước khi rời trang.',registered:'Đăng ký thành công. Hãy đăng nhập.',revoked:'Đã thu hồi mã mời.',checking:'Đang kiểm tra phiên đăng nhập',admin:'Quản trị viên',player:'Người chơi',level:'Cấp',gold:'Vàng',exp:'EXP',hint:'Tên tài khoản 3–24 ký tự a–z, 0–9, dấu gạch dưới. Mật khẩu ít nhất 6 ký tự.',errors:{INVALID_INPUT:'Thông tin không hợp lệ.',INVALID_CREDENTIALS:'Tên tài khoản hoặc mật khẩu không đúng.',RECOVERY_REJECTED:'Tên tài khoản hoặc mã khôi phục không hợp lệ, hoặc mã đã được dùng.',REGISTRATION_REJECTED:'Không thể đăng ký. Kiểm tra mã mời, tên tài khoản hoặc giới hạn 50 tài khoản.',TRY_LATER:'Vui lòng thử lại sau.',CONFLICT:'Tên hoặc nhân vật đã tồn tại.',DATABASE_UNAVAILABLE:'Dữ liệu tài khoản chưa sẵn sàng.',UNAUTHORIZED:'Vui lòng đăng nhập.',FORBIDDEN:'Bạn không có quyền.',ORIGIN_DENIED:'Nguồn yêu cầu không hợp lệ.',NOT_FOUND:'Không tìm thấy mã mời hợp lệ.',NETWORK:'Không thể kết nối. Hãy thử lại.'}},
 en:{title:'Adventure gate',login:'Sign in',register:'Register with invite',username:'Username',password:'Password',invite:'Invite code',logout:'Sign out',character:'Create character',name:'Character name',class:'Class',berserker:'Berserker',ranger:'Ranger',elementalist:'Elementalist',createInvite:'Create invite',revoke:'Revoke invite',copy:'Copy',copied:'Copied',copyFailed:'Copy failed; copy manually.',issued:'Single-use invite, expires in 7 days. Save it before leaving.',registered:'Account created. Please sign in.',revoked:'Invite revoked.',checking:'Checking session',admin:'Administrator',player:'Player',level:'Level',gold:'Gold',exp:'EXP',hint:'Username: 3–24 letters a–z, digits or underscores. Password: at least 6 characters.',errors:{INVALID_INPUT:'Invalid input.',INVALID_CREDENTIALS:'Invalid username or password.',RECOVERY_REJECTED:'The username or recovery code is invalid, or the code was already used.',REGISTRATION_REJECTED:'Registration failed. Check the invitation, username or 50-account limit.',TRY_LATER:'Please try again later.',CONFLICT:'Name or character already exists.',DATABASE_UNAVAILABLE:'Account database is not ready.',UNAUTHORIZED:'Please sign in.',FORBIDDEN:'Permission denied.',ORIGIN_DENIED:'Request origin denied.',NOT_FOUND:'No valid invitation found.',NETWORK:'Connection failed. Try again.'}}
} as const;
type ErrorCode=keyof typeof labels.en.errors;
const base=(import.meta.env.VITE_API_URL||'http://localhost:3001').replace(/\/$/,'');
async function api<T>(path:string,data?:object):Promise<T>{
 let response:Response;
 try{response=await fetch(base+'/api'+path,{credentials:'include',method:data===undefined?'GET':'POST',headers:data===undefined?{}:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(15000)});}catch{throw Error('NETWORK');}
 const payload=await response.json().catch(()=>null);
 if(!response.ok||payload===null)throw Error(payload?.error||'NETWORK');
 return payload as T;
}

const accountCopy={
 vi:{
  forgot:'Quên mật khẩu?',reset:'Đặt lại mật khẩu',newPassword:'Mật khẩu mới',confirm:'Nhập lại mật khẩu mới',registerConfirm:'Xác nhận mật khẩu',show:'Hiện',hide:'Ẩn',matched:'Mật khẩu khớp.',registerConfirmRequired:'Hãy xác nhận mật khẩu.',
  recovery:'Khôi phục mật khẩu',recoveryCode:'Mã khôi phục',requestCode:'Tạo mã khôi phục',currentPassword:'Mật khẩu hiện tại',
  resetHelp:'Nhập tên tài khoản và mã khôi phục đã lưu để đặt mật khẩu mới.',
  missingCode:'Nếu chưa lưu mã, hãy liên hệ người quản lý máy chủ để được hỗ trợ.',
  createHelp:'Tạo mã ngay khi còn đăng nhập. Tạo mã mới sẽ thay thế mã đã lưu trước đó.',
  saveCode:'Sao chép và cất mã ở nơi riêng tư. Mã chỉ hiển thị lúc tạo và dùng được một lần.',
  resetDone:'Đã đặt lại mật khẩu. Hãy đăng nhập bằng mật khẩu mới.',
  usernameRequired:'Hãy nhập tên tài khoản.',usernameInvalid:'Dùng 3–24 ký tự gồm chữ cái a–z, số hoặc dấu gạch dưới.',
  passwordRequired:'Hãy nhập mật khẩu.',passwordShort:'Mật khẩu cần ít nhất 6 ký tự.',
  confirmRequired:'Hãy nhập lại mật khẩu mới.',mismatch:'Hai mật khẩu chưa khớp.',
  inviteRequired:'Hãy nhập mã mời.',inviteInvalid:'Mã mời không đúng định dạng. Hãy dán toàn bộ mã.',
  codeRequired:'Hãy nhập mã khôi phục.',codeInvalid:'Mã khôi phục không đúng định dạng. Hãy dán toàn bộ mã.',
  nameRequired:'Hãy nhập tên nhân vật.',nameInvalid:'Tên nhân vật cần 3–24 ký tự hợp lệ.',
 },
 en:{
  forgot:'Forgot password?',reset:'Reset password',newPassword:'New password',confirm:'Confirm new password',registerConfirm:'Confirm password',show:'Show',hide:'Hide',matched:'Passwords match.',registerConfirmRequired:'Confirm your password.',
  recovery:'Password recovery',recoveryCode:'Recovery code',requestCode:'Generate recovery code',currentPassword:'Current password',
  resetHelp:'Enter your username and saved recovery code to set a new password.',
  missingCode:'If you have no saved code, contact the server maintainer for help.',
  createHelp:'Generate a code while signed in. A new code replaces your previously saved code.',
  saveCode:'Copy the code and keep it private. It is shown once and can only be used once.',
  resetDone:'Password reset. Sign in with your new password.',
  usernameRequired:'Enter your username.',usernameInvalid:'Use 3–24 letters a–z, digits or underscores.',
  passwordRequired:'Enter your password.',passwordShort:'Use at least 6 characters.',
  confirmRequired:'Enter the new password again.',mismatch:'The passwords do not match.',
  inviteRequired:'Enter your invitation code.',inviteInvalid:'The invitation code has the wrong format. Paste the full code.',
  codeRequired:'Enter your recovery code.',codeInvalid:'The recovery code has the wrong format. Paste the full code.',
  nameRequired:'Enter your character name.',nameInvalid:'Use 3–24 valid characters for your character name.',
 },
} as const;

type FieldName='username'|'password'|'invite'|'recoveryCode'|'confirm'|'name'|'currentPassword';
type Mode='login'|'register'|'reset';
type FieldProps=InputHTMLAttributes<HTMLInputElement>&{name:FieldName;label:string;issue?:string;reveal?:{show:string;hide:string};success?:string};

function Field({label,issue,reveal,success,...input}:FieldProps){
 const id=useId();
 const [shown,setShown]=useState(false);
 const canReveal=!!reveal&&input.type==='password';
 useEffect(()=>{if(!input.value)setShown(false);},[input.value]);
 useEffect(()=>{
  if(!canReveal)return;
  const conceal=()=>setShown(false);
  const hidden=()=>{if(document.hidden)conceal();};
  window.addEventListener('blur',conceal);
  document.addEventListener('visibilitychange',hidden);
  return()=>{window.removeEventListener('blur',conceal);document.removeEventListener('visibilitychange',hidden);};
 },[canReveal]);
 const toggleLabel=reveal?(shown?reveal.hide:reveal.show)+' '+label.toLowerCase():'';
 const feedback=issue||success;
 const described=[input['aria-describedby'],feedback?id+'-feedback':undefined].filter(Boolean).join(' ')||undefined;
 return <div className="accountField">
  <label htmlFor={id}>{label}</label>
  <div className={canReveal?'accountInputWrap passwordWrap':'accountInputWrap'} onBlur={e=>{
   if(!e.currentTarget.contains(e.relatedTarget))setShown(false);
  }}>
   <input {...input} id={id} type={canReveal&&shown?'text':input.type} required
    spellCheck={canReveal?false:input.spellCheck} autoCapitalize={canReveal?'none':input.autoCapitalize}
    aria-invalid={issue?true:undefined} aria-describedby={described}/>
   {canReveal&&<button type="button" className="accountPasswordToggle" aria-label={toggleLabel} title={toggleLabel}
    aria-controls={id} disabled={input.disabled} onMouseDown={e=>e.preventDefault()} onClick={()=>setShown(v=>!v)}>
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
     {shown?<><path d="M3 3l18 18"/><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8M9.2 5.3A10.6 10.6 0 0 1 12 5c6.2 0 9.5 7 9.5 7a17 17 0 0 1-2.1 2.9M6.4 6.4C3.8 8.4 2.5 12 2.5 12s3.3 7 9.5 7c1.4 0 2.6-.3 3.7-.8"/></>:<><path d="M2.5 12S5.8 5 12 5s9.5 7 9.5 7-3.3 7-9.5 7-9.5-7-9.5-7Z"/><circle cx="12" cy="12" r="3"/></>}
    </svg>
   </button>}
  </div>
  {feedback&&<p className={issue?'accountFieldError':'accountFieldSuccess'} id={id+'-feedback'} aria-live="polite">{feedback}</p>}
 </div>;
}

function focusInvalid(form:HTMLFormElement,field:FieldName){
 const input=form.elements.namedItem(field);
 if(input instanceof HTMLInputElement)requestAnimationFrame(()=>input.focus());
}

export function AccountPanel({locale,onCharacter,onSync,refresh=0}:{locale:Locale;onCharacter:(character:Character|null)=>void;onSync:()=>void;refresh?:number}){
 const t=labels[locale],copy=accountCopy[locale];
 const [profile,setProfile]=useState<Profile|null>(null);
 const userId=profile?.user.id;
 const [mode,setMode]=useState<Mode>('login');
 const [username,setUsername]=useState('');
 const [password,setPassword]=useState('');
 const [confirm,setConfirm]=useState('');
 const [invite,setInvite]=useState('');
 const [recoveryCode,setRecoveryCode]=useState('');
 const [currentPassword,setCurrentPassword]=useState('');
 const [issuedRecovery,setIssuedRecovery]=useState('');
 const [name,setName]=useState('');
 const [classId,setClassId]=useState<'berserker'|'ranger'|'elementalist'>('berserker');
 const [attempted,setAttempted]=useState(false);
 const [attemptedName,setAttemptedName]=useState(false);
 const [attemptedRecovery,setAttemptedRecovery]=useState(false);
 const [busy,setBusy]=useState(false);
 const mutation=useRef(false),fence=useRef(new ReadFence());
 const [checking,setChecking]=useState(true);
 const [error,setError]=useState<ErrorCode|null>(null);
 const [notice,setNotice]=useState<'registered'|'revoked'|'copied'|'copyFailed'|'resetDone'|null>(null);
 const [issued,setIssued]=useState<{id:string;invite:string}|null>(null);

 useEffect(()=>{onCharacter(profile?.character??null);},[profile,onCharacter]);
 useEffect(()=>{
  if(userId&&typeof EventSource!=='undefined')return;
  const reconnect=()=>{if(!document.hidden)onSync();};
  window.addEventListener('online',reconnect);
  return()=>window.removeEventListener('online',reconnect);
 },[userId,onSync]);
 useEffect(()=>{
  if(!userId||typeof EventSource==='undefined')return;
  const channel=createAccountChannel({
   connect:handlers=>{
    const stream=new EventSource(base+'/api/sync/account',{withCredentials:true});
    stream.onopen=handlers.open;stream.onerror=handlers.error;
    stream.addEventListener('account-change',handlers.change);
    return()=>stream.close();
   },
   refresh:onSync,schedule:(fn,ms)=>window.setTimeout(fn,ms),cancel:id=>window.clearTimeout(id),
   clock:()=>performance.now(),random:()=>Math.random(),
  });
  const availability=()=>channel.setAvailable(!document.hidden&&navigator.onLine!==false);
  availability();
  window.addEventListener('online',availability);window.addEventListener('offline',availability);
  document.addEventListener('visibilitychange',availability);
  return()=>{document.removeEventListener('visibilitychange',availability);window.removeEventListener('online',availability);window.removeEventListener('offline',availability);channel.dispose();};
 },[userId,onSync]);
 function clearProfile(){
  setProfile(null);
  setIssued(null);
  setIssuedRecovery('');
  setCurrentPassword('');
  setAttemptedRecovery(false);
  setAttemptedName(false);
 }
 function fail(e:unknown){
  const code=e instanceof Error?e.message:'NETWORK';
  setError(Object.hasOwn(t.errors,code)?code as ErrorCode:'NETWORK');
  if(code==='UNAUTHORIZED')clearProfile();
 }
 useEffect(()=>{
  if(mutation.current)return;
  let active=true;
  const token=fence.current.begin();
  const current=()=>active&&fence.current.accepts(token)&&!mutation.current;
  api<Profile>('/me').then(p=>{if(current())setProfile(p);}).catch(e=>{
   if(current()){if(e.message==='UNAUTHORIZED')clearProfile();else fail(e);}
  }).finally(()=>{if(current())setChecking(false);});
  return()=>{active=false;};
 },[refresh,busy]);

 async function perform(work:()=>Promise<void>){
  if(mutation.current)return;
  mutation.current=true;fence.current.invalidate();
  setBusy(true);setError(null);setNotice(null);
  try{await work();}catch(e){fail(e);}finally{
   fence.current.invalidate();mutation.current=false;setBusy(false);
  }
 }
 function switchMode(next:Mode){
  setMode(next);setPassword('');setConfirm('');setInvite('');setRecoveryCode('');
  setAttempted(false);setError(null);setNotice(null);
 }
 function passwordIssue(value:string){
  return !value?copy.passwordRequired:value.length<PASSWORD_MIN_LENGTH?copy.passwordShort:undefined;
 }
 const issues:Partial<Record<FieldName,string>>={
  username:!username.trim()?copy.usernameRequired:!(/^[a-z0-9_]{3,24}$/i.test(username.trim()))?copy.usernameInvalid:undefined,
  password:passwordIssue(password),
 };
 if(mode==='register')issues.invite=!invite.trim()?copy.inviteRequired:!ACCOUNT_CODE_PATTERN.test(invite.trim())?copy.inviteInvalid:undefined;
 if(mode==='reset'){
  issues.recoveryCode=!recoveryCode.trim()?copy.codeRequired:!ACCOUNT_CODE_PATTERN.test(recoveryCode.trim())?copy.codeInvalid:undefined;
 }
 const needsConfirm=mode==='register'||mode==='reset';
 if(needsConfirm)issues.confirm=!confirm?(mode==='register'?copy.registerConfirmRequired:copy.confirmRequired):confirm!==password?copy.mismatch:undefined;
 const confirmIssue=attempted||confirm.length>0?issues.confirm:undefined;
 const confirmSuccess=needsConfirm&&confirm.length>0&&!issues.confirm&&!issues.password?copy.matched:undefined;
 const cleanName=name.normalize('NFC').trim();
 const nameIssue=!cleanName?copy.nameRequired:!(/^[\p{L}\p{M}\p{N}_ -]{3,24}$/u.test(cleanName))?copy.nameInvalid:undefined;
 const currentIssue=passwordIssue(currentPassword);

 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  setAttempted(true);setError(null);setNotice(null);
  const fields:FieldName[]=mode==='reset'?['username','recoveryCode','password','confirm']:mode==='register'?['username','password','confirm','invite']:['username','password'];
  const invalid=fields.find(field=>issues[field]);
  if(invalid){focusInvalid(e.currentTarget,invalid);return;}
  void perform(async()=>{
   if(mode==='register'){
    await api('/register',{username,password,invite:invite.trim()});
    switchMode('login');setNotice('registered');
   }else if(mode==='reset'){
    await api('/password-recovery/reset',{username,code:recoveryCode.trim(),password});
    switchMode('login');setNotice('resetDone');
   }else{
    await api('/login',{username,password});setProfile(await api<Profile>('/me'));
    setPassword('');setAttempted(false);
   }
  });
 }
 function submitCharacter(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setAttemptedName(true);
  if(nameIssue){focusInvalid(e.currentTarget,'name');return;}
  void perform(async()=>{await api('/characters',{name,classId});setProfile(await api<Profile>('/me'));setAttemptedName(false);});
 }
 function issueRecovery(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setAttemptedRecovery(true);
  if(currentIssue){focusInvalid(e.currentTarget,'currentPassword');return;}
  void perform(async()=>{
   const result=await api<{code:string}>('/password-recovery/code',{password:currentPassword});
   setCurrentPassword('');setAttemptedRecovery(false);setIssuedRecovery(result.code);
  });
 }
 function copyValue(value:string){
  navigator.clipboard.writeText(value).then(()=>setNotice('copied')).catch(()=>setNotice('copyFailed'));
 }
 return <section className="account" aria-label={t.title}>
  <h2>{t.title}</h2>
  {checking?<p>{t.checking}</p>:profile?<><div className="accountIdentity">
   <strong>{profile.user.username} · {t[profile.user.role]}</strong>
   <button disabled={busy} onClick={()=>void perform(async()=>{await api('/logout',{});clearProfile();switchMode('login');setUsername('');})}>{t.logout}</button>
  </div>
  {profile.character?<div className="characterCard">
   <h3>{profile.character.name}</h3><p>{t[profile.character.class_id as typeof classId]} · {t.level} {profile.character.level}</p>
   <p>{t.exp}: {profile.character.exp} · {t.gold}: {profile.character.gold}</p>
  </div>:<form noValidate onSubmit={submitCharacter}>
   <Field name="name" label={t.name} maxLength={24} value={name} onChange={e=>setName(e.target.value)} issue={attemptedName?nameIssue:undefined}/>
   <label>{t.class}<select value={classId} onChange={e=>setClassId(e.target.value as typeof classId)}>
    <option value="berserker">{t.berserker}</option><option value="ranger">{t.ranger}</option><option value="elementalist">{t.elementalist}</option>
   </select></label><button disabled={busy}>{t.character}</button>
  </form>}
  {profile.user.role==='admin'&&<div className="adminInvites">
   <button disabled={busy} onClick={()=>void perform(async()=>setIssued(await api('/admin/invites',{})))}>{t.createInvite}</button>
   {issued&&<><p>{t.issued}</p><input aria-label={t.invite} readOnly value={issued.invite}/>
    <button onClick={()=>copyValue(issued.invite)}>{t.copy}</button>
    <button disabled={busy} onClick={()=>void perform(async()=>{await api('/admin/invites/'+issued.id+'/revoke',{});setIssued(null);setNotice('revoked');})}>{t.revoke}</button>
   </>}
  </div>}
  <details className="accountRecovery" onToggle={e=>{
   if(!e.currentTarget.open){setIssuedRecovery('');setCurrentPassword('');setAttemptedRecovery(false);}
  }}>
   <summary>{copy.recovery}</summary><p>{copy.createHelp}</p>
   <form noValidate onSubmit={issueRecovery}>
    <Field name="currentPassword" label={copy.currentPassword} type="password" reveal={copy} autoComplete="current-password" maxLength={PASSWORD_MAX_LENGTH}
     value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)} issue={attemptedRecovery?currentIssue:undefined}/>
    <button disabled={busy}>{copy.requestCode}</button>
   </form>
   {issuedRecovery&&<div className="accountRecoveryCode"><p>{copy.saveCode}</p>
    <input aria-label={copy.recoveryCode} readOnly value={issuedRecovery}/>
    <button type="button" onClick={()=>copyValue(issuedRecovery)}>{t.copy}</button>
   </div>}
  </details>
  </>:<>
   <div className="lang">
    <button disabled={busy} aria-pressed={mode==='login'} onClick={()=>switchMode('login')}>{t.login}</button>
    <button disabled={busy} aria-pressed={mode==='register'} onClick={()=>switchMode('register')}>{t.register}</button>
    <button disabled={busy} aria-pressed={mode==='reset'} onClick={()=>switchMode('reset')}>{copy.forgot}</button>
   </div>
   <p className="accountHint">{mode==='reset'?copy.resetHelp:t.hint}</p>
   <form className="accountAuthForm" key={mode} noValidate onSubmit={submit}>
    <Field name="username" label={t.username} autoComplete="username" maxLength={24} value={username}
     onChange={e=>setUsername(e.target.value)} issue={attempted?issues.username:undefined}/>
    {mode==='reset'&&<Field name="recoveryCode" label={copy.recoveryCode} type="password" autoComplete="off" spellCheck={false}
     value={recoveryCode} onChange={e=>setRecoveryCode(e.target.value)} issue={attempted?issues.recoveryCode:undefined}/>}
    <Field name="password" label={mode==='reset'?copy.newPassword:t.password} type="password" reveal={copy}
     autoComplete={mode==='login'?'current-password':'new-password'} maxLength={PASSWORD_MAX_LENGTH}
     value={password} onChange={e=>setPassword(e.target.value)} issue={attempted?issues.password:undefined}/>
    {needsConfirm&&<Field name="confirm" label={mode==='register'?copy.registerConfirm:copy.confirm} type="password" reveal={copy} autoComplete="new-password" maxLength={PASSWORD_MAX_LENGTH}
     value={confirm} onChange={e=>setConfirm(e.target.value)} issue={confirmIssue} success={confirmSuccess}/>}

    {mode==='register'&&<Field name="invite" label={t.invite} autoComplete="off" value={invite}
     onChange={e=>setInvite(e.target.value)} issue={attempted?issues.invite:undefined}/>}
    <button disabled={busy} type="submit">{mode==='reset'?copy.reset:t[mode]}</button>
   </form>
   {mode==='reset'&&<p className="accountHint">{copy.missingCode}</p>}
  </>}
  {profile&&<DeferredPanel key={profile.user.id} locale={locale} quiet><AdminPanel locale={locale} userId={profile.user.id} refresh={refresh}/></DeferredPanel>}
  {error&&<p className="accountError" role="alert">{t.errors[error]}</p>}
  {error==='NETWORK'&&<button disabled={busy} onClick={onSync}>{locale==='vi'?'Kiểm tra lại phiên đăng nhập':'Recheck session'}</button>}
  {notice&&<p aria-live="polite">{notice==='resetDone'?copy.resetDone:t[notice]}</p>}
 </section>;
}
