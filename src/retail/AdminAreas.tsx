import {lazy,Suspense,useState} from 'react';
import {commit,useStore} from '../state/store';
import {Dialog,Field} from '../ui/Commerce';
import {Adjustments,Inventory,Movements,Transfers} from './InventoryAreas';
import {Purchases,Suppliers} from './Buying';
import {Branches,CustomerCRM,Employees} from './People';
import {Registers} from './Register';
import {createBackup,validateBackup} from './backup';
import {audit,check,integer} from './inventory';
import {actorContext} from './seed';
import {useRetailSession} from './session';
import {fmtDate,formValues,RetailTable,saveFile,useCommand} from './ui';
import type {Register,RetailSnapshot} from './models';

const SalesAnalytics=lazy(()=>import('./Reports').then(m=>({default:m.SalesAnalytics})));
const Reports=lazy(()=>import('./Reports').then(m=>({default:m.Reports})));

export default function AdminAreas({area,search=''}:{area:string;search?:string}){
  switch(area){
    case 'inventory':return <Inventory search={search}/>;
    case 'movements':return <Movements/>;
    case 'adjustments':return <Adjustments/>;
    case 'transfers':return <Transfers/>;
    case 'purchases':return <Purchases/>;
    case 'suppliers':return <Suppliers/>;
    case 'employees':return <Employees/>;
    case 'branches':return <Branches/>;
    case 'registers':return <><RegisterDirectory/><Registers/></>;
    case 'customers':return <CustomerCRM/>;
    case 'settings':return <RetailSettings/>;
    case 'audit-logs':return <AuditLogs/>;
    case 'sales':return <Suspense fallback={<p role="status">Loading analytics</p>}><SalesAnalytics/></Suspense>;
    case 'reports':return <Suspense fallback={<p role="status">Loading reports</p>}><Reports/></Suspense>;
    case 'overview':return <Suspense fallback={<p role="status">Loading sales overview</p>}><SalesAnalytics compact/></Suspense>;
    default:return null;
  }
}
function AuditLogs(){
  const data=useStore(s=>s.data);
  const [query,setQuery]=useState('');
  const [page,setPage]=useState(0);
  const [selected,setSelected]=useState('');
  const current=data.retail.audit.find(a=>a.id===selected);
  const rows=data.retail.audit.filter(a=>(a.action+' '+a.entity+' '+a.reference).toLowerCase().includes(query.toLowerCase())).reverse();
  return <><p className="muted">Browser-local demonstration audit records can be edited or reset by anyone with access to this browser.</p>
    <div className="retail-toolbar"><input type="search" aria-label="Search audit trail" placeholder="Search action, entity or reference" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></div>
    <RetailTable headers={['Event','Timestamp','Actor','Action','Entity','Reference','Details']} label="Audit log" empty={!rows.length}>{rows.slice(page*20,page*20+20).map(a=><tr key={a.id}><td>{a.id.slice(-8)}</td><td>{fmtDate(a.at)}</td><td>{data.retail.employees.find(e=>e.id===a.actor)?.name??'Demo system'}</td><td>{a.action}</td><td>{a.entity}</td><td>{a.reference}</td><td><button className="text-link" onClick={()=>setSelected(a.id)}>View change</button></td></tr>)}</RetailTable>
    <div className="retail-pager"><button className="btn secondary" disabled={!page} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page+1} of {Math.max(1,Math.ceil(rows.length/20))}</span><button className="btn secondary" disabled={(page+1)*20>=rows.length} onClick={()=>setPage(page+1)}>Next</button></div>
    {current&&<Dialog label="Audit event details" onClose={()=>setSelected('')}><h2>{current.action}</h2><p>{current.entity} · {current.reference} · {fmtDate(current.at)}</p>
    <pre className="audit-json">{JSON.stringify({before:current.before??null,after:current.after??null},null,2)}</pre></Dialog>}
  </>;
}
function RetailSettings(){
  const data=useStore(s=>s.data);
  const {actorId,select}=useRetailSession();
  const [restore,setRestore]=useState<RetailSnapshot|null>(null);
  const [fileError,setFileError]=useState('');
  const command=useCommand();
  return <><form className="panel form-panel" onSubmit={e=>{const f=formValues(e);const tax=Math.round(Number(f.tax)*100);void command.run(()=>commit(d=>{
    check(integer(tax,0,10000),'Enter a demo tax rate between 0% and 100%.');
    const next=String(f.branch);check(d.retail.branches.some(b=>b.id===next&&b.active),'Choose an active online branch.');
    audit(d,actorContext(actorId),'Retail settings changed','Settings','RETAIL',{tax:d.retail.taxBps,branch:d.retail.onlineBranchId},{tax,branch:next});
    d.retail.taxBps=tax;d.retail.onlineBranchId=next;
  }),'Retail settings saved')}}><h2>Tax and online fulfillment</h2>
    <Field label="Included demo tax rate (%)"><input type="number" name="tax" min="0" max="100" step=".01" required defaultValue={data.retail.taxBps/100}/></Field>
    <Field label="Online fulfillment branch"><select name="branch" defaultValue={data.retail.onlineBranchId}>{data.retail.branches.filter(b=>b.active).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
    <p className="muted">Existing orders keep their original reservation branch.</p><button className="btn" disabled={command.pending}>Save retail settings</button>
  </form>
  <section className="panel form-panel"><h2>Versioned backup and restore</h2><p>Export local retail data or replace it with a validated NEXORA v2 backup. Use sample information.</p>
    <button className="btn secondary" onClick={()=>saveFile('nexora-retail-backup-v2.json',createBackup(data),'application/json')}>Download versioned backup</button>
    <Field label="Import backup JSON"><input type="file" accept="application/json,.json" onChange={async e=>{
      const file=e.target.files?.[0];e.target.value='';setFileError('');if(!file)return;
      try{check(file.size<=24*1024*1024,'Backup exceeds the 24 MB demo import limit.');setRestore(validateBackup(await file.text()))}
      catch(error){setFileError((error as Error).message)}
    }}/></Field>{fileError&&<p role="alert" className="error">{fileError}</p>}{command.feedback}
  </section>
  {restore&&<Dialog label="Confirm retail backup restore" onClose={()=>{if(!command.pending)setRestore(null)}}><h2>Restore this demonstration backup?</h2><p>The import replaces all local retail data with {restore.products.length} products, {restore.orders.length} orders and {restore.retail.branches.length} branches.</p><div className="detail-actions"><button className="btn secondary" disabled={command.pending} onClick={()=>setRestore(null)}>Cancel</button><button className="btn danger" disabled={command.pending} onClick={()=>void command.run(()=>commit(d=>Object.assign(d,restore)),'Backup restored',()=>{select({branchId:restore.retail.onlineBranchId});setRestore(null)})}>Restore local backup</button></div>{command.feedback}</Dialog>}</>;
}
function RegisterDirectory(){
  const data=useStore(s=>s.data);
  const {branchId,actorId}=useRetailSession();
  const command=useCommand();
  const [mode,setMode]=useState('');
  const current=data.retail.registers.find(r=>r.id===mode);
  return <><button className="btn admin-action" onClick={()=>setMode('new')}>Add register</button>{command.feedback}
  <RetailTable headers={['Register','Location','Status','Action']} label="Cash register directory" empty={!data.retail.registers.some(r=>r.branchId===branchId)}>{data.retail.registers.filter(r=>r.branchId===branchId).map(r=><tr key={r.id}><td>{r.name}</td><td>{data.retail.branches.find(b=>b.id===r.branchId)?.name}</td><td>{data.retail.shifts.some(s=>s.registerId===r.id&&!s.closedAt)?'Open':r.active?'Available':'Inactive'}</td><td><button className="text-link" onClick={()=>setMode(r.id)}>Edit {r.name}</button></td></tr>)}</RetailTable>
  {mode&&<Dialog label="Register editor" onClose={()=>setMode('')}><h2>{current?'Edit register':'Add register'}</h2><form className="form-panel editor" onSubmit={e=>{const f=formValues(e);void command.run(()=>commit(d=>{
    const name=String(f.name).trim();
    const register:Register={id:current?.id??crypto.randomUUID(),branchId,name,active:f.active==='on'};
    check(name.length>=2&&name.length<=80&&!d.retail.registers.some(r=>r.branchId===branchId&&r.name.toLowerCase()===name.toLowerCase()&&r.id!==register.id),'Enter a unique register name.');
    check(register.active||!d.retail.shifts.some(s=>s.registerId===register.id&&!s.closedAt),'Close this register before deactivating it.');
    d.retail.registers=[...d.retail.registers.filter(r=>r.id!==register.id),register];audit(d,actorContext(actorId),'Register record saved','Register',register.id,current,register);
  }),'Register record saved',()=>setMode(''))}}><Field label="Register name"><input name="name" defaultValue={current?.name} required maxLength={80}/></Field><label className="checkline"><input type="checkbox" name="active" defaultChecked={current?.active??true}/> Active register</label>{command.feedback}<button className="btn" disabled={command.pending}>Save register</button></form></Dialog>}</>;
}
