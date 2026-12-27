import {FrostSurface} from './components/frost';
import {ChevronDown} from 'lucide-react';
import {Button} from './components/button';
import {Popover,PopoverClose,PopoverContent,PopoverTrigger} from './components/popover';
import {guides} from './docs-content';

export function GuideNavigation({slug}:{slug:string}){
 const current=guides.find(g=>g.slug===slug);
 const links=(close=false)=>guides.map(item=>{const link=<a key={item.slug} href={`/docs/${item.slug}/`} aria-current={slug===item.slug?'page':undefined}>{item.title}</a>;return close?<PopoverClose asChild key={item.slug}>{link}</PopoverClose>:link});
 return <FrostSurface asChild><aside className="docs-sidebar">
  <div className="mobile-guide-navigation"><Popover><PopoverTrigger asChild><Button variant="secondary" className="guide-picker" aria-label="Guide navigation"><span><small>Documentation</small>{current?.title||'Choose a guide'}</span><ChevronDown size={17}/></Button></PopoverTrigger><PopoverContent className="guide-picker-menu" align="start" aria-label="Documentation guides"><nav aria-label="Mobile documentation">{links(true)}</nav></PopoverContent></Popover></div>
  <a className="sidebar-back" href="/docs/">← Documentation</a><span>Build with Frost</span><nav className="desktop-guide-navigation" aria-label="Documentation">{links()}</nav><a className="sidebar-bottom" href="/components/">Component reference</a>
 </aside></FrostSurface>;
}
