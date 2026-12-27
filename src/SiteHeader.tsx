import {FrostSurface} from './components/frost';
import {useSiteLocation} from './navigation';
import {useEffect,useState} from 'react';
import {ArrowUpRight,Menu,Moon,Sun,X} from 'lucide-react';
import {Button} from './components/button';
import {Popover,PopoverContent,PopoverTrigger} from './components/popover';

const links=[['/components/','Components'],['/docs/','Documentation'],['/playground/','Playground'],['/examples/dashboard/','Examples']];
export function SiteHeader({dark,onThemeChange}:{dark:boolean;onThemeChange:()=>void}){
 const [open,setOpen]=useState(false);const route=useSiteLocation();useEffect(()=>setOpen(false),[route]);
 useEffect(()=>{const desktop=matchMedia('(min-width:901px)');const close=()=>{if(desktop.matches)setOpen(false)};desktop.addEventListener('change',close);return()=>desktop.removeEventListener('change',close)},[]);
 const navigation=()=>links.map(([href,label])=><Button asChild variant="ghost" key={href}><a href={href} onClick={()=>setOpen(false)} aria-current={location.pathname.startsWith(href.replace(/\/$/,''))?'page':undefined}>{label}<ArrowUpRight size={15} aria-hidden="true"/></a></Button>);
 return <FrostSurface asChild><header className="site-header">
  <a className="site-brand" href="/" aria-label="Frost by Avyntora home"><span className="frost-surface brand-glass" aria-hidden="true">a</span><span>frost<small>by avyntora</small></span></a>
  <nav className="site-nav" aria-label="Main navigation">{navigation()}</nav>
  <div className="site-header-actions">
   <Button variant="ghost" size="icon" onClick={onThemeChange} aria-label={dark?'Switch to light theme':'Switch to dark theme'}>{dark?<Sun size={18}/>:<Moon size={18}/>}</Button>
   <a className="header-start" href="/docs/installation/">Get started<ArrowUpRight size={14}/></a>
   <Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><Button variant="ghost" size="icon" className="mobile-menu" aria-label="Toggle navigation">{open?<X size={20}/>:<Menu size={20}/>}</Button></PopoverTrigger><PopoverContent className="mobile-site-navigation" aria-label="Site navigation" align="end" sideOffset={16}><nav aria-label="Mobile navigation">{navigation()}</nav></PopoverContent></Popover>
  </div>
 </header></FrostSurface>;
}
