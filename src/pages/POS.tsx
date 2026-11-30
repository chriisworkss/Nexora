import {useEffect,useRef,useState,type FormEvent} from 'react';
import {Link,NavLink,useLocation,useNavigate,useSearchParams} from 'react-router-dom';
import {Barcode,Pause,Printer,Search,ShoppingBag,Trash2} from 'lucide-react';
import {money,priceOf,searchProducts} from '../domain/commerce';
import type {Order,Product,Variant} from '../domain/models';
import {Dialog,Field} from '../ui/Commerce';
import {useMetadata} from '../ui/Shell';
import {commit,useStore} from '../state/store';
import {audit,available,check,inventoryAt} from '../retail/inventory';
import type {PosDraft,RetailSnapshot,Tender,TenderLine} from '../retail/models';
import {tenders} from '../retail/models';
import {completeSale,paymentSummary,posQuote,processReturn,referenceOf,returnQuote,returnedQuantity} from '../retail/sales';
import {actorContext,walkInId} from '../retail/seed';
import {canAccess,useRetailSession} from '../retail/session';
import {asMinor,displayVariant,fmtDate,RetailHeader,RetailTable,useCommand} from '../retail/ui';
import {Registers} from '../retail/Register';

const posLinks=[['/pos','Sell'],['/pos/transactions','Transactions'],['/pos/register','Registers'],['/pos/returns','Returns'],['/pos/receipts','Receipts']];
const posTenders=tenders.slice(0,6);
const blank=(branchId:string):PosDraft=>({id:crypto.randomUUID(),branchId,customerId:walkInId,lines:[],discount:0,points:0,notes:''});

export default function POS(){
  useMetadata('Point of sale');
  const {pathname}=useLocation();
  const {branchId,role}=useRetailSession();
  const screen=pathname.split('/')[2]??'';
  return <div className="retail-page"><RetailHeader pos/><main className="container page retail-main">
    <nav className="retail-tabs" aria-label="Point of sale">{posLinks.map(([url,text])=><NavLink key={url} to={url} end>{text}</NavLink>)}</nav>
    <p className="notice">Public POS demonstration. Employees, tenders, refunds and branch operations are simulated.</p>
    {!canAccess(role,screen==='returns'?'returns':screen==='register'?'registers':'pos')?<div className="panel form-panel"><h1>POS access</h1><p>Switch to a demonstration role with permission for this workspace.</p></div>
      :screen==='register'?<Registers key={branchId}/>:screen==='returns'?<ReturnsPage key={branchId}/>:screen==='receipts'||screen==='transactions'?<Transactions receipt={screen==='receipts'}/>:screen===''?<Sell key={branchId}/>:<div className="panel form-panel"><h1>POS page unavailable</h1><Link className="btn" to="/pos">Open register workspace</Link></div>}
  </main></div>
}
function Sell(){
  const data=useStore(s=>s.data);
  const {branchId,actorId}=useRetailSession();
  const [draft,setDraft]=useState(()=>blank(branchId));
  const [query,setQuery]=useState('');
  const [category,setCategory]=useState('');
  const [register,setRegister]=useState('');
  const [editVariant,setEditVariant]=useState<Product|null>(null);
  const [pay,setPay]=useState(false);
  const [cancel,setCancel]=useState(false);
  const [held,setHeld]=useState(false);
  const [notice,setNotice]=useState('');
  const [manual,setManual]=useState(false);
  const ref=useRef<HTMLInputElement>(null);
  const command=useCommand();
  const navigate=useNavigate();
  const open=data.retail.shifts.filter(s=>s.branchId===branchId&&!s.closedAt);
  const shift=open.find(s=>s.id===register)??open[0];
  const holds=data.retail.held.filter(h=>h.branchId===branchId);
  const products=searchProducts(data.products,query).filter(p=>!category||p.categoryId===category);
  const exact=query.trim().toUpperCase();
  const variants=data.products.flatMap(product=>product.variants.filter(v=>v.sku?.toUpperCase()===exact||v.barcode?.toUpperCase()===exact).map(variant=>({product,variant})));
  const result=(variants.length?variants.map(v=>v.product):products).slice(0,48);
  let quote:ReturnType<typeof posQuote>|undefined,error='';
  try{quote=posQuote(data,draft)}catch(e){error=(e as Error).message}
  function add(product:Product,variant:Variant){
    const stock=available(inventoryAt(data,branchId,variant.id));
    const line=draft.lines.find(l=>l.variantId===variant.id);
    const quantity=(line?.quantity??0)+1;
    if(quantity>stock){setNotice('Requested quantity exceeds available stock.');return}
    setDraft(d=>({...d,lines:[...d.lines.filter(l=>l.variantId!==variant.id),{productId:product.id,variantId:variant.id,quantity,discount:line?.discount??0}]}));
    setEditVariant(null);setNotice('');
  }
  function scan(event:FormEvent){
    event.preventDefault();
    if(variants.length===1){add(variants[0].product,variants[0].variant);setQuery('');return}
    if(result.length===1){setEditVariant(result[0]);return}
    if(!result.length)setNotice('No SKU or barcode matched the scan.');
  }
  useEffect(()=>{
    function keyboard(event:KeyboardEvent){
      if(event.key==='F2'){event.preventDefault();ref.current?.focus()}
      if(event.key==='F4'){event.preventDefault();if(shift&&draft.lines.length&&!error)setPay(true)}
    }
    window.addEventListener('keydown',keyboard);return()=>window.removeEventListener('keydown',keyboard);
  },[shift,draft.lines.length,error]);
  function hold(){
    void command.run(()=>commit(d=>{
      check(draft.lines.length,'Add items before holding a transaction.');
      d.retail.held=[{...structuredClone(draft),heldAt:new Date().toISOString()},...d.retail.held.filter(h=>h.id!==draft.id)];
      audit(d,actorContext(actorId),'Sale held','POS',referenceOf('POS',draft.id));
    }),'Transaction held',()=>setDraft(blank(branchId)));
  }
  return <><div className="spread retail-title"><div><p className="crumb"><Link to="/">Storefront</Link> / POS</p><h1>Point of sale</h1></div><button className="btn secondary" onClick={()=>setHeld(true)}><Pause size={17}/> Held sales ({holds.length})</button></div>
    <div className="pos-layout"><section className="pos-catalog"><form className="panel pos-search" onSubmit={scan}><Barcode size={23}/><input ref={ref} type="search" value={query} onChange={e=>setQuery(e.target.value)} aria-label="Product, SKU or barcode" placeholder="Search product, SKU or barcode · F2"/><button className="btn secondary" aria-label="Add scanned product"><Search size={17}/></button></form>
      <div className="retail-chips"><button className="btn secondary" aria-pressed={!category} onClick={()=>setCategory('')}>All categories</button>{data.categories.map(c=><button className="btn secondary" aria-pressed={category===c.id} onClick={()=>setCategory(c.id)} key={c.id}>{c.name}</button>)}</div>
      {notice&&<p className="error" role="alert">{notice}</p>}
      <div className="pos-products">{result.map(p=>{
        const quantity=p.variants.reduce((n,v)=>n+available(inventoryAt(data,branchId,v.id)),0);
        return <button key={p.id} className="panel pos-product" disabled={!quantity} onClick={()=>p.variants.length===1?add(p,p.variants[0]):setEditVariant(p)}>
          <img src={p.images[0]} alt="" width="124" height="100" loading="lazy"/><strong>{p.name}</strong><span>{money(priceOf(p))}</span><small>{quantity?quantity+' available':'Out of stock'}</small>
        </button>;
      })}</div>{!result.length&&<p className="panel form-panel">No products matched. Try a name, variant SKU or barcode.</p>}
    </section><aside className="panel form-panel pos-cart">
      <div className="spread full"><h2>Current sale</h2><ShoppingBag size={22}/></div>
      {shift?<Field label="Open register"><select value={shift.id} onChange={e=>setRegister(e.target.value)}>{open.map(s=><option key={s.id} value={s.id}>{data.retail.registers.find(r=>r.id===s.registerId)?.name} · {data.retail.employees.find(e=>e.id===s.cashierId)?.name}</option>)}</select></Field>:<Link className="text-link" to="/pos/register">Open a register to complete a sale</Link>}
      <Field label="Customer"><select value={draft.customerId} onChange={e=>setDraft({...draft,customerId:e.target.value,points:0})}><option value={walkInId}>Walk-in customer</option>{data.customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      {!draft.lines.length&&<p className="muted">Tap a product or scan a sample barcode.</p>}
      <div className="pos-lines">{draft.lines.map(line=>{
        const label=displayVariant(data,line.variantId);
        const stock=available(inventoryAt(data,branchId,line.variantId));
        return <article key={line.variantId}><div className="spread"><strong>{label}</strong><button className="icon-btn" aria-label={'Remove '+label} onClick={()=>setDraft({...draft,lines:draft.lines.filter(l=>l.variantId!==line.variantId)})}><Trash2 size={17}/></button></div>
          <div className="field-pair"><Field label={'Quantity for '+label}><input type="number" min="1" max={stock} value={line.quantity||''} onChange={e=>setDraft({...draft,lines:draft.lines.map(l=>l.variantId===line.variantId?{...l,quantity:Number(e.target.value)}:l)})}/></Field>
          <Field label="Item discount (PHP)"><input type="number" min="0" step=".01" value={line.discount/100||''} onChange={e=>setDraft({...draft,lines:draft.lines.map(l=>l.variantId===line.variantId?{...l,discount:asMinor(e.target.value)}:l)})}/></Field></div>
          {line.quantity>stock&&<p className="error">Available stock is {stock}.</p>}
        </article>;
      })}</div>
      <div className="field-pair full"><Field label="Order discount (PHP)"><input type="number" min="0" step=".01" value={draft.discount/100||''} onChange={e=>setDraft({...draft,discount:asMinor(e.target.value)})}/></Field>
      {draft.customerId!==walkInId&&<Field label={'Redeem points · '+(data.retail.loyalty.find(l=>l.customerId===draft.customerId)?.points??0)+' available'}><input type="number" min="0" value={draft.points||''} onChange={e=>setDraft({...draft,points:Number(e.target.value)})}/></Field>}</div>
      <Field label="Transaction notes"><textarea rows={2} value={draft.notes} maxLength={500} onChange={e=>setDraft({...draft,notes:e.target.value})}/></Field>
      {error&&<p className="error" role="alert">{error}</p>}
      {quote&&<dl className="pos-totals"><div><dt>Subtotal</dt><dd>{money(quote.totals.subtotal)}</dd></div><div><dt>Discounts</dt><dd>{money(quote.totals.discount)}</dd></div><div><dt>Included demo tax</dt><dd>{money(quote.taxes)}</dd></div><div><dt>Grand total</dt><dd>{money(quote.totals.total)}</dd></div></dl>}
      {(useRetailSession.getState().role==='Owner'||useRetailSession.getState().role==='Administrator')&&<label className="checkline"><input type="checkbox" checked={manual} onChange={e=>setManual(e.target.checked)}/> Record as manual order</label>}
      {command.feedback}
      <button className="btn full" disabled={!shift||!draft.lines.length||!!error||draft.lines.some(l=>l.quantity>available(inventoryAt(data,branchId,l.variantId)))} onClick={()=>setPay(true)}>Complete sale · F4</button>
      <div className="detail-actions"><button className="btn secondary" disabled={!draft.lines.length||command.pending} onClick={hold}>Hold</button><button className="btn secondary" disabled={!draft.lines.length} onClick={()=>setCancel(true)}>Cancel sale</button></div>
    </aside></div>
    {editVariant&&<Dialog label="Choose product variant" onClose={()=>setEditVariant(null)}><h2>{editVariant.name}</h2><div className="form-panel">{editVariant.variants.map(v=>{
      const stock=available(inventoryAt(data,branchId,v.id));
      return <button key={v.id} className="btn secondary" disabled={!stock} onClick={()=>add(editVariant,v)}>{v.name} · {stock} available · {money(priceOf(editVariant)+v.priceDelta)}</button>;
    })}</div></Dialog>}
    {pay&&quote&&shift&&<PaymentDialog due={quote.totals.total} onClose={()=>setPay(false)} onPay={payments=>commit(d=>completeSale(d,actorContext(shift.cashierId),draft,payments,shift.id,manual?'Manual order':'Physical POS'))} after={order=>{setPay(false);setDraft(blank(branchId));navigate('/pos/receipts?id='+order.id)}}/>}
    {cancel&&<Dialog label="Cancel sale" onClose={()=>setCancel(false)}><h2>Cancel the current sale?</h2><p>Items will be removed from this transaction.</p><div className="detail-actions"><button className="btn secondary" onClick={()=>setCancel(false)}>Keep sale</button><button className="btn danger" onClick={()=>{setCancel(false);setDraft(blank(branchId))}}>Discard sale</button></div></Dialog>}
    {held&&<Dialog label="Held sales" onClose={()=>setHeld(false)}><h2>Held sales</h2><p className="muted">Holding a sale does not reserve inventory.</p><div className="form-panel">{holds.map(h=><div className="spread full" key={h.id}><span>{referenceOf('POS',h.id)} · {h.lines.length} lines</span><button className="btn secondary" disabled={!!draft.lines.length} onClick={()=>{setDraft(h);setHeld(false);setNotice('Held sale resumed.')}}>Resume</button><button className="btn secondary" disabled={command.pending} onClick={()=>void command.run(()=>commit(d=>{d.retail.held=d.retail.held.filter(item=>item.id!==h.id);audit(d,actorContext(actorId),'Held sale cancelled','POS',referenceOf('POS',h.id))}),'Held sale removed')}>Remove</button></div>)}{!holds.length&&<p>No held sales at this branch.</p>}{!!draft.lines.length&&<p>Hold or cancel the active sale before resuming another.</p>}</div></Dialog>}
  </>;
}
function PaymentDialog({due,onClose,onPay,after}:{due:number;onClose:()=>void;onPay:(p:TenderLine[])=>Promise<Order>;after:(order:Order)=>void}){
  const [method,setMethod]=useState('Cash');
  const [cash,setCash]=useState(due/100);
  const [split,setSplit]=useState(false);
  const [allocations,setAllocations]=useState<Partial<Record<Tender,number>>>({});
  const command=useCommand();
  const payments:TenderLine[]=split?posTenders.filter(method=>(allocations[method]??0)>0).map(method=>({method,amount:allocations[method]!,tendered:method==='Cash'?asMinor(cash):allocations[method]!})):[{method:method as Tender,amount:due,tendered:method==='Cash'?asMinor(cash):due}];
  const totals=paymentSummary(payments,due);
  return <Dialog label="Simulated sale payment" onClose={()=>{if(!command.pending)onClose()}}><h2>Take demo payment</h2><p className="muted">Amount due {money(due)}. Use simulated payment options only.</p><form className="form-panel editor" onSubmit={e=>{e.preventDefault();void command.run(()=>onPay(payments),'Sale complete',after)}}>
    <label className="checkline"><input type="checkbox" checked={split} onChange={e=>setSplit(e.target.checked)}/> Split payment</label>
    {split?<div className="field-pair full">{posTenders.map(m=><Field label={m+' allocation (PHP)'} key={m}><input type="number" step=".01" min="0" value={(allocations[m]??0)/100||''} onChange={e=>setAllocations({...allocations,[m]:asMinor(e.target.value)})}/></Field>)}</div>:<Field label="Payment method"><select value={method} onChange={e=>setMethod(e.target.value)}>{posTenders.map(m=><option key={m} value={m}>{m}{m==='Cash'?'':' (simulated)'}</option>)}</select></Field>}
    {payments.some(p=>p.method==='Cash')&&<Field label="Cash received (PHP)"><input type="number" min="0" step=".01" value={cash} required onChange={e=>setCash(Number(e.target.value))}/></Field>}
    <dl className="pos-totals"><div><dt>Allocated</dt><dd>{money(totals.paid)}</dd></div><div><dt>Remaining balance</dt><dd>{money(totals.remaining+payments.filter(p=>p.method==='Cash').reduce((n,p)=>n+Math.max(0,p.amount-p.tendered),0))}</dd></div><div><dt>Cash change</dt><dd>{money(Math.max(0,totals.change))}</dd></div></dl>
    {command.feedback}<button className="btn" disabled={command.pending||!payments.length||totals.paid!==due||payments.some(p=>p.tendered<p.amount)}>Finalize demo sale</button>
  </form></Dialog>
}
function Transactions({receipt}:{receipt:boolean}){
  const data=useStore(s=>s.data);
  const [params,setParams]=useSearchParams();
  const [query,setQuery]=useState('');
  const id=params.get('id');
  const order=data.orders.find(o=>o.id===id&&o.sales?.channel!=='Online store');
  const rows=data.orders.filter(o=>o.sales?.channel!=='Online store'&&(o.reference+' '+o.items.map(i=>i.name).join(' ')).toLowerCase().includes(query.toLowerCase()));
  return <><h1>{receipt?'Receipt history':'POS transactions'}</h1>
    {order&&<Receipt data={data} order={order}/>}
    <div className="retail-toolbar"><input type="search" aria-label="Search POS transactions" placeholder="Search reference or product" value={query} onChange={e=>setQuery(e.target.value)}/></div>
    <RetailTable headers={['Reference','Date','Branch','Payment','Total','Status','Actions']} label="POS transactions" empty={!rows.length}>
      {rows.map(o=><tr key={o.id}><td>{o.reference}</td><td>{fmtDate(o.createdAt)}</td><td>{data.retail.branches.find(b=>b.id===o.sales?.branchId)?.name}</td><td>{o.sales?.payments.map(p=>p.method).join(' + ')}</td><td>{money(o.totals.total)}</td><td>{o.sales?.lifecycle}</td><td><button className="text-link" onClick={()=>setParams({id:o.id})}>View receipt</button><br/><Link className="text-link" to={'/pos/returns?order='+o.id}>Process return</Link></td></tr>)}
    </RetailTable>
  </>;
}
function Receipt({data,order}:{data:RetailSnapshot;order:Order}){
  const sale=order.sales!;
  const branch=data.retail.branches.find(b=>b.id===sale.branchId);
  const cashier=data.retail.employees.find(e=>e.id===sale.cashierId);
  const tendered=sale.payments.reduce((n,p)=>n+p.tendered,0);
  return <article className="panel document print-target"><div className="spread"><div className="receipt-brand"><img src="/mark.svg" alt="" width="40" height="40"/><h2>NEXORA</h2></div><button className="btn secondary no-print" onClick={()=>window.print()}><Printer size={17}/> Print receipt</button></div>
    <strong>Demonstration receipt · no official tax invoice</strong><p>{branch?.name} · {branch?.address}</p><p>{order.reference} · {fmtDate(order.createdAt)} · {cashier?.name??'Demo cashier'}</p>
    <RetailTable headers={['Item','Qty','Unit price','Discount','Total']} label="Receipt items">{order.items.map(i=><tr key={i.variantId}><td>{i.name} · {i.variant}</td><td>{i.quantity}</td><td>{money(i.unit)}</td><td>{money(i.discount??0)}</td><td>{money(i.quantity*i.unit-(i.discount??0))}</td></tr>)}</RetailTable>
    <div className="receipt-total"><p>Subtotal {money(order.totals.subtotal)}</p><p>Discounts {money(order.totals.discount)}</p><p>Included tax {money(sale.taxes)}</p><strong>Total {money(order.totals.total)}</strong><p>{sale.payments.map(p=>p.method+' '+money(p.amount)).join(' · ')}</p><p>Tendered {money(tendered)} · Change {money(tendered-order.totals.total)}</p></div>
  </article>;
}
export function ReturnsPage(){
  const data=useStore(s=>s.data);
  const {actorId}=useRetailSession();
  const [params,setParams]=useSearchParams();
  const [search,setSearch]=useState('');
  const [printId,setPrintId]=useState('');
  const order=data.orders.find(o=>o.id===params.get('order'));
  const found=search.trim()?data.orders.filter(o=>(o.reference+' '+o.items.map(i=>i.name).join(' ')).toLowerCase().includes(search.toLowerCase())).slice(0,12):[];
  const selectedReturn=data.retail.returns.find(r=>r.id===printId);
  return <><h1>Returns and refunds</h1><p className="muted">Search for the original sale and record a simulated refund.</p>
    <div className="retail-toolbar"><input type="search" aria-label="Find original transaction" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search transaction reference or product"/></div>
    {search&&<div className="retail-chips">{found.map(o=><button key={o.id} className="btn secondary" onClick={()=>setParams({order:o.id})}>{o.reference} · {o.sales?.lifecycle}</button>)}{!found.length&&<p>No transactions match.</p>}</div>}
    {order&&<ReturnEditor key={order.id} data={data} order={order} actorId={actorId} after={setPrintId}/>}
    {selectedReturn&&<article className="panel document print-target"><div className="spread"><h2>Demo return receipt</h2><button className="btn secondary no-print" onClick={()=>window.print()}><Printer size={17}/> Print return receipt</button></div><p>{referenceOf('RET',selectedReturn.id)} · {fmtDate(selectedReturn.at)}</p><p>{selectedReturn.reason}</p><ul>{selectedReturn.items.map(i=><li key={i.variantId}>{displayVariant(data,i.variantId)} × {i.quantity} · {i.condition} · {money(i.amount)}</li>)}</ul><p>{selectedReturn.refunds.map(p=>p.method+' '+money(p.amount)).join(' · ')}</p><strong>Simulated refund {money(selectedReturn.total)}</strong></article>}
    <h2 className="retail-subheading">Return history</h2>
    <RetailTable headers={['Return','Original sale','Date','Refund','Reason','Receipt']} label="Return history" empty={!data.retail.returns.length}>
      {data.retail.returns.map(r=><tr key={r.id}><td>{referenceOf('RET',r.id)}</td><td>{data.orders.find(o=>o.id===r.orderId)?.reference}</td><td>{fmtDate(r.at)}</td><td>{money(r.total)}</td><td>{r.reason}</td><td><button className="text-link" onClick={()=>setPrintId(r.id)}>View return receipt</button></td></tr>)}
    </RetailTable>
  </>;
}
function ReturnEditor({data,order,actorId,after}:{data:RetailSnapshot;order:Order;actorId:string;after:(id:string)=>void}){
  const [reason,setReason]=useState('');
  const [lines,setLines]=useState<Record<string,{quantity:number;condition:'Sellable'|'Damaged';restock:boolean}>>({});
  const request=useRef(crypto.randomUUID());
  const command=useCommand();
  const items=Object.entries(lines).filter(([,l])=>l.quantity>0).map(([variantId,line])=>({variantId,...line}));
  const eligible=order.sales&&['Delivered','Completed','Partially returned'].includes(order.sales.lifecycle)&&['Paid','Partially refunded'].includes(order.sales.paymentStatus);
  let refund=0;
  let invalid=false;
  try{refund=returnQuote(data,order,items).reduce((n,i)=>n+i.amount,0)}catch{invalid=true}
  const open=data.retail.shifts.find(s=>s.branchId===order.sales?.branchId&&!s.closedAt);
  return <form className="panel form-panel" onSubmit={e=>{e.preventDefault();void command.run(()=>commit(d=>processReturn(d,actorContext(open?.cashierId??actorId),{id:request.current,orderId:order.id,reason,items,shiftId:open?.id})),'Demo return recorded',r=>{request.current=crypto.randomUUID();setLines({});setReason('');after(r.id)})}}>
    <h2>{order.reference} · {order.sales?.lifecycle}</h2>
    {!eligible&&<p className="muted">This order has no eligible items for a new return.</p>}
    <p className="muted">Original payment {order.sales?.payments.map(p=>p.method).join(' + ')||'Pending'}</p>
    {order.items.map(item=>{
      const rest=item.quantity-returnedQuantity(data,order.id,item.variantId);
      const current=lines[item.variantId]??{quantity:0,condition:'Sellable',restock:true};
      const update=(part:Partial<typeof current>)=>setLines({...lines,[item.variantId]:{...current,...part}});
      return <fieldset className="full" key={item.variantId}><legend>{item.name} · {item.variant} · {rest} returnable</legend><div className="field-pair">
        <Field label={'Return quantity for '+item.name}><input type="number" min="0" max={rest} value={current.quantity||''} disabled={!eligible||!rest} onChange={e=>update({quantity:Number(e.target.value)})}/></Field>
        <Field label="Condition"><select value={current.condition} onChange={e=>update({condition:e.target.value as typeof current.condition})}><option>Sellable</option><option>Damaged</option></select></Field></div>
        <label className="checkline"><input type="checkbox" disabled={current.condition==='Damaged'} checked={current.condition==='Sellable'&&current.restock} onChange={e=>update({restock:e.target.checked})}/> Restock sellable item</label>
      </fieldset>;
    })}
    <Field label="Return reason"><input value={reason} onChange={e=>setReason(e.target.value)} required maxLength={160}/></Field><strong>Simulated refund {money(refund)}</strong>
    {invalid&&<p className="error" role="alert">Return quantity exceeds the remaining quantity.</p>}{command.feedback}
    <button className="btn" disabled={!eligible||!items.length||invalid||command.pending}>Record demo return</button>
  </form>;
}
