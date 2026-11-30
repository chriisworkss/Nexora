import {useRef,useState} from 'react';
import {Link,useNavigate,useSearchParams} from 'react-router-dom';
import {useForm} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {CheckCircle2} from 'lucide-react';
import type {z} from 'zod';
import {sampleAddress} from '../data/catalog';
import {addressSchema,personSchema} from '../domain/validation';
import {money,quote,resolveCart} from '../domain/commerce';
import type {Method,Payment} from '../domain/models';
import {orderRepo,paymentRepo,shippingRepo} from '../services/mock';
import {useStore} from '../state/store';
import {Empty,Field,Summary} from '../ui/Commerce';
import {useMetadata} from '../ui/Shell';

const steps=['Customer information','Shipping address','Delivery method','Payment method','Order review','Confirmation'];
export default function Checkout(){
  useMetadata('Demo checkout');
  const {cart,products,orders,promotions,settings,voucher,addresses}=useStore(s=>s.data);
  const [params]=useSearchParams();
  const ref=params.get('order');
  const order=orders.find(o=>o.reference===ref);
  const navigate=useNavigate();
  const [step,setStep]=useState(0);
  const [method,setMethod]=useState<Method>('standard');
  const [payment,setPayment]=useState<Payment>('demo-wallet');
  const [error,setError]=useState('');
  const [submitting,setSubmitting]=useState(false);
  const request=useRef(crypto.randomUUID());
  const person=useForm<z.infer<typeof personSchema>>({resolver:zodResolver(personSchema),defaultValues:{name:'',email:''}});
  const address=useForm<z.infer<typeof addressSchema>>({resolver:zodResolver(addressSchema),defaultValues:{street:'',city:'',region:'',postal:''}});
  const items=resolveCart(cart,products);
  const {totals}=quote(items,promotions,settings,voucher,method);
  const advance=()=>{setError('');setStep(s=>s+1)};
  async function confirm(){
    setSubmitting(true);
    try{navigate('/checkout?order='+await orderRepo.place(method,payment,request.current),{replace:true});window.scrollTo(0,0)}
    catch(e){setError((e as Error).message)}
    finally{setSubmitting(false)}
  }
  return <div className="container page checkout"><p className="crumb"><Link to="/cart">Shopping bag</Link> / Checkout</p><h1>Checkout</h1>
    <p className="notice">Demonstration only. Use fictional information. Your entries are discarded; payments and deliveries are simulated.</p>
    {order?<div className="panel confirmation"><CheckCircle2 size={46}/><h2>Demo order confirmed</h2><p>Your order reference is <strong>{order.reference}</strong>. Total {money(order.totals.total)}.</p><div className="detail-actions"><Link className="btn" to={'/tracking/'+order.reference}>Track demo order</Link><Link className="btn secondary" to="/shop">Continue shopping</Link></div></div>
    :!items.length?<Empty title="Nothing to check out" body="Add a product to your shopping bag to start a demo order."/>
    :<><ol className="checkout-steps" aria-label="Checkout steps">{steps.map((label,i)=><li key={label} className={i<=step?'complete':''} aria-current={i===step?'step':undefined}><span>{i+1}</span>{label}</li>)}</ol>
      <div className="split-layout"><section className="panel checkout-form"><h2>{steps[step]}</h2>
        {step===0&&<form onSubmit={person.handleSubmit(advance)}>
          <button type="button" className="text-link" onClick={()=>person.reset({name:'Alex Demo',email:'alex@example.com'})}>Use sample customer</button>
          <Field label="Full name" error={person.formState.errors.name?.message}><input autoComplete="off" required {...person.register('name')}/></Field>
          <Field label="Email address" error={person.formState.errors.email?.message}><input type="email" autoComplete="off" required {...person.register('email')}/></Field>
          <button className="btn">Continue to address</button>
        </form>}
        {step===1&&<form onSubmit={address.handleSubmit(advance)}>
          <button type="button" className="text-link" onClick={()=>address.reset(addresses[0]??sampleAddress)}>Use sample address</button>
          <Field label="Street address" error={address.formState.errors.street?.message}><input autoComplete="off" required {...address.register('street')}/></Field>
          <div className="field-pair"><Field label="City" error={address.formState.errors.city?.message}><input autoComplete="off" required {...address.register('city')}/></Field><Field label="Region" error={address.formState.errors.region?.message}><input autoComplete="off" required {...address.register('region')}/></Field></div>
          <Field label="Postal code" error={address.formState.errors.postal?.message}><input inputMode="numeric" autoComplete="off" required {...address.register('postal')}/></Field>
          <button className="btn">Continue to delivery</button>
        </form>}
        {step===2&&<fieldset><legend className="sr-only">Delivery options</legend>{shippingRepo.methods.map(option=><label key={option.id} className="choice"><input type="radio" name="delivery" checked={method===option.id} onChange={()=>setMethod(option.id)}/><span><strong>{option.name}</strong><small>{option.estimate}</small></span><b>{money(quote(items,promotions,settings,voucher,option.id).totals.shipping)}</b></label>)}<button className="btn" onClick={advance}>Continue to payment</button></fieldset>}
        {step===3&&<fieldset><legend className="sr-only">Simulated payment options</legend>{paymentRepo.methods.map(option=><label key={option.id} className="choice"><input type="radio" name="payment" checked={payment===option.id} onChange={()=>setPayment(option.id)}/><strong>{option.name}</strong></label>)}<p className="muted">No payment details are required.</p><button className="btn" onClick={advance}>Review order</button></fieldset>}
        {step===4&&<div><dl className="specs"><div><dt>Customer</dt><dd>{person.getValues('name')}</dd></div><div><dt>Delivery address</dt><dd>{address.getValues('street')}, {address.getValues('city')} {address.getValues('postal')}</dd></div><div><dt>Delivery</dt><dd>{shippingRepo.methods.find(item=>item.id===method)?.name}</dd></div><div><dt>Payment</dt><dd>{paymentRepo.methods.find(item=>item.id===payment)?.name}</dd></div></dl>
        <ul className="review-items">{items.map(item=><li key={item.variantId}>{item.name} · {item.variant} × {item.quantity}</li>)}</ul>
        {error&&<p className="error" role="alert">{error} <Link to="/cart">Return to bag</Link></p>}
        <button className="btn" disabled={submitting} onClick={confirm}>Place demo order</button></div>}
        {step>0&&<button className="text-link back-step" onClick={()=>setStep(s=>s-1)}>Back to {steps[step-1].toLowerCase()}</button>}
      </section><Summary totals={totals}/></div></>}
  </div>
}
