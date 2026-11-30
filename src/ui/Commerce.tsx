import {cloneElement,isValidElement,useEffect,useId,useRef,type ReactNode} from 'react';
import {Link} from 'react-router-dom';
import {Heart,ShoppingBag,Star,X,GitCompareArrows} from 'lucide-react';
import type {Product,Totals} from '../domain/models';
import {money,priceOf,stockOf} from '../domain/commerce';
import {useStore} from '../state/store';

export function Price({product,delta=0}:{product:Product;delta?:number}){
  return <div className="price"><strong>{money(priceOf(product)+delta)}</strong>{product.salePrice!==undefined&&<del>{money(product.price+delta)}</del>}</div>
}
export function ProductCard({product:p}:{product:Product}){
  const wishlist=useStore(s=>s.data.wishlist);
  const compare=useStore(s=>s.data.compare);
  const toggle=useStore(s=>s.toggle);
  const add=useStore(s=>s.add);
  const variant=p.variants.find(v=>v.inventory>0);
  return <article className="product-card">
    <div className="product-media">
      <Link to={'/product/'+p.slug} tabIndex={-1} aria-hidden="true"><img src={p.images[0]} alt={p.name} width="384" height="384" loading="lazy" /></Link>
      {p.salePrice!==undefined&&<span className="product-badge">−{Math.round(100*(p.price-p.salePrice)/p.price)}%</span>}
      <button className={'icon-btn favorite '+(wishlist.includes(p.id)?'selected':'')} aria-label={'Wishlist '+p.name} aria-pressed={wishlist.includes(p.id)} onClick={()=>toggle('wishlist',p.id)}><Heart size={18}/></button>
    </div>
    <div className="product-body">
      <div className="product-meta"><span>{p.brand}</span><span><Star size={13} fill="currentColor"/> {p.rating.toFixed(1)}</span></div>
      <h3><Link to={'/product/'+p.slug}>{p.name}</Link></h3><Price product={p}/>
      <div className="product-actions"><button className="btn secondary" aria-label={(variant?'Add to bag: ':'Sold out: ')+p.name} disabled={!variant} onClick={()=>variant&&add({productId:p.id,variantId:variant.id,quantity:1})}><ShoppingBag size={15}/> {stockOf(p)?'Add to bag':'Sold out'}</button><button className="icon-btn border-icon" aria-label={'Compare '+p.name} aria-pressed={compare.includes(p.id)} onClick={()=>toggle('compare',p.id)}><GitCompareArrows size={17}/></button></div>
    </div>
  </article>
}
export function ProductGrid({products,list=false}:{products:Product[];list?:boolean}){return <div className={'product-grid '+(list?'product-list':'')}>{products.map(p=><ProductCard key={p.id} product={p}/>)}</div>}
export function ProductSection({title,products,link}:{title:string;products:Product[];link?:string}){
  return !!products.length&&<section className="section"><div className="section-heading"><h2>{title}</h2>{link&&<Link className="text-link" to={link}>View all</Link>}</div><ProductGrid products={products}/></section>
}
export function Empty({title,body,action='Explore the shop',to='/shop'}:{title:string;body:string;action?:string;to?:string}){
  return <div className="empty"><ShoppingBag aria-hidden="true" size={32}/><h2>{title}</h2><p>{body}</p><Link className="btn" to={to}>{action}</Link></div>
}
export function Summary({totals,children}:{totals:Totals;children?:ReactNode}){
  return <aside className="panel summary"><h2>Order summary</h2><dl>
    <div><dt>Subtotal</dt><dd>{money(totals.subtotal)}</dd></div><div><dt>Discount</dt><dd>−{money(totals.discount)}</dd></div><div><dt>Delivery</dt><dd>{totals.shipping?money(totals.shipping):'Free'}</dd></div><div className="summary-total"><dt>Total</dt><dd>{money(totals.total)}</dd></div>
  </dl>{children}</aside>
}
export function Dialog({label,onClose,children}:{label:string;onClose:()=>void;children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const dialog=ref.current;dialog?.showModal();return()=>{dialog?.close()}},[]);
  return <dialog ref={ref} aria-label={label} onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===e.currentTarget)onClose()}}><div className="dialog-inner"><button className="icon-btn dialog-close" aria-label="Close dialog" onClick={onClose}><X/></button>{children}</div></dialog>
}
export function Field({label,error,children}:{label:string;error?:string;children:ReactNode}){
  const id=useId();
  const control=isValidElement<{id?:string;'aria-invalid'?:boolean;'aria-describedby'?:string}>(children)
    ?cloneElement(children,{id,'aria-invalid':error?true:undefined,'aria-describedby':error?id+'-error':undefined}):children;
  return <div className="field"><label htmlFor={id}>{label}</label>{control}{error&&<small id={id+'-error'} role="alert">{error}</small>}</div>
}
