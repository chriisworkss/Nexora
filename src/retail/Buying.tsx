import {useState} from 'react';
import {Printer} from 'lucide-react';
import {z} from 'zod';
import {commit,useStore} from '../state/store';
import {money} from '../domain/commerce';
import {Dialog,Field} from '../ui/Commerce';
import {audit,check,integer} from './inventory';
import {DraftLines} from './InventoryAreas';
import type {Purchase,PurchaseStatus,Supplier} from './models';
import {advancePurchase,createPurchase,purchaseNext,purchaseTotal,receivePurchase} from './operations';
import {referenceOf} from './sales';
import {actorContext} from './seed';
import {useRetailSession} from './session';
import {csv} from './export';
import {asMinor,displayVariant,fmtDate,formValues,isoDay,RetailTable,saveFile,useCommand,VariantSelect} from './ui';

const supplierForm=z.object({name:z.string().trim().min(2).max(100),contact:z.string().trim().min(2).max(80),email:z.email(),phone:z.string().trim().max(80),notes:z.string().trim().max(300),leadDays:z.coerce.number().int().min(0).max(365),active:z.boolean()});
export function Suppliers(){
  const data=useStore(s=>s.data),{actorId}=useRetailSession();
  const command=useCommand();
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState('');
  const [edit,setEdit]=useState('');
  const [profile,setProfile]=useState('');
  const selected=data.retail.suppliers.find(s=>s.id===edit);
  const shown=data.retail.suppliers.find(s=>s.id===profile);
  const rows=data.retail.suppliers.filter(s=>(s.name+' '+s.contact+' '+s.email).toLowerCase().includes(query.toLowerCase())&&(!filter||s.active===(filter==='active')));
  const purchaseCount=(s:Supplier)=>data.retail.purchases.filter(p=>p.supplierId===s.id);
  return <div className="retail-stack">
    <div className="retail-toolbar"><input type="search" aria-label="Search suppliers" placeholder="Find supplier or contact" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Supplier status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Any status</option><option value="active">Active</option><option value="inactive">Inactive</option></select><button className="btn" onClick={()=>setEdit('new')}>Add supplier</button><button className="btn secondary" onClick={()=>saveFile('nexora-suppliers.csv',csv([['Supplier','Contact','Email','Sample phone','Lead days','Active','Notes'],...rows.map(s=>[s.name,s.contact,s.email,s.phone,s.leadDays,s.active?'Yes':'No',s.notes])]),'text/csv;charset=utf-8')}>Export suppliers</button></div>
    {command.feedback}
    <RetailTable headers={['Supplier','Sample contact','Lead time','Catalog','Outstanding','Status','Action']} label="Suppliers" empty={!rows.length}>{rows.map(s=><tr key={s.id}><td><button className="text-link" onClick={()=>setProfile(s.id)}>{s.name}</button></td><td>{s.contact}<br/>{s.email}</td><td>{s.leadDays} days</td><td>{s.products.length} variants</td><td>{purchaseCount(s).filter(p=>p.status!=='Cancelled'&&p.status!=='Received').length}</td><td>{s.active?'Active':'Inactive'}</td><td><button className="text-link" onClick={()=>setEdit(s.id)}>Edit {s.name}</button></td></tr>)}</RetailTable>
    {edit&&<Dialog label="Supplier editor" onClose={()=>setEdit('')}><h2>{selected?'Edit supplier':'Add supplier'}</h2><form className="form-panel editor" onSubmit={e=>{
      const f=formValues(e);void command.run(()=>commit(d=>{
        const parsed=supplierForm.parse({...f,active:f.active==='on'});
        check(!d.retail.suppliers.some(s=>s.name.toLowerCase()===parsed.name.toLowerCase()&&s.id!==selected?.id),'A supplier already uses this name.');
        const next:Supplier={...parsed,id:selected?.id??crypto.randomUUID(),products:selected?.products??[]};
        d.retail.suppliers=[...d.retail.suppliers.filter(s=>s.id!==next.id),next];audit(d,actorContext(actorId),'Supplier saved','Supplier',next.id,selected,next);
      }),'Supplier saved',()=>setEdit(''));
    }}>
      <Field label="Supplier name"><input name="name" defaultValue={selected?.name} required/></Field><Field label="Sample contact"><input name="contact" defaultValue={selected?.contact} required/></Field>
      <div className="field-pair"><Field label="Sample email"><input name="email" type="email" defaultValue={selected?.email} placeholder="supplier@example.com" required/></Field><Field label="Sample phone"><input name="phone" defaultValue={selected?.phone}/></Field></div>
      <Field label="Lead time in days"><input type="number" name="leadDays" min="0" max="365" defaultValue={selected?.leadDays??3} required/></Field><Field label="Supplier notes"><textarea name="notes" defaultValue={selected?.notes} maxLength={300}/></Field>
      <label className="checkline"><input type="checkbox" name="active" defaultChecked={selected?.active??true}/> Active supplier</label>{command.feedback}<button className="btn" disabled={command.pending}>Save supplier</button>
    </form></Dialog>}
    {shown&&<section className="panel form-panel"><div className="spread full"><h2>{shown.name}</h2><button className="text-link" onClick={()=>setProfile('')}>Close profile</button></div>
      <p>{shown.contact} · {shown.email} · {shown.phone}</p><p>{shown.notes}</p><p>{shown.leadDays} day quoted lead time · {purchaseCount(shown).filter(p=>p.status==='Received').length} completed purchase orders</p>
      <h3>Supplier catalog and costs</h3>
      <form onSubmit={e=>{const f=formValues(e);void command.run(()=>commit(d=>{
        const supplier=d.retail.suppliers.find(s=>s.id===shown.id)!;
        const variantId=String(f.variant),cost=asMinor(f.cost);
        check(integer(cost,1,99999900),'Enter a positive supplier unit cost.');
        supplier.products=[...supplier.products.filter(p=>p.variantId!==variantId),{variantId,cost}];
        audit(d,actorContext(actorId),'Supplier catalog edited','Supplier',supplier.id);
      }),'Supplier catalog updated')}}><VariantSelect data={data}/><Field label="Supplier unit cost (PHP)"><input type="number" min=".01" step=".01" name="cost" required/></Field><button className="btn secondary" disabled={command.pending}>Save supplier product</button></form>
      <div className="supplier-scroll full"><RetailTable headers={['Variant','Unit cost']} label="Supplier catalog" empty={!shown.products.length}>{shown.products.map(p=><tr key={p.variantId}><td>{displayVariant(data,p.variantId)}</td><td>{money(p.cost)}</td></tr>)}</RetailTable></div>
      <h3>Purchase history</h3><RetailTable headers={['Reference','Expected','Actual final receipt','Status','Cost']} label="Supplier purchase history" empty={!purchaseCount(shown).length}>{purchaseCount(shown).map(p=><tr key={p.id}><td>{referenceOf('PO',p.id)}</td><td>{p.expected}</td><td>{p.status==='Received'&&p.receipts.at(-1)?fmtDate(p.receipts.at(-1)!.at):'—'}</td><td>{p.status}</td><td>{money(purchaseTotal(p))}</td></tr>)}</RetailTable>
    </section>}
  </div>;
}
export function Purchases(){
  const data=useStore(s=>s.data),{branchId,actorId}=useRetailSession();
  const command=useCommand();
  const [supplierId,setSupplierId]=useState('');
  const [variant,setVariant]=useState('');
  const [lines,setLines]=useState<{variantId:string;quantity:number;cost:number}[]>([]);
  const [details,setDetails]=useState('');
  const [all,setAll]=useState(false);
  const [error,setError]=useState('');
  const supplier=data.retail.suppliers.find(s=>s.id===supplierId);
  const opened=data.retail.purchases.find(p=>p.id===details);
  const rows=data.retail.purchases.filter(p=>all||p.branchId===branchId);
  function addLine(e:React.FormEvent<HTMLFormElement>){
    const f=formValues(e);const id=String(f.variant);
    if(lines.some(l=>l.variantId===id)){setError('This variant is already on the purchase.');return}
    setLines([...lines,{variantId:id,quantity:Number(f.qty),cost:asMinor(f.cost)}]);setError('');setVariant('');e.currentTarget.reset();
  }
  return <><section className="panel form-panel"><h2>Draft purchase order</h2>
    <Field label="Supplier"><select value={supplierId} onChange={e=>{setSupplierId(e.target.value);setLines([]);setVariant('')}}><option value="">Select active supplier</option>{data.retail.suppliers.filter(s=>s.active).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
    {supplier&&<form onSubmit={addLine}><Field label="Supplier product variant"><select name="variant" required value={variant} onChange={e=>setVariant(e.target.value)}><option value="">Select a supplier product</option>{supplier.products.map(s=><option key={s.variantId} value={s.variantId}>{displayVariant(data,s.variantId)}</option>)}</select></Field>
    <div className="field-pair full"><Field label="Purchase quantity"><input name="qty" type="number" min="1" max="10000" required/></Field><Field label="Purchase unit cost (PHP)"><input key={variant} name="cost" type="number" step=".01" min=".01" defaultValue={(supplier.products.find(p=>p.variantId===variant)?.cost??0)/100||''} required/></Field></div><button className="btn secondary">Add purchase item</button></form>}
    <DraftLines data={data} lines={lines} remove={id=>setLines(lines.filter(l=>l.variantId!==id))}/>
    <form onSubmit={e=>{const f=formValues(e);void command.run(()=>commit(d=>{
      const id=crypto.randomUUID();createPurchase(d,actorContext(actorId),{id,supplierId,branchId:String(f.branch),status:'Draft',createdAt:new Date().toISOString(),expected:String(f.expected),discount:asMinor(f.discount),expenses:asMinor(f.expenses),lines:lines.map(l=>({variantId:l.variantId,ordered:l.quantity,received:0,cost:l.cost})),receipts:[]});return id;
    }),'Purchase draft created',id=>{setLines([]);setDetails(id)})}}>
      <div className="field-pair full"><Field label="Receiving destination"><select name="branch" defaultValue={branchId}>{data.retail.branches.filter(b=>b.active).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></Field><Field label="Expected delivery"><input name="expected" type="date" defaultValue={isoDay()} required/></Field></div>
      <div className="field-pair full"><Field label="Purchase discount (PHP)"><input name="discount" type="number" step=".01" min="0" defaultValue="0" required/></Field><Field label="Additional expenses (PHP)"><input name="expenses" type="number" step=".01" min="0" defaultValue="0" required/></Field></div><button className="btn" disabled={!supplier||!lines.length||command.pending}>Create purchase draft</button>
    </form>{error&&<p className="error" role="alert">{error}</p>}</section>
    {command.feedback}
    <label className="checkline"><input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/> All receiving locations</label>
    <RetailTable headers={['Reference','Supplier','Destination','Expected','Status','Total','Action']} label="Purchase orders" empty={!rows.length}>{rows.map(p=><tr key={p.id}><td>{referenceOf('PO',p.id)}</td><td>{data.retail.suppliers.find(s=>s.id===p.supplierId)?.name}</td><td>{data.retail.branches.find(b=>b.id===p.branchId)?.name}</td><td>{p.expected}</td><td>{p.status}</td><td>{money(purchaseTotal(p))}</td><td><button className="text-link" onClick={()=>setDetails(p.id)}>View {referenceOf('PO',p.id)}</button></td></tr>)}</RetailTable>
    {opened&&<PurchaseDetail key={opened.id} purchase={opened} close={()=>setDetails('')}/>}
  </>;
}
function PurchaseDetail({purchase:p,close}:{purchase:Purchase;close:()=>void}){
  const data=useStore(s=>s.data),{actorId}=useRetailSession();
  const command=useCommand();
  const [receiptId,setReceiptId]=useState(()=>crypto.randomUUID());
  const ref=referenceOf('PO',p.id);
  return <Dialog label={'Purchase '+ref} onClose={close}><article className="document print-target">
    <div className="spread"><h2>{ref}</h2><button className="btn secondary no-print" onClick={()=>window.print()}><Printer size={16}/> Print purchase order</button></div>
    <p>Demo purchase order · {p.status} · Expected {p.expected}</p><p>{data.retail.suppliers.find(s=>s.id===p.supplierId)?.name} → {data.retail.branches.find(b=>b.id===p.branchId)?.name}</p>
    <RetailTable headers={['Variant','Ordered','Received','Unit cost']} label="Purchased variants">{p.lines.map(l=><tr key={l.variantId}><td>{displayVariant(data,l.variantId)}</td><td>{l.ordered}</td><td>{l.received}</td><td>{money(l.cost)}</td></tr>)}</RetailTable>
    <p>Discount {money(p.discount)} · Expenses {money(p.expenses)} · Total {money(purchaseTotal(p))}</p>
    <div className="no-print form-panel">
    {purchaseNext(p).length>0&&<Field label="Purchase status"><select disabled={command.pending} value={p.status} onChange={e=>{const next=e.target.value as PurchaseStatus;void command.run(()=>commit(d=>advancePurchase(d,actorContext(actorId),p.id,next)),'Purchase status updated')}}><option>{p.status}</option>{purchaseNext(p).map(s=><option key={s}>{s}</option>)}</select></Field>}
    {(p.status==='Ordered'||p.status==='Partially received')&&<form key={receiptId} onSubmit={e=>{const f=formValues(e);const lines=p.lines.map(l=>({variantId:l.variantId,quantity:Number(f[l.variantId]??0)})).filter(l=>l.quantity>0);void command.run(()=>commit(d=>receivePurchase(d,actorContext(actorId),p.id,receiptId,lines)),'Goods receipt posted',()=>setReceiptId(crypto.randomUUID()))}}>
      <h3>Receive outstanding stock</h3>{p.lines.filter(l=>l.received<l.ordered).map(l=><Field key={l.variantId} label={'Receive '+displayVariant(data,l.variantId)+' (max '+(l.ordered-l.received)+')'}><input name={l.variantId} type="number" min="0" max={l.ordered-l.received} defaultValue="0"/></Field>)}<button disabled={command.pending} className="btn">Post goods receipt</button>
    </form>}{command.feedback}</div>
    <h3>Goods receipt history</h3>{p.receipts.map(r=><p key={r.id}>{referenceOf('GR',r.id)} · {fmtDate(r.at)} · {r.lines.reduce((n,l)=>n+l.quantity,0)} units</p>)}
  </article></Dialog>;
}
