import {startTransition,useSyncExternalStore} from 'react';

const eventName='frost:navigate';
const snapshot=()=>location.pathname+location.search+location.hash;
const subscribe=(listener:()=>void)=>{
 window.addEventListener('popstate',listener);
 window.addEventListener(eventName,listener);
 return()=>{window.removeEventListener('popstate',listener);window.removeEventListener(eventName,listener)};
};
export const useSiteLocation=()=>useSyncExternalStore(subscribe,snapshot,()=>'/');

export function navigate(href:string){
 const url=new URL(href,location.href);
 if(url.origin!==location.origin){location.assign(url.href);return}
 const next=url.pathname+url.search+url.hash;
 if(next===snapshot())return;
 history.pushState(null,'',next);
 startTransition(()=>{window.dispatchEvent(new Event(eventName))});
}

/** Keep real links: modified clicks, downloads and external destinations stay native. */
export function installSiteNavigation(){
 const click=(event:MouseEvent)=>{
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const anchor=event.target instanceof Element?event.target.closest<HTMLAnchorElement>('a[href]'):null;
  if(!anchor||anchor.hasAttribute('download')||anchor.hasAttribute('data-native-navigation')||anchor.isContentEditable||anchor.target&&anchor.target!=='_self')return;
  const url=new URL(anchor.href,location.href);
  if(url.origin!==location.origin||!/^\/(?:$|components(?:\/|$)|docs(?:\/|$)|examples(?:\/|$)|playground(?:\/|$))/.test(url.pathname))return;
  if(/\.[^/]+$/.test(url.pathname))return;
  if(url.pathname===location.pathname&&url.search===location.search&&url.hash)return;
  event.preventDefault();navigate(url.href);
 };
 document.addEventListener('click',click);
 return()=>document.removeEventListener('click',click);
}
