import {useState} from 'react';
import {Link} from 'react-router-dom';
import {z} from 'zod';
import {commit,useStore} from '../state/store';
import {money} from '../domain/commerce';
import {Dialog,Field} from '../ui/Commerce';
import {analytics} from './analysis';
import {addBranchBalances,audit,check} from './inventory';
import {roles,type Branch,type Employee,type Loyalty} from './models';
import {actorContext} from './seed';
import {useRetailSession} from './session';
import {fmtDate,formValues,RetailTable,useCommand} from './ui';

const branchSchema=z.object({name:z.string().trim().min(2).max(100),address:z.string().trim().min(5).max(160),hours:z.string().trim().min(3).max(100),kind:z.enum(['Store','Warehouse'])});
const employeeSchema=z.object({name:z.string().trim().min(2).max(100),branchId:z.uuid(),role:z.enum(roles)});
export function Branches(){
  const data=useStore(s=>s.data),{actorId,select}=useRetailSession();
  const command=useCommand();
  const [edit,setEdit]=useState('');
  const old=data.retail.branches.find(b=>b.id===edit);
  return <><button className="btn admin-action" onClick={()=>setEdit('new')}>Add branch or warehouse</button>{command.feedback}
    <RetailTable headers={['Location','Details','Employees','Registers','Net sales','Action']} label="Branches and warehouses">{data.retail.branches.map(b=>{
      const stats=analytics(data,{branch:b.id,from:'',to:'',channel:'',category:'',payment:'',cashier:'',period:'Day'});
      return <tr key={b.id}><td><strong>{b.name}</strong><br/>{b.kind} · {b.active?'Active':'Inactive'}{b.id===data.retail.onlineBranchId&&<><br/>Online fulfillment</>}</td><td>{b.address}<br/>{b.hours}</td><td>{data.retail.employees.filter(e=>e.branchId===b.id&&e.active).length}</td><td>{data.retail.registers.filter(r=>r.branchId===b.id&&r.active).length}</td><td>{money(stats.net)}</td><td><button className="text-link" onClick={()=>setEdit(b.id)}>Edit location</button>{b.active&&<><br/><button className="text-link" onClick={()=>select({branchId:b.id})}>Switch to branch</button></>}</td></tr>;
    })}</RetailTable>
    {edit&&<Dialog label="Branch editor" onClose={()=>setEdit('')}><h2>{old?'Edit location':'Add location'}</h2><form className="form-panel editor" onSubmit={e=>{const f=formValues(e);void command.run(()=>commit(d=>{
      const result=branchSchema.safeParse(f);check(result.success,'Enter a valid fictional name, address and operating hours.');
      const next:Branch={...result.data,id:old?.id??crypto.randomUUID(),active:f.active==='on'};
      check(!d.retail.branches.some(b=>b.name.toLowerCase()===next.name.toLowerCase()&&b.id!==next.id),'Location name already exists.');
      check(next.active||next.id!==d.retail.onlineBranchId,'The online fulfillment branch must remain active.');
      check(next.active||!d.retail.shifts.some(s=>s.branchId===next.id&&!s.closedAt),'Close active registers before deactivating a branch.');
      d.retail.branches=[...d.retail.branches.filter(b=>b.id!==next.id),next];
      if(!old)addBranchBalances(d,next.id);
      audit(d,actorContext(actorId),'Location saved','Branch',next.id,old,next);
    }),'Location saved',()=>setEdit(''))}}>
      <Field label="Location name"><input name="name" defaultValue={old?.name} required/></Field><Field label="Sample address"><input name="address" defaultValue={old?.address} required/></Field><Field label="Operating hours"><input name="hours" defaultValue={old?.hours} required/></Field><Field label="Location type"><select name="kind" defaultValue={old?.kind??'Store'}><option>Store</option><option>Warehouse</option></select></Field><label className="checkline"><input type="checkbox" name="active" defaultChecked={old?.active??true}/> Active location</label>{command.feedback}<button className="btn" disabled={command.pending}>Save location</button>
    </form></Dialog>}
  </>;
}
export function Employees(){
  const data=useStore(s=>s.data),{actorId,branchId,select}=useRetailSession();
  const command=useCommand();
  const [edit,setEdit]=useState('');
  const [selected,setSelected]=useState('');
  const old=data.retail.employees.find(e=>e.id===edit);
  const detail=data.retail.employees.find(e=>e.id===selected);
  const [query,setQuery]=useState('');
  const [all,setAll]=useState(true);
  const list=data.retail.employees.filter(e=>(all||e.branchId===branchId)&&(e.name+' '+e.role).toLowerCase().includes(query.toLowerCase()));
  return <><div className="retail-toolbar"><input type="search" aria-label="Find employee" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Employee or role"/><label className="checkline"><input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/> All branches</label><button className="btn" onClick={()=>setEdit('new')}>Add employee</button></div>{command.feedback}
    <RetailTable headers={['Name','Branch','Role','Status','Shifts','Action']} label="Fictional employee directory" empty={!list.length}>{list.map(e=><tr key={e.id}><td><button className="text-link" onClick={()=>setSelected(e.id)}>{e.name}</button></td><td>{data.retail.branches.find(b=>b.id===e.branchId)?.name}</td><td>{e.role}</td><td>{e.active?'Active':'Inactive'}</td><td>{data.retail.shifts.filter(s=>s.cashierId===e.id).length}</td><td><button className="text-link" onClick={()=>setEdit(e.id)}>Edit employee</button>{e.active&&<><br/><button className="text-link" onClick={()=>select({actorId:e.id,role:e.role,branchId:e.branchId})}>Use demo identity</button></>}</td></tr>)}</RetailTable>
    {detail&&<section className="panel form-panel"><div className="spread full"><h2>{detail.name}</h2><button className="text-link" onClick={()=>setSelected('')}>Close profile</button></div><p>{detail.role} · {data.retail.shifts.filter(s=>s.cashierId===detail.id).length} shifts</p><h3>Cashier sales</h3>
      <RetailTable headers={['Sale','Date','Total','Status']} label="Cashier sale history" empty={!data.orders.some(o=>o.sales?.cashierId===detail.id)}>{data.orders.filter(o=>o.sales?.cashierId===detail.id).map(o=><tr key={o.id}><td><Link to={'/pos/receipts?id='+o.id}>{o.reference}</Link></td><td>{fmtDate(o.createdAt)}</td><td>{money(o.totals.total)}</td><td>{o.sales?.lifecycle}</td></tr>)}</RetailTable>
      <h3>Shift records</h3>{data.retail.shifts.filter(s=>s.cashierId===detail.id).map(s=><p key={s.id}>{fmtDate(s.openedAt)} · {s.closedAt&&s.closing!==undefined?'Closed · '+money(s.closing):'Open'}</p>)}</section>}
    {edit&&<Dialog label="Employee editor" onClose={()=>setEdit('')}><h2>{old?'Edit employee':'Add employee'}</h2><form className="form-panel editor" onSubmit={e=>{const f=formValues(e);void command.run(()=>commit(d=>{
      const result=employeeSchema.safeParse(f);check(result.success&&d.retail.branches.some(b=>b.id===result.data.branchId&&b.active),'Enter a valid sample employee and active branch.');
      const next:Employee={...result.data,id:old?.id??crypto.randomUUID(),active:f.active==='on'};
      check((next.active&&next.branchId===old?.branchId)||!d.retail.shifts.some(s=>s.cashierId===next.id&&!s.closedAt),'Close this employee’s active shift before moving or deactivating them.');
      d.retail.employees=[...d.retail.employees.filter(e=>e.id!==next.id),next];
      audit(d,actorContext(actorId),old?.role!==next.role?'Employee role changed':'Employee saved','Employee',next.id,old,next);
    }),'Employee saved',()=>setEdit(''))}}>
      <Field label="Sample employee name"><input name="name" defaultValue={old?.name} required/></Field><Field label="Assign branch"><select name="branchId" defaultValue={old?.branchId??branchId}>{data.retail.branches.filter(b=>b.active).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
      <Field label="Assign role"><select name="role" defaultValue={old?.role??'Cashier'}>{roles.map(r=><option key={r}>{r}</option>)}</select></Field><label className="checkline"><input type="checkbox" name="active" defaultChecked={old?.active??true}/> Active employee</label>{command.feedback}<button className="btn" disabled={command.pending}>Save employee</button>
    </form></Dialog>}
  </>;
}
export function CustomerCRM(){
  const data=useStore(s=>s.data),{actorId}=useRetailSession();
  const [selected,setSelected]=useState(data.customers[0]?.id??'');
  const command=useCommand();
  const customer=data.customers.find(c=>c.id===selected);
  if(!customer)return <p>No sample customers available.</p>;
  const account=data.retail.loyalty.find(l=>l.customerId===customer.id);
  const orders=data.orders.filter(o=>o.customerId===customer.id);
  const completed=orders.filter(o=>o.sales?.fulfillment==='Fulfilled'&&['Paid','Partially refunded','Refunded'].includes(o.sales.paymentStatus));
  const total=completed.reduce((n,o)=>n+o.totals.total-data.retail.returns.filter(r=>r.orderId===o.id).reduce((n,r)=>n+r.total,0),0);
  const latest=completed.map(o=>o.createdAt).sort().at(-1);
  return <section className="panel form-panel"><h2>Customer profiles and loyalty</h2><Field label="View customer profile"><select value={selected} onChange={e=>setSelected(e.target.value)}>{data.customers.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></Field>
    <div className="metric-grid full">{[['Lifetime spending',money(total)],['Average order value',money(completed.length?Math.round(total/completed.length):0)],['Last purchase',latest?fmtDate(latest):'No purchases'],['Loyalty points',account?.points??0]].map(([k,v])=><article className="panel" key={k}><p>{k}</p><strong>{v}</strong></article>)}</div>
    <form key={customer.id} onSubmit={e=>{const f=formValues(e);void command.run(()=>commit(d=>{
      const next:Loyalty={customerId:customer.id,points:d.retail.loyalty.find(l=>l.customerId===customer.id)?.points??0,segment:String(f.segment).trim().slice(0,80)||'Retail',tier:f.tier as Loyalty['tier'],notes:String(f.notes).trim().slice(0,400)};
      d.retail.loyalty=[...d.retail.loyalty.filter(l=>l.customerId!==customer.id),next];audit(d,actorContext(actorId),'CRM profile updated','Customer',customer.id,account,next);
    }),'Customer CRM profile saved')}}>
      <div className="field-pair full"><Field label="Customer segment"><input name="segment" defaultValue={account?.segment??'Retail'} maxLength={80}/></Field><Field label="Membership tier"><select name="tier" defaultValue={account?.tier??'Member'}><option>Member</option><option>Plus</option><option>Elite</option></select></Field></div><Field label="Customer notes"><textarea name="notes" maxLength={400} defaultValue={account?.notes}/></Field>{command.feedback}<button className="btn" disabled={command.pending}>Save CRM profile</button>
    </form><h3>Omnichannel purchase history</h3><RetailTable headers={['Order','Channel','Date','Amount','Status']} label="Customer purchase history" empty={!orders.length}>{orders.map(o=><tr key={o.id}><td>{o.reference}</td><td>{o.sales?.channel}</td><td>{fmtDate(o.createdAt)}</td><td>{money(o.totals.total)}</td><td>{o.sales?.lifecycle}</td></tr>)}</RetailTable>
    <h3>Loyalty history</h3>{data.retail.loyaltyEvents.filter(l=>l.customerId===customer.id).slice().reverse().slice(0,12).map(l=><p key={l.id}>{fmtDate(l.at)} · {l.delta>0?'+':''}{l.delta} points · {l.reason}</p>)}
  </section>;
}
