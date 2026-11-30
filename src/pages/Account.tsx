import {useState,type FormEvent} from 'react';
import {Link,useNavigate,useParams,useSearchParams} from 'react-router-dom';
import {CheckCircle2,PackageSearch} from 'lucide-react';
import {sampleAddress,demoCustomerId} from '../data/catalog';
import {money} from '../domain/commerce';
import {statuses,type Address} from '../domain/models';
import {addressSchema,personSchema} from '../domain/validation';
import {customerRepo} from '../services/mock';
import {useStore} from '../state/store';
import {Empty,Field,ProductGrid} from '../ui/Commerce';
import {useMetadata} from '../ui/Shell';

const tabs=['Overview','Orders','Addresses','Wishlist','Preferences','Recently viewed'];
export default function Account({tracking=false}:{tracking?:boolean}){return tracking?<Tracking/>:<Dashboard/>}
function Tracking(){
  useMetadata('Order tracking');
  const orders=useStore(s=>s.data.orders);
  const {reference}=useParams();
  const navigate=useNavigate();
  const order=orders.find(o=>o.reference===reference);
  return <div className="container page"><h1>Track a demo order</h1><p className="muted">Use a reference from your demo order confirmation or try NX-DEMO.</p>
    <form key={reference} className="panel track-form" onSubmit={e=>{e.preventDefault();const value=String(new FormData(e.currentTarget).get('ref')).trim().toUpperCase();if(value)navigate('/tracking/'+encodeURIComponent(value))}}><Field label="Order reference"><input name="ref" required defaultValue={reference} placeholder="NX-DEMO"/></Field><button className="btn"><PackageSearch size={18}/> Track order</button></form>
    {order?<section className="panel tracking-result"><h2>Order {order.reference}</h2><p>{order.sales?.lifecycle==='Cancelled'?'Cancelled':order.status} · {money(order.totals.total)}</p>{order.sales?.lifecycle==='Cancelled'?<p className="muted">This demonstration order was cancelled.</p>:<ol className="tracking-steps">{statuses.map((status,i)=><li key={status} aria-current={status===order.status?'step':undefined} className={i<=statuses.indexOf(order.status)?'complete':''}><CheckCircle2 size={20}/>{status}</li>)}</ol>}</section>:reference&&<p className="notice" role="status">No demo order matches that reference in this browser.</p>}
  </div>
}
function Dashboard(){
  useMetadata('Demo account');
  const data=useStore(s=>s.data);
  const {change,notify}=useStore();
  const [params,setParams]=useSearchParams();
  const tab=tabs.find(t=>t.toLowerCase()===params.get('tab'))??tabs[0];
  const customer=data.customers.find(c=>c.id===demoCustomerId)!;
  const orders=data.orders.filter(o=>o.customerId===customer.id);
  const [address,setAddress]=useState<Address|null>(null);
  const [error,setError]=useState('');
  function saveAddress(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const values=Object.fromEntries(new FormData(e.currentTarget));
    const result=addressSchema.safeParse(values);
    if(!result.success){setError(result.error.issues[0].message);return}
    customerRepo.saveAddress({id:address?.id||crypto.randomUUID(),label:String(values.label).trim()||'Sample address',...result.data});setAddress(null);setError('');notify('Sample address saved');
  }
  return <div className="container page"><h1>My account</h1><p className="notice">Demo profile. Use fictional information in all fields. This dashboard is public in this browser.</p>
    <div className="account-layout"><nav className="panel side-nav" aria-label="Account">{tabs.map(t=><button aria-current={tab===t?'page':undefined} key={t} onClick={()=>{setParams({tab:t.toLowerCase()});setError('');setAddress(null)}}>{t}</button>)}</nav><section className="account-content"><h2>{tab}</h2>
      {tab==='Overview'&&<form key={customer.id} className="panel form-panel" onSubmit={e=>{e.preventDefault();const result=personSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));if(!result.success){setError(result.error.issues[0].message);return}customerRepo.save({...customer,...result.data});setError('');notify('Demo profile saved')}}>
        <Field label="Sample name"><input name="name" defaultValue={customer.name} required maxLength={80}/></Field><Field label="Sample email"><input type="email" name="email" defaultValue={customer.email} required maxLength={120}/></Field>{error&&<p role="alert" className="error">{error}</p>}<button className="btn">Save demo profile</button>
      </form>}
      {tab==='Orders'&&<div className="panel table-wrap"><table><caption className="sr-only">Demo order history</caption><thead><tr><th>Order</th><th>Channel</th><th>Placed</th><th>Total</th><th>Status</th><th>Tracking</th></tr></thead><tbody>{orders.map(o=><tr key={o.id}><td>{o.reference}</td><td>{o.sales?.channel??'Online store'}</td><td>{new Date(o.createdAt).toLocaleDateString('en-PH')}</td><td>{money(o.totals.total)}</td><td>{o.sales?.lifecycle??o.status}</td><td>{o.sales?.channel==='Physical POS'||o.sales?.channel==='Manual order'?'In-store purchase':<Link className="text-link" to={'/tracking/'+o.reference}>Track {o.reference}</Link>}</td></tr>)}</tbody></table></div>}
      {tab==='Addresses'&&<><div className="address-grid">{data.addresses.map(a=><article className="panel form-panel" key={a.id}><h3>{a.label}</h3><p>{a.street}, {a.city}, {a.region} {a.postal}</p><div className="detail-actions"><button className="btn secondary" onClick={()=>setAddress(a)}>Edit</button><button className="btn secondary" onClick={()=>{customerRepo.deleteAddress(a.id);if(address?.id===a.id)setAddress(null);notify('Sample address removed')}}>Remove</button></div></article>)}</div>
        {!address&&<button className="btn" onClick={()=>setAddress({...sampleAddress,id:'',label:'',street:'',city:'',region:'',postal:''})}>Add sample address</button>}
        {address&&<form className="panel form-panel" key={address.id} onSubmit={saveAddress}>
          <Field label="Address label"><input name="label" defaultValue={address.label} maxLength={45}/></Field><Field label="Sample street"><input name="street" defaultValue={address.street} required/></Field>
          <div className="field-pair"><Field label="City"><input name="city" defaultValue={address.city} required/></Field><Field label="Region"><input name="region" defaultValue={address.region} required/></Field></div>
          <Field label="Postal code"><input name="postal" defaultValue={address.postal} inputMode="numeric" required/></Field>{error&&<p className="error" role="alert">{error}</p>}<div className="detail-actions"><button className="btn">Save address</button><button type="button" className="btn secondary" onClick={()=>{setAddress(null);setError('')}}>Cancel</button></div>
        </form>}</>}
      {(tab==='Wishlist'||tab==='Recently viewed')&&(()=>{const ids=tab==='Wishlist'?data.wishlist:data.recent;const products=ids.flatMap(id=>data.products.filter(p=>p.id===id));return products.length?<ProductGrid products={products}/>:<Empty title="No products to show" body="Visit the shop to find your next upgrade."/>})()}
      {tab==='Preferences'&&<div className="panel form-panel"><label className="checkline"><input type="checkbox" checked={customer.updates} onChange={e=>customerRepo.save({...customer,updates:e.target.checked})}/> Simulated store updates</label><Field label="Color mode"><select value={data.theme} onChange={e=>change(d=>({...d,theme:e.target.value==='dark'?'dark':'light'}))}><option value="light">Light</option><option value="dark">Dark</option></select></Field></div>}
    </section></div>
  </div>
}
