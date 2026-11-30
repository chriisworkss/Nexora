import {useEffect,useState,type FormEvent,type ReactNode} from 'react';
import {Link} from 'react-router-dom';
import {Moon,Search,Sun} from 'lucide-react';
import {useStore} from '../state/store';
import {Brand} from '../ui/Shell';
import {Field} from '../ui/Commerce';
import type {RetailSnapshot} from './models';
import {roles} from './models';
import {useRetailSession} from './session';
import {retailStorageUnavailable} from './repository';

export const formValues=(event:FormEvent<HTMLFormElement>)=>{event.preventDefault();return Object.fromEntries(new FormData(event.currentTarget))};
export const asMinor=(value:FormDataEntryValue|number|string|undefined)=>Math.round(Number(value)*100);
export const fmtDate=(value:string)=>new Date(value).toLocaleString('en-PH',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short'});
export const isoDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila'}).format(new Date());
export function useCommand(){
  const [pending,setPending]=useState(false);
  const [message,setMessage]=useState('');
  const [failed,setFailed]=useState(false);
  async function run<T>(operation:()=>Promise<T>,success:string,after?:(value:T)=>void){
    setPending(true);setMessage('');setFailed(false);
    try{const result=await operation();after?.(result);setMessage(success)}
    catch(e){setFailed(true);setMessage((e as Error).message)}
    finally{setPending(false)}
  }
  return {run,pending,feedback:message&&<p className={failed?'error':'retail-success'} role={failed?'alert':'status'}>{message}</p>};
}
export function RetailHeader({pos=false}:{pos?:boolean}){
  const theme=useStore(s=>s.data.theme);
  const data=useStore(s=>s.data);
  const change=useStore(s=>s.change);
  const {branchId,role,select}=useRetailSession();
  const [query,setQuery]=useState('');
  const results=query.trim()?data.products.filter(p=>(p.name+' '+p.sku).toLowerCase().includes(query.toLowerCase())).slice(0,4):[];
  useEffect(()=>{document.documentElement.dataset.theme=theme},[theme]);
  return <header className="admin-top retail-top"><div className="container retail-header">
    <Brand/><span className="retail-wordmark">{pos?'Point of sale':'Retail Suite'}</span>
    <div className="retail-global"><Search size={16}/><input type="search" aria-label="Find in catalog" placeholder="Find in catalog" value={query} onBlur={e=>{if(!e.currentTarget.parentElement?.contains(e.relatedTarget))setQuery('')}} onChange={e=>setQuery(e.target.value)}/>
    {!!results.length&&<div className="suggestions">{results.map(p=><Link onClick={()=>setQuery('')} key={p.id} to={'/product/'+p.slug}>{p.name}</Link>)}</div>}</div>
    <select aria-label="Active branch" value={branchId} onChange={e=>{const branchId=e.target.value;const actor=data.retail.employees.find(e=>e.active&&e.branchId===branchId&&e.role===role);select({branchId,...(actor?{actorId:actor.id}:{})})}}>{data.retail.branches.filter(b=>b.active).map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select>
    <select aria-label="Demonstration role" value={role} onChange={e=>{const role=e.target.value as typeof roles[number];const actor=data.retail.employees.find(e=>e.active&&e.role===role&&e.branchId===branchId)??data.retail.employees.find(e=>e.active&&e.role===role);select({role,...(actor?{actorId:actor.id}:{})})}}>{roles.map(r=><option key={r}>{r}</option>)}</select>
    <div className="retail-header-actions"><Link className="btn secondary" to={pos?'/admin':'/pos'}>{pos?'Management':'POS'}</Link><button className="icon-btn border-icon" aria-label={theme==='dark'?'Use light mode':'Use dark mode'} onClick={()=>void change(d=>({...d,theme:d.theme==='dark'?'light':'dark'}))}>{theme==='dark'?<Sun size={17}/>:<Moon size={17}/>}</button></div>
    {retailStorageUnavailable()&&<p className="notice retail-storage" role="status">IndexedDB is unavailable. Changes are held in memory until this page closes.</p>}
  </div></header>
}
export function RetailTable({headers,children,label,empty=false}:{headers:string[];children:ReactNode;label:string;empty?:boolean}){
  return <div className="panel table-wrap"><table><caption className="sr-only">{label}</caption><thead><tr>{headers.map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead><tbody>{empty?<tr><td colSpan={headers.length}>No records match this view.</td></tr>:children}</tbody></table></div>
}
export function VariantSelect({data,name='variant',allowed,required=true,initial}:{data:RetailSnapshot;name?:string;allowed?:string[];required?:boolean;initial?:string}){
  return <Field label="Product variant"><select name={name} required={required} defaultValue={initial??''}><option value="">Choose a variant</option>
    {data.products.map(p=>{
      const variants=p.variants.filter(v=>!allowed||allowed.includes(v.id));
      return variants.length>0&&<optgroup key={p.id} label={p.name}>{variants.map(v=><option key={v.id} value={v.id}>{p.name} · {v.name} · {v.sku}</option>)}</optgroup>;
    })}
  </select></Field>
}
export function displayVariant(data:RetailSnapshot,id:string){
  for(const p of data.products){const v=p.variants.find(v=>v.id===id);if(v)return p.name+' · '+v.name}
  return id;
}
export function saveFile(name:string,content:string,type:string){
  const url=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
