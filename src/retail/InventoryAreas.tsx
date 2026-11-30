import {useState} from 'react';
import {Field} from '../ui/Commerce';
import {commit,useStore} from '../state/store';
import {money} from '../domain/commerce';
import {inventoryRepo} from '../services/mock';
import {adjust,available,inventoryAt} from './inventory';
import {advanceTransfer,createTransfer,incoming,transferNext} from './operations';
import type {RetailSnapshot,TransferStatus} from './models';
import {movementTypes} from './models';
import {actorContext} from './seed';
import {referenceOf} from './sales';
import {useRetailSession} from './session';
import {displayVariant,fmtDate,formValues,RetailTable,useCommand,VariantSelect} from './ui';

export function Inventory({search}:{search:string}){
  const data=useStore(s=>s.data);
  const {branchId}=useRetailSession();
  const [filter,setFilter]=useState('all');
  const command=useCommand();
  const rows=data.products.filter(p=>(p.name+' '+p.sku+' '+p.variants.map(v=>v.sku+' '+v.barcode).join(' ')).toLowerCase().includes(search.toLowerCase())).flatMap(p=>p.variants.map(v=>({p,v,b:inventoryAt(data,branchId,v.id)}))).filter(({b})=>
    filter==='all'||!!b&&(filter==='low'?available(b)>0&&available(b)<=b.reorder:available(b)===0));
  const value=rows.reduce((sum,{b})=>sum+(b?b.onHand*b.cost:0),0);
  return <><div className="spread"><p className="muted">{rows.length} variant balances · Sellable stock value {money(value)}</p><select className="retail-select" aria-label="Inventory stock status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All stock levels</option><option value="low">Low stock</option><option value="out">Out of stock</option></select></div>
    {command.feedback}
    <RetailTable headers={['Product / variant','SKU / barcode','On hand','Available','Reserved','Incoming','Damaged','Reorder','Cost','Set available']} label="Variant inventory" empty={!rows.length}>{rows.map(({p,v,b})=>{
      const quantity=available(b);
      return <tr key={v.id}><td>{p.name}<br/>{v.name}</td><td>{v.sku}<br/><small className="barcode-text">{v.barcode}</small></td><td>{b?.onHand??0}</td><td><span className={'retail-status '+(!quantity?'critical':quantity<=(b?.reorder??0)?'warn':'good')}>{quantity}</span></td><td>{b?.reserved??0}</td><td>{incoming(data,branchId,v.id)}</td><td>{b?.damaged??0}</td><td>{b?.reorder??0}</td><td>{money(b?.cost??0)}</td><td><form className="inline-form" onSubmit={e=>{const f=formValues(e);void command.run(()=>inventoryRepo.set(p.id,v.id,Number(f.count)),'Inventory updated')}}><input key={branchId+quantity} type="number" name="count" min="0" max="100000" required defaultValue={quantity} aria-label={p.name+' '+v.name+' stock'}/><button className="btn secondary" disabled={command.pending} aria-label={'Save '+p.name+' '+v.name+' stock'}>Save</button></form></td></tr>;
    })}</RetailTable></>;
}
export function Movements(){
  const data=useStore(s=>s.data),{branchId}=useRetailSession();
  const [type,setType]=useState('');
  const [query,setQuery]=useState('');
  const [page,setPage]=useState(0);
  const rows=data.retail.movements.filter(m=>m.branchId===branchId&&(!type||type===m.type)&&(m.reference+' '+displayVariant(data,m.variantId)).toLowerCase().includes(query.toLowerCase())).reverse();
  return <><div className="retail-toolbar"><input type="search" aria-label="Search movements" placeholder="Search item or reference" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/><select aria-label="Movement type filter" value={type} onChange={e=>{setType(e.target.value);setPage(0)}}><option value="">All movement types</option>{movementTypes.map(t=><option key={t}>{t}</option>)}</select></div>
    <RetailTable headers={['When','Variant','Type','Quantity','On hand','Reserved','Damaged','Reference','Reason','Actor']} label="Append-only stock movements" empty={!rows.length}>{rows.slice(page*20,page*20+20).map(m=><tr key={m.id}><td>{fmtDate(m.at)}</td><td>{displayVariant(data,m.variantId)}</td><td>{m.type}</td><td>{m.quantity}</td><td>{m.previous} → {m.balance}</td><td>{m.reservedBefore} → {m.reservedAfter}</td><td>{m.damagedBefore} → {m.damagedAfter}</td><td>{m.reference}</td><td>{m.reason}</td><td>{data.retail.employees.find(e=>e.id===m.actor)?.name??'Demo system'}</td></tr>)}</RetailTable>
    <div className="retail-pager"><button className="btn secondary" disabled={page===0} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page+1} of {Math.max(1,Math.ceil(rows.length/20))}</span><button className="btn secondary" disabled={(page+1)*20>=rows.length} onClick={()=>setPage(page+1)}>Next</button></div></>;
}
export function Adjustments(){
  const data=useStore(s=>s.data),{branchId,actorId}=useRetailSession();
  const [type,setType]=useState('Stock adjustment');
  const command=useCommand();
  const countType=type==='Cycle count'?'Cycle':type==='Physical count'?'Physical':undefined;
  const counts=data.retail.counts.filter(c=>c.branchId===branchId).slice().reverse();
  return <><form className="panel form-panel" onSubmit={e=>{const f=formValues(e);void command.run(()=>commit(d=>adjust(d,actorContext(actorId),{branchId,variantId:String(f.variant),delta:Number(f.qty),type:countType?'Stock adjustment':type as 'Stock adjustment'|'Damaged inventory'|'Supplier return',reason:String(f.reason),countType,reorder:f.reorder?Number(f.reorder):undefined})),'Inventory operation posted')}}>
    <h2>Post an inventory operation</h2><VariantSelect data={data}/>
    <Field label="Operation"><select value={type} onChange={e=>setType(e.target.value)}>{['Stock adjustment','Damaged inventory','Supplier return','Cycle count','Physical count'].map(t=><option key={t}>{t}</option>)}</select></Field>
    <div className="field-pair full"><Field label={countType?'Counted sellable units':'Signed quantity change'}><input name="qty" type="number" required min={countType?0:-100000} max={100000}/></Field><Field label="New reorder level (optional)"><input name="reorder" type="number" min="0" max="100000"/></Field></div>
    <Field label="Reason"><input name="reason" minLength={3} maxLength={160} required/></Field><p className="muted">{countType?'The count reconciles on-hand sellable units and records the discrepancy.':'Use a negative quantity for damage or a supplier return.'}</p><button disabled={command.pending} className="btn">Post operation</button>{command.feedback}
  </form><h2 className="retail-subheading">Count discrepancies</h2>
  <RetailTable headers={['Reference','Date','Variant','Count type','Expected','Counted','Discrepancy']} label="Physical and cycle counts" empty={!counts.length}>{counts.map(c=><tr key={c.id}><td>{c.reference}</td><td>{fmtDate(c.at)}</td><td>{displayVariant(data,c.variantId)}</td><td>{c.type}</td><td>{c.expected}</td><td>{c.counted}</td><td>{c.counted-c.expected}</td></tr>)}</RetailTable></>;
}
export function Transfers(){
  const data=useStore(s=>s.data),{branchId,actorId}=useRetailSession();
  const command=useCommand();
  const [from,setFrom]=useState(branchId);
  const [lines,setLines]=useState<{variantId:string;quantity:number;cost:number}[]>([]);
  const [error,setError]=useState('');
  const rows=data.retail.transfers.filter(t=>t.from===branchId||t.to===branchId);
  const name=(id:string)=>data.retail.branches.find(b=>b.id===id)?.name;
  function addLine(e:React.FormEvent<HTMLFormElement>){
    const form=e.currentTarget;
    const f=formValues(e),variantId=String(f.variant),quantity=Number(f.qty);
    if(lines.some(l=>l.variantId===variantId)){setError('This variant is already in the transfer.');return}
    setLines([...lines,{variantId,quantity,cost:0}]);setError('');form.reset();
  }
  return <><div className="panel form-panel"><h2>Draft branch transfer</h2><p className="muted">Stock leaves the source when dispatched and enters the destination when received.</p>
    <form onSubmit={addLine}><VariantSelect data={data}/><Field label="Transfer quantity"><input name="qty" type="number" min="1" max="100000" required/></Field><button className="btn secondary">Add transfer item</button></form>
    <DraftLines data={data} lines={lines} remove={id=>setLines(lines.filter(l=>l.variantId!==id))}/>
    <form onSubmit={e=>{const f=formValues(e);void command.run(()=>commit(d=>createTransfer(d,actorContext(actorId),{id:crypto.randomUUID(),from,to:String(f.to),note:String(f.note),status:'Draft',createdAt:new Date().toISOString(),lines})),'Transfer draft created',()=>setLines([]))}}>
      <div className="field-pair full"><Field label="Origin"><select value={from} onChange={e=>setFrom(e.target.value)}>{data.retail.branches.filter(b=>b.active).map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select></Field>
      <Field label="Destination"><select name="to" required defaultValue=""><option value="">Select destination</option>{data.retail.branches.filter(b=>b.active&&b.id!==from).map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select></Field></div>
      <Field label="Transfer notes"><input name="note" maxLength={200}/></Field><button className="btn" disabled={command.pending||!lines.length}>Create transfer draft</button>
    </form>{error&&<p className="error" role="alert">{error}</p>}</div>
    {command.feedback}
    <RetailTable headers={['Reference','Route','Items','Created','Status','Next step']} label="Stock transfers" empty={!rows.length}>{rows.map(t=><tr key={t.id}><td>{referenceOf('TR',t.id)}</td><td>{name(t.from)} → {name(t.to)}</td><td>{t.lines.map(l=><div key={l.variantId}>{displayVariant(data,l.variantId)} × {l.quantity}</div>)}</td><td>{fmtDate(t.createdAt)}</td><td>{t.status}</td><td>{transferNext(t).length>0&&<select aria-label={'Transfer status '+referenceOf('TR',t.id)} value={t.status} disabled={command.pending} onChange={e=>{const next=e.target.value as TransferStatus;void command.run(()=>commit(d=>advanceTransfer(d,actorContext(actorId),t.id,next)),'Transfer updated')}}><option>{t.status}</option>{transferNext(t).map(s=><option key={s}>{s}</option>)}</select>}</td></tr>)}</RetailTable>
  </>;
}
export function DraftLines({data,lines,remove}:{data:RetailSnapshot;lines:{variantId:string;quantity:number;cost:number}[];remove:(id:string)=>void}){
  return !!lines.length&&<ul className="draft-lines">{lines.map(l=><li className="spread" key={l.variantId}><span>{displayVariant(data,l.variantId)} × {l.quantity}{l.cost?' · '+money(l.cost):''}</span><button className="text-link" onClick={()=>remove(l.variantId)}>Remove</button></li>)}</ul>;
}
