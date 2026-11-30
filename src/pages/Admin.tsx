import {lazy,Suspense,useState,type FormEvent,type ReactNode} from 'react';
import {Link,useLocation,useSearchParams} from 'react-router-dom';
import {BarChart3,Boxes,ClipboardCheck,Download,FileBarChart,GitCompareArrows,History,LayoutDashboard,Menu,Package,Percent,Settings,ShoppingBag,Store,Tags,Truck,Users,Wallet} from 'lucide-react';
import {money,stockOf} from '../domain/commerce';
import {statuses,type Category,type Customer,type Product,type Promotion,type Status} from '../domain/models';
import {personSchema,productSchema} from '../domain/validation';
import {categoryRepo,customerRepo,orderRepo,productRepo,promoRepo,saveStoreSettings} from '../services/mock';
import {commit,useStore} from '../state/store';
import {Dialog,Field} from '../ui/Commerce';
import {useMetadata} from '../ui/Shell';
import {nextOrderStates,transitionOrder} from '../retail/sales';
import {actorContext} from '../retail/seed';
import {canAccess,useRetailSession} from '../retail/session';
import {RetailHeader} from '../retail/ui';

const RetailAreas=lazy(()=>import('../retail/AdminAreas'));

const areas=[
  {id:'overview',name:'Overview',icon:LayoutDashboard},{id:'products',name:'Products',icon:Package},
  {id:'categories',name:'Categories',icon:Tags},{id:'inventory',name:'Inventory',icon:Boxes},
  {id:'orders',name:'Orders',icon:ShoppingBag},{id:'customers',name:'Customers',icon:Users},
  {id:'discounts',name:'Discounts',icon:Percent},{id:'settings',name:'Store settings',icon:Settings},
  {id:'movements',name:'Stock movements',icon:History},{id:'adjustments',name:'Adjustments and counts',icon:ClipboardCheck},
  {id:'transfers',name:'Stock transfers',icon:GitCompareArrows},{id:'purchases',name:'Purchases',icon:Truck},
  {id:'suppliers',name:'Suppliers',icon:Truck},{id:'sales',name:'Sales analytics',icon:BarChart3},
  {id:'reports',name:'Reports',icon:FileBarChart},{id:'employees',name:'Employees',icon:Users},
  {id:'branches',name:'Branches',icon:Store},{id:'registers',name:'Registers',icon:Wallet},{id:'audit-logs',name:'Audit logs',icon:History},
];
const pathFor=(id:string)=>id==='overview'?'/admin':['adjustments','transfers','movements'].includes(id)?'/admin/inventory/'+id:id==='discounts'?'/admin/promotions':'/admin/'+id;
const slugify=(value:string)=>value.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const getForm=(event:FormEvent<HTMLFormElement>)=>{event.preventDefault();return Object.fromEntries(new FormData(event.currentTarget))};
const php=(value:FormDataEntryValue|undefined)=>Math.round(Number(value)*100);
const safeMinor=(value:number)=>Number.isSafeInteger(value)&&value>=0&&value<=99999900;

function Table({headers,children,label}:{headers:string[];children:ReactNode;label:string}){return <div className="panel table-wrap"><table><caption className="sr-only">{label}</caption><thead><tr>{headers.map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>}

export default function Admin(){
  useMetadata('Retail Suite administration');
  const data=useStore(s=>s.data);
  const reset=useStore(s=>s.reset);
  const [params]=useSearchParams();
  const location=useLocation();
  const {branchId,actorId,role,collapsed,select}=useRetailSession();
  const pathname=location.pathname.replace(/\/+$/,'');
  const area=areas.find(a=>pathFor(a.id)===pathname&&a.id!=='overview')??areas.find(a=>a.id===params.get('view'))??areas[0];
  const [editing,setEditing]=useState<string|null>(null);
  const [error,setError]=useState('');
  const [status,setStatus]=useState('');
  const [search,setSearch]=useState('');
  const [confirmReset,setConfirmReset]=useState(false);
  const filtered=data.products.filter(p=>(p.name+' '+p.sku).toLowerCase().includes(search.toLowerCase()));
  const revenue=data.orders.reduce((sum,o)=>sum+o.totals.total,0);
  const history=new Map<string,number>();
  for(const order of data.orders){const date=order.createdAt.slice(0,10);history.set(date,(history.get(date)??0)+order.totals.total)}
  const bars=[...history].sort(([a],[b])=>a.localeCompare(b)).slice(-7);
  const top=Math.max(1,...bars.map(([,value])=>value));
  const edit=(id:string)=>{setError('');setEditing(id)};
  const done=(message:string)=>{setError('');setEditing(null);setStatus(message)};
  function exportData(){
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='nexora-demo.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setStatus('Demonstration data exported');
  }
  async function saveProduct(event:FormEvent<HTMLFormElement>,product?:Product){
    const form=getForm(event);
    const result=productSchema.safeParse({...form,featured:form.featured==='on'});
    if(!result.success){setError(result.error.issues[0].message);return}
    const entry=result.data;const category=data.categories.find(c=>c.id===entry.categoryId)!;
    const id=product?.id??crypto.randomUUID();
    const slug=product?.slug??(slugify(entry.name)||'product')+'-'+id.slice(0,8);
    const {stock,sale,...details}=entry;
    try{await productRepo.save({
      ...details,id,slug,sku:product?.sku??'NX-'+id.slice(0,8).toUpperCase(),price:php(form.price),salePrice:sale?php(form.sale):undefined,
      images:product?.images??[category.image],specs:{...product?.specs,Brand:entry.brand},
      variants:product?.variants.length?product.variants.map((v,i)=>i===0?{...v,inventory:stock}:v):[{id:crypto.randomUUID(),name:'Graphite',color:'#252a36',inventory:stock,priceDelta:0}],
      rating:product?.rating??0,reviews:product?.reviews??[],tags:[category.name,entry.brand,...(product?.tags.slice(2)??[])],createdAt:product?.createdAt??new Date().toISOString(),popularity:product?.popularity??0,
    });done('Product saved')}catch(e){setError((e as Error).message)}
  }
  async function saveCategory(event:FormEvent<HTMLFormElement>,category?:Category){
    const form=getForm(event);const name=String(form.name).trim();const slug=category?.slug??slugify(name);
    if(!slug||name.length<2||data.categories.some(c=>(c.slug===slug||c.name.toLowerCase()===name.toLowerCase())&&c.id!==category?.id)){setError('Enter a unique category name.');return}
    try{await categoryRepo.save({id:category?.id??crypto.randomUUID(),name,slug,image:String(form.image)});done('Category saved')}catch(e){setError((e as Error).message)}
  }
  function saveCustomer(event:FormEvent<HTMLFormElement>,customer?:Customer){
    const form=getForm(event);const result=personSchema.safeParse(form);
    if(!result.success||data.customers.some(c=>c.email.toLowerCase()===String(form.email).toLowerCase()&&c.id!==customer?.id)){setError('Enter a unique, valid sample email and name.');return}
    customerRepo.save({id:customer?.id??crypto.randomUUID(),...result.data,updates:form.updates==='on'});done('Sample customer saved');
  }
  function saveDiscount(event:FormEvent<HTMLFormElement>,promotion?:Promotion){
    const form=getForm(event);const code=String(form.code).trim().toUpperCase();const percent=Number(form.percent);const minimum=php(form.minimum);
    if(!/^[A-Z0-9-]{3,20}$/.test(code)||!Number.isInteger(percent)||percent<1||percent>100||!safeMinor(minimum)||data.promotions.some(p=>p.id!==promotion?.id&&p.code===code)){setError('Use a unique code of 3–20 characters and a percentage between 1 and 100.');return}
    promoRepo.save({id:promotion?.id??crypto.randomUUID(),code,percent,minSubtotal:minimum,enabled:form.enabled==='on'});done('Discount saved');
  }
  const product=data.products.find(p=>p.id===editing),category=data.categories.find(c=>c.id===editing),customer=data.customers.find(c=>c.id===editing),promotion=data.promotions.find(p=>p.id===editing);
  return <div className="admin">
    <RetailHeader/>
    <main className="container page"><p className="notice"><strong>Public, unsecured demo administration.</strong> Changes affect this browser only. Use sample data.</p><div className={'admin-layout '+(collapsed?'admin-collapsed':'')}>
      <nav className="panel side-nav admin-nav" aria-label="Administration"><button aria-label={collapsed?'Expand navigation':'Collapse navigation'} onClick={()=>select({collapsed:!collapsed})}><Menu size={18}/><span>{collapsed?'Expand':'Collapse'}</span></button>{areas.filter(a=>canAccess(role,a.id==='discounts'?'promotions':a.id)).map(a=><Link title={a.name} aria-label={a.name} key={a.id} to={pathFor(a.id)} aria-current={a.id===area.id?'page':undefined} onClick={()=>{setStatus('');setSearch('');setEditing(null);setError('')}}><a.icon size={18}/><span>{a.name}</span></Link>)}<Link to="/" aria-label="Open storefront"><Store size={18}/><span>Open storefront</span></Link></nav>
      <section className="admin-content"><p className="crumb"><Link to="/admin">Retail Suite</Link> / {area.name}</p><div className="spread admin-heading"><h1>{area.name}</h1>{canAccess(role,'settings')&&<button className="btn secondary" onClick={exportData}><Download size={17}/> Export JSON</button>}</div>{status&&<p role="status" className="admin-status">{status}</p>}
      {!canAccess(role,area.id==='discounts'?'promotions':area.id)?<p className="notice" role="alert">Switch to a demonstration role with access to this workspace.</p>:<>
      {area.id==='overview'&&<><div className="metric-grid">{[['Demo revenue',money(revenue)],['Orders',data.orders.length],['Products',data.products.length],['Low-stock products',data.products.filter(p=>stockOf(p)<10).length]].map(([label,value])=><article className="panel" key={label}><p>{label}</p><strong>{value}</strong></article>)}</div><section className="panel form-panel admin-chart"><h2><BarChart3 size={21}/> Sample revenue by day</h2>{bars.map(([date,value])=><div key={date}><span>{date}</span><progress aria-label={'Revenue on '+date} max={top} value={value}/><strong>{money(value)}</strong></div>)}</section></>}
      {(area.id==='products'||area.id==='inventory')&&<div className="admin-toolbar"><input type="search" aria-label="Find a product" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find product or SKU"/>{area.id==='products'&&<button className="btn" onClick={()=>edit('new')}>Add product</button>}</div>}
      {area.id==='products'&&<Table headers={['Product','SKU','Price','Available','Action']} label="Catalog products">{filtered.map(p=><tr key={p.id}><td><Link to={'/product/'+p.slug}>{p.name}</Link></td><td>{p.sku}</td><td>{money(p.salePrice??p.price)}</td><td>{stockOf(p)}</td><td><button className="text-link" onClick={()=>edit(p.id)}>Edit {p.name}</button></td></tr>)}</Table>}
      {area.id==='inventory'&&<Suspense fallback={<p role="status">Loading inventory</p>}><RetailAreas area="inventory" search={search}/></Suspense>}
      {area.id==='categories'&&<><button className="btn admin-action" onClick={()=>edit('new')}>Add category</button><Table headers={['Category','Slug','Products','Action']} label="Catalog categories">{data.categories.map(c=><tr key={c.id}><td>{c.name}</td><td>{c.slug}</td><td>{data.products.filter(p=>p.categoryId===c.id).length}</td><td><button className="text-link" onClick={()=>edit(c.id)}>Edit {c.name}</button></td></tr>)}</Table></>}
      {area.id==='orders'&&<Table headers={['Order','Channel / branch','Line items','Total','Payment / fulfillment','Lifecycle']} label="Demonstration orders">{data.orders.map(o=><tr key={o.id}><td><Link to={o.sales?.channel==='Online store'?'/tracking/'+o.reference:'/pos/receipts?id='+o.id}>{o.reference}</Link></td><td>{o.sales?.channel}<br/>{data.retail.branches.find(b=>b.id===o.sales?.branchId)?.name}</td><td>{o.items.map(line=><div key={line.variantId}>{line.name} × {line.quantity}</div>)}</td><td>{money(o.totals.total)}</td><td>{o.sales?.paymentStatus}<br/>{o.sales?.fulfillment}</td><td><strong>{o.sales?.lifecycle}</strong>{nextOrderStates(o).length>0&&<select aria-label={'Lifecycle for '+o.reference} value={o.sales?.lifecycle} onChange={async e=>{const next=e.target.value as NonNullable<typeof o.sales>['lifecycle'];try{await commit(d=>transitionOrder(d,actorContext(actorId),o.id,next));setStatus('Order lifecycle updated')}catch(error){setStatus((error as Error).message)}}}><option>{o.sales?.lifecycle}</option>{nextOrderStates(o).map(s=><option key={s}>{s}</option>)}</select>}
        {o.reference==='NX-DEMO'&&<select aria-label={'Status for '+o.reference} value={o.status} onChange={async e=>{try{await orderRepo.updateStatus(o.id,e.target.value as Status);setStatus('Tracking status updated')}catch(error){setStatus((error as Error).message)}}}>{statuses.filter(s=>s===o.status||(s==='Delivered'&&nextOrderStates(o).includes(s))).map(s=><option key={s}>{s}</option>)}</select>}</td></tr>)}</Table>}
      {area.id==='customers'&&<><button className="btn admin-action" onClick={()=>edit('new')}>Add sample customer</button><Table headers={['Name','Sample email','Orders','Action']} label="Fictional customers">{data.customers.map(c=><tr key={c.id}><td>{c.name}</td><td>{c.email}</td><td>{data.orders.filter(o=>o.customerId===c.id).length}</td><td><button className="text-link" onClick={()=>edit(c.id)}>Edit {c.name}</button></td></tr>)}</Table></>}
      {area.id==='discounts'&&<><button className="btn admin-action" onClick={()=>edit('new')}>Add discount</button><Table headers={['Code','Off','Minimum','Status','Action']} label="Demo discount codes">{data.promotions.map(p=><tr key={p.id}><td>{p.code}</td><td>{p.percent}%</td><td>{money(p.minSubtotal)}</td><td>{p.enabled?'Enabled':'Disabled'}</td><td><button className="text-link" onClick={()=>edit(p.id)}>Edit {p.code}</button></td></tr>)}</Table></>}
      {area.id==='settings'&&<><form className="panel form-panel" onSubmit={async e=>{const form=getForm(e);const announcement=String(form.announcement).trim();const settings={announcement,freeShipping:php(form.threshold),standardFee:php(form.standard),expressFee:php(form.express)};if(!announcement||![settings.freeShipping,settings.standardFee,settings.expressFee].every(safeMinor)){setStatus('Enter valid store settings.');return}try{await saveStoreSettings(settings);setStatus('Store settings saved')}catch(error){setStatus((error as Error).message)}}}>
        <Field label="Store announcement"><input name="announcement" defaultValue={data.settings.announcement} required maxLength={160}/></Field>
        <div className="field-pair">{[['Free delivery threshold', 'threshold',data.settings.freeShipping],['Standard delivery fee','standard',data.settings.standardFee],['Express delivery fee','express',data.settings.expressFee]].map(([label,name,value])=><Field key={name} label={label+' (PHP)'}><input name={String(name)} required type="number" min="0" max="999999" step=".01" defaultValue={Number(value)/100}/></Field>)}</div><button className="btn">Save settings</button>
      </form><div className="panel form-panel"><h2>Reset demonstration data</h2><p>Restore the original catalog and clear local changes, orders, wishlist and shopping bag.</p><button className="btn danger" onClick={()=>setConfirmReset(true)}>Reset demo data</button></div></>}
      {['customers','settings','overview','movements','adjustments','transfers','purchases','suppliers','sales','reports','employees','branches','registers','audit-logs'].includes(area.id)&&<Suspense fallback={<p role="status">Loading workspace</p>}><RetailAreas key={area.id+branchId} area={area.id}/></Suspense>}
      </>}
      </section>
    </div></main>
    {editing&&<Dialog label={area.name+' editor'} onClose={()=>setEditing(null)}><h2>{editing==='new'?'Add':'Edit'} {area.name.toLowerCase()}</h2>
      {area.id==='products'&&<form className="form-panel editor" onSubmit={e=>saveProduct(e,product)}><div className="field-pair"><Field label="Product name"><input name="name" defaultValue={product?.name} required/></Field><Field label="Brand"><input name="brand" defaultValue={product?.brand} required/></Field></div><Field label="Category"><select name="categoryId" defaultValue={product?.categoryId}>{data.categories.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></Field><Field label="Description"><textarea name="description" defaultValue={product?.description} required/></Field><div className="field-pair"><Field label="Price (PHP)"><input type="number" step=".01" min=".01" name="price" defaultValue={product?product.price/100:undefined} required/></Field><Field label="Sale price (PHP, optional)"><input type="number" step=".01" min="0" name="sale" defaultValue={product?.salePrice?product.salePrice/100:undefined}/></Field></div><Field label="Primary variant stock"><input type="number" min="0" name="stock" required defaultValue={product?.variants[0].inventory??0}/></Field><Field label="Sample warranty"><input name="warranty" defaultValue={product?.warranty??'12-month sample limited warranty'} required/></Field><label className="checkline"><input type="checkbox" name="featured" defaultChecked={product?.featured}/> Featured</label>{error&&<p className="error" role="alert">{error}</p>}<button className="btn">Save product</button></form>}
      {area.id==='categories'&&<form className="form-panel editor" onSubmit={e=>saveCategory(e,category)}><Field label="Category name"><input name="name" maxLength={60} defaultValue={category?.name} required/></Field><Field label="Category image"><select name="image" defaultValue={category?.image}>{[...new Map(data.categories.map(c=>[c.image,c])).values()].map(c=><option key={c.id} value={c.image}>{c.name}</option>)}</select></Field>{error&&<p className="error" role="alert">{error}</p>}<button className="btn">Save category</button></form>}
      {area.id==='customers'&&<form className="form-panel editor" onSubmit={e=>saveCustomer(e,customer)}><Field label="Sample name"><input name="name" defaultValue={customer?.name} required/></Field><Field label="Sample email"><input type="email" name="email" defaultValue={customer?.email} required/></Field><label className="checkline"><input type="checkbox" name="updates" defaultChecked={customer?.updates}/> Sample marketing preferences</label>{error&&<p className="error" role="alert">{error}</p>}<button className="btn">Save customer</button></form>}
      {area.id==='discounts'&&<form className="form-panel editor" onSubmit={e=>saveDiscount(e,promotion)}><Field label="Voucher code"><input name="code" defaultValue={promotion?.code} required/></Field><Field label="Percentage off"><input name="percent" type="number" min="1" max="100" defaultValue={promotion?.percent} required/></Field><Field label="Minimum subtotal (PHP)"><input name="minimum" type="number" min="0" step=".01" defaultValue={(promotion?.minSubtotal??0)/100} required/></Field><label className="checkline"><input type="checkbox" name="enabled" defaultChecked={promotion?.enabled??true}/> Enabled</label>{error&&<p className="error" role="alert">{error}</p>}<button className="btn">Save discount</button></form>}
    </Dialog>}
    {confirmReset&&<Dialog label="Reset demonstration data" onClose={()=>setConfirmReset(false)}><h2>Reset demo data?</h2><p>This clears the changes made in this browser.</p><div className="detail-actions"><button className="btn secondary" onClick={()=>setConfirmReset(false)}>Cancel</button><button className="btn danger" onClick={async()=>{try{await reset();select({branchId:data.retail.onlineBranchId});setConfirmReset(false);setStatus('Demonstration data reset')}catch(error){setConfirmReset(false);setStatus((error as Error).message)}}}>Reset local data</button></div></Dialog>}
  </div>
}
