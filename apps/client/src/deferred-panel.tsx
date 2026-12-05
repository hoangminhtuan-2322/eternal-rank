import {Component,Suspense,type ReactNode} from 'react';
import type {Locale} from '../../../packages/shared/src/config.ts';

type Props={locale:Locale;children:ReactNode;quiet?:boolean};
class PanelBoundary extends Component<Props,{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){
  const {locale,children}=this.props;
  if(!this.state.failed)return children;
  return <section className="combatPanel"><p role="alert">{locale==='vi'?'Không thể tải mô-đun. Các phần khác vẫn hoạt động.':'Could not load this module. Other sections remain available.'}</p><button type="button" onClick={()=>window.location.reload()}>{locale==='vi'?'Tải lại trang':'Reload page'}</button></section>;
 }
}
// Keep each deferred module isolated: a failed chunk must not hide the account or other panels.
export function DeferredPanel({locale,children,quiet=false}:Props){
 return <PanelBoundary locale={locale}><Suspense fallback={quiet?null:<p className="combatHint" role="status">{locale==='vi'?'Đang tải mô-đun…':'Loading module…'}</p>}>{children}</Suspense></PanelBoundary>;
}
