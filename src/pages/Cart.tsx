import {useState} from 'react';
import {Link} from 'react-router-dom';
import {Trash2} from 'lucide-react';
import {useStore} from '../state/store';
import {money,quote,resolveCart} from '../domain/commerce';
import {cartRepo} from '../services/mock';
import {Empty,Summary} from '../ui/Commerce';
import {useMetadata} from '../ui/Shell';

export default function Cart(){
  useMetadata('Shopping bag');
  const {products,cart,promotions,settings,voucher}=useStore(s=>s.data);
  const {change,notify}=useStore();
  const [code,setCode]=useState(voucher);
  const [error,setError]=useState('');
  const lines=resolveCart(cart,products);
  const {totals,promotion}=quote(lines,promotions,settings,voucher);
  const gap=Math.max(0,settings.freeShipping-totals.subtotal);
  return <div className="container page"><p className="crumb"><Link to="/">Home</Link> / Shopping bag</p><h1>Shopping bag</h1>
    {!lines.length?<Empty title="Your bag is empty" body="Explore the shop to find something for your setup."/>:<div className="split-layout">
      <div>
        <div className="panel shipping-progress"><strong>{gap?money(gap)+' away from free standard delivery':'Your bag qualifies for free standard delivery'}</strong><progress aria-label="Free delivery progress" max={Math.max(1,settings.freeShipping)} value={gap?totals.subtotal:Math.max(1,settings.freeShipping)}/></div>
        <div className="panel cart-lines">{lines.map(line=>{
          const p=products.find(p=>p.id===line.productId)!;
          const stock=p.variants.find(v=>v.id===line.variantId)?.inventory??0;
          const set=(quantity:number)=>{void cartRepo.set({...line,quantity}).catch(e=>notify((e as Error).message))};
          return <article key={line.variantId}><img width="86" height="86" src={p.images[0]} alt=""/><div><Link to={'/product/'+p.slug}><strong>{p.name}</strong></Link><p>{line.variant} · {money(line.unit)} per item</p>{stock<line.quantity&&<p className="error">Only {stock} available. Update your quantity.</p>}</div><div className="cart-qty">
            <button className="icon-btn border-icon" aria-label={'Decrease '+p.name+' quantity'} onClick={()=>set(line.quantity-1)}>−</button><output aria-label={p.name+' quantity'}>{line.quantity}</output><button className="icon-btn border-icon" aria-label={'Increase '+p.name+' quantity'} disabled={line.quantity>=stock} onClick={()=>set(line.quantity+1)}>+</button></div>
            <strong>{money(line.unit*line.quantity)}</strong><button className="icon-btn" aria-label={'Remove '+p.name} onClick={()=>set(0)}><Trash2 size={18}/></button></article>
        })}</div>
        <Link to="/shop" className="text-link">Continue shopping</Link>
      </div>
      <Summary totals={totals}>
        <form className="voucher" onSubmit={async e=>{e.preventDefault();const result=quote(lines,promotions,settings,code);if(!result.promotion){setError('This code is unavailable or its minimum has not been reached.');return}await change(d=>({...d,voucher:result.promotion!.code}));setError('');notify('Voucher applied')}}>
          <label htmlFor="voucher">Discount code</label><div><input id="voucher" value={code} onChange={e=>setCode(e.target.value)} placeholder="UPGRADE10"/><button className="btn secondary">Apply</button></div>
          {error&&<small className="error" role="alert">{error}</small>}
        </form>
        {voucher&&<div className="spread small"><span>{promotion?voucher+' applied':voucher+' no longer applies'}</span><button className="text-link" onClick={()=>{change(d=>({...d,voucher:''}));setCode('');setError('')}}>Remove code</button></div>}
        <Link className="btn full" to="/checkout">Proceed to checkout</Link>
      </Summary>
    </div>}
  </div>
}
