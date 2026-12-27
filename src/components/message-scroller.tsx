'use client';
import { useRef, useEffect, type HTMLAttributes } from 'react';
import { ScrollArea } from './scroll-area';

export function MessageScroller({children,className='',onScroll,...props}:HTMLAttributes<HTMLDivElement>){
 const ref=useRef<HTMLDivElement>(null);
 const pinned=useRef(true);
 useEffect(()=>{
  const viewport=ref.current;
  if(viewport&&pinned.current)viewport.scrollTop=viewport.scrollHeight;
 },[children]);
 return (
  <ScrollArea orientation="vertical" type="auto" viewportProps={{
   role:'log',
   'aria-live':'polite',
   tabIndex:0,
   ...props,
   ref,
   className:`av-message-scroller ${className}`,
   onScroll:event=>{
    const viewport=event.currentTarget;
    pinned.current=viewport.scrollHeight-viewport.scrollTop-viewport.clientHeight<48;
    onScroll?.(event);
   }
  }}>
   <div className="av-message-scroller-content">{children}</div>
  </ScrollArea>
 );
}
