'use client';
import { useEffect,useRef,useState } from 'react';
import { Check, Copy } from 'lucide-react';
import {Button} from './button';
import {FrostSurface} from './frost';
export function CodeBlock({code,language='tsx',title,onCopyError,copyLabel='Copy code',className='',preClassName=''}:{code:string;language?:string;title?:string;onCopyError?:()=>void;copyLabel?:string;className?:string;preClassName?:string}){
 const[copied,setCopied]=useState(false),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 return <FrostSurface className={`av-code-block ${className}`}><div className="av-code-header"><span>{title||language}</span><Button variant="ghost" size="icon" aria-label={copied?'Copied':copyLabel} onClick={async()=>{try{await navigator.clipboard.writeText(code);setCopied(true);clearTimeout(timer.current);timer.current=setTimeout(()=>setCopied(false),1600)}catch{onCopyError?.()}}}>{copied?<Check size={14}/>:<Copy size={14}/>}</Button></div><pre className={preClassName} tabIndex={0}><code>{code}</code></pre></FrostSurface>;
}
