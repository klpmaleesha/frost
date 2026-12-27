import {useEffect,useRef,useState,type RefObject} from 'react';
import {Search,ChevronDown,ChevronRight} from 'lucide-react';
import {Button} from './components/button';
import {Input} from './components/input';
import {Popover,PopoverContent,PopoverTrigger} from './components/popover';

interface Item {slug:string;name:string;category:string}
export function ComponentPicker({items,selected,open,onOpenChange,inputRef}:{items:Item[];selected:string;open:boolean;onOpenChange:(open:boolean)=>void;inputRef:RefObject<HTMLInputElement|null>}){
 const trigger=useRef<HTMLButtonElement>(null);const[query,setQuery]=useState('');const current=items.find(item=>item.slug===selected);
 useEffect(()=>{if(!open)setQuery('')},[open]);
 const filtered=items.filter(item=>`${item.name} ${item.category}`.toLowerCase().includes(query.trim().toLowerCase()));
 const groups=['Inputs','Forms','Navigation','Overlays','Feedback','Display & layout','Engine'];
 return <div className="component-picker"><Popover open={open} onOpenChange={next=>{onOpenChange(next);if(!next)setQuery('')}}><PopoverTrigger asChild><Button ref={trigger} variant="secondary" className="component-picker-trigger" aria-label="Browse components"><span><small>Component reference</small><strong>{current?.name||'Choose a component'}</strong></span><ChevronDown size={18}/></Button></PopoverTrigger><PopoverContent className="component-picker-menu" align="start" sideOffset={8} aria-label="Browse component reference" onCloseAutoFocus={event=>{event.preventDefault();trigger.current?.focus()}}>
  <Input ref={inputRef} type="search" label="Find a component" placeholder="Search by name or category…" value={query} onChange={event=>setQuery(event.target.value)} leading={<Search size={16}/>} onKeyDown={event=>{if(event.key==='ArrowDown'){event.preventDefault();event.currentTarget.closest('.component-picker-menu')?.querySelector<HTMLAnchorElement>('nav a')?.focus()}}}/>
  <nav aria-label="Component picker">{groups.map(group=>{const matches=filtered.filter(item=>item.category===group);return matches.length?<div className="component-picker-group" key={group}><h3>{group}</h3>{matches.map(item=><a href={`/components/${item.slug}/`} onClick={()=>onOpenChange(false)} key={item.slug} aria-current={item.slug===selected?'page':undefined}>{item.name}<ChevronRight size={14} aria-hidden="true"/></a>)}</div>:null})}{!filtered.length&&<p className="picker-empty" role="status">No components match “{query}”.</p>}</nav>
 </PopoverContent></Popover></div>;
}
