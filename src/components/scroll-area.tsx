'use client';
import { ScrollArea as P } from 'radix-ui';
import {useEffect,useLayoutEffect,useRef,useState,type ComponentProps} from 'react';
import {FrostSurface,useFrost} from './frost';
interface ScrollAreaProps extends ComponentProps<typeof P.Root> {
 orientation?: 'vertical' | 'horizontal' | 'both';
 viewportProps?: ComponentProps<typeof P.Viewport>;
}

export function ScrollArea({children,className='',orientation='both',viewportProps,...props}:ScrollAreaProps){
 const {className:viewportClassName='',...viewport}=viewportProps ?? {};
 return (
  <P.Root className={`av-scroll-area ${className}`} {...props}>
   <P.Viewport {...viewport} className={`av-scroll-viewport ${viewportClassName}`}>{children}</P.Viewport>
   {orientation!=='horizontal' && <P.Scrollbar orientation="vertical" className="av-scrollbar">
    <P.Thumb asChild><FrostSurface className="av-scroll-thumb" material="clear"/></P.Thumb>
   </P.Scrollbar>}
   {orientation!=='vertical' && <P.Scrollbar orientation="horizontal" className="av-scrollbar">
    <P.Thumb asChild><FrostSurface className="av-scroll-thumb" material="clear"/></P.Thumb>
   </P.Scrollbar>}
   {orientation==='both' && <P.Corner/>}
  </P.Root>
 );
}

/** Optional page-level scrollbar. Native page scrolling, keys and touch scrolling remain intact. */
export function DocumentScrollbar({controls='page-content',label='Page scroll'}:{controls?:string;label?:string}){
 const track=useRef<HTMLDivElement>(null),thumb=useRef<HTMLDivElement>(null),drag=useRef<{pointer:number;start:number;top:number}|null>(null),engine=useFrost();
 const[state,setState]=useState({top:0,height:48,travel:0,maximum:0,value:0});
 const latest=useRef(state);latest.current=state;
 useLayoutEffect(()=>{document.documentElement.dataset.frostScrollbar='true';return()=>{delete document.documentElement.dataset.frostScrollbar}},[]);
 useEffect(()=>{
  let frame=0;const measure=()=>{frame=0;const viewport=innerHeight,maximum=Math.max(0,document.documentElement.scrollHeight-viewport),length=track.current?.clientHeight||0,height=Math.min(length,Math.max(48,length*viewport/Math.max(viewport,document.documentElement.scrollHeight))),travel=Math.max(0,length-height);setState({top:maximum?scrollY/maximum*travel:0,height,travel,maximum,value:maximum?Math.round(scrollY/maximum*100):0})};
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure)};schedule();const observer=new ResizeObserver(schedule);observer.observe(document.body);observer.observe(document.documentElement);window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);window.visualViewport?.addEventListener('resize',schedule);
  return()=>{if(frame)cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('resize',schedule)};
 },[]);
 const scroll=(top:number)=>window.scrollTo({top:Math.max(0,Math.min(latest.current.maximum,top)),behavior:'instant'});
 const release=(event:React.PointerEvent<HTMLDivElement>)=>{drag.current=null;if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId)};
 return <div ref={track} className="frost-document-scrollbar" data-scrollable={state.maximum>0} aria-hidden={state.maximum<=0||undefined} onPointerDown={event=>{if(event.target!==event.currentTarget)return;const box=event.currentTarget.getBoundingClientRect();scroll((event.clientY-box.top-state.height/2)/Math.max(1,state.travel)*state.maximum)}}>
  <FrostSurface ref={thumb} material="clear" className="frost-document-scroll-thumb" role="scrollbar" aria-label={label} aria-controls={controls} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.value} aria-valuetext={`${state.value}% scrolled`} tabIndex={state.maximum>0?0:-1} style={{height:state.height,top:state.top}} onPointerDown={event=>{event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);drag.current={pointer:event.pointerId,start:event.clientY,top:scrollY}}} onPointerMove={event=>{const active=drag.current;if(!active||active.pointer!==event.pointerId)return;scroll(active.top+(event.clientY-active.start)/Math.max(1,latest.current.travel)*latest.current.maximum)}} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={()=>{drag.current=null}} onKeyDown={event=>{const next:Record<string,number>={ArrowDown:scrollY+40,ArrowUp:scrollY-40,PageDown:scrollY+innerHeight*.85,PageUp:scrollY-innerHeight*.85,Home:0,End:state.maximum};if(event.key in next){event.preventDefault();scroll(next[event.key]);if(thumb.current)engine?.excite(thumb.current,.2)}}}/>
 </div>;
}
