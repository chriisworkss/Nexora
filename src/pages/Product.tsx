import {useEffect,useState} from 'react';
import {Link,useNavigate,useParams} from 'react-router-dom';
import {GitCompareArrows,Heart,Maximize2,ShieldCheck,Star,Truck} from 'lucide-react';
import type {Product as ProductModel} from '../domain/models';
import {useStore} from '../state/store';
import {Dialog,Empty,Field,Price,ProductSection} from '../ui/Commerce';
import {useMetadata} from '../ui/Shell';

function Missing(){useMetadata('Product unavailable');return <div className="container page"><Empty title="Product unavailable" body="This item could not be found in the catalog."/></div>}

export default function Product(){
  const {slug}=useParams();
  const p=useStore(s=>s.data.products.find(item=>item.slug===slug));
  return p?<Details key={p.id} product={p}/>:<Missing/>;
}
function Details({product:p}:{product:ProductModel}){
  useMetadata(p.name,p.description,p.images[0]);
  const {categories,products,recent,wishlist,compare,cart}=useStore(s=>s.data);
  const {add,toggle,view}=useStore();
  const navigate=useNavigate();
  const [variantId,setVariant]=useState(p.variants.find(v=>v.inventory>0)?.id??p.variants[0].id);
  const [quantity,setQuantity]=useState(1);
  const [angle,setAngle]=useState(0);
  const [zoom,setZoom]=useState(false);
  useEffect(()=>view(p.id),[p.id,view]);
  const v=p.variants.find(item=>item.id===variantId)??p.variants[0];
  const remaining=Math.max(0,v.inventory-(cart.find(line=>line.variantId===v.id)?.quantity??0));
  const category=categories.find(c=>c.id===p.categoryId);
  const related=products.filter(item=>item.categoryId===p.categoryId&&item.id!==p.id).slice(0,4);
  const viewed=recent.flatMap(id=>products.filter(item=>item.id===id&&item.id!==p.id)).slice(0,4);
  const photo=p.images[angle]??p.images[0];
  async function purchase(now=false){if(await add({productId:p.id,variantId:v.id,quantity})&&now)navigate('/checkout')}
  return <div className="container page">
    <p className="crumb"><Link to="/">Home</Link> / <Link to="/shop">Shop</Link> {category&&<>/ <Link to={'/shop?category='+category.slug}>{category.name}</Link></>}</p>
    <div className="detail-grid">
      <div><button className="gallery-main" onClick={()=>setZoom(true)} aria-label="Zoom product image"><img src={photo} alt={p.name+' product illustration'} width="560" height="560"/><Maximize2 size={23}/></button>
      {p.images.length>1&&<div className="thumbnails">{p.images.map((src,i)=><button key={src} onClick={()=>setAngle(i)} aria-label={'Show image '+(i+1)} aria-pressed={angle===i}><img src={src} alt="" width="70" height="70"/></button>)}</div>}</div>
      <div className="detail-content"><p className="eyebrow">{p.brand} · {p.sku}</p><h1>{p.name}</h1><a className="rating-link" href="#reviews"><Star size={17} fill="currentColor"/> {p.rating.toFixed(1)} · {p.reviews.length} sample {p.reviews.length===1?'review':'reviews'}</a>
        <Price product={p} delta={v.priceDelta}/><p>{p.description}</p>
        <fieldset><legend>Color · {v.name}</legend><div className="swatches">{p.variants.map(option=><button key={option.id} type="button" className="swatch" aria-pressed={option.id===v.id} onClick={()=>{setVariant(option.id);setQuantity(1)}}><i style={{background:option.color}}/>{option.name}</button>)}</div></fieldset>
        <p className={v.inventory?'stock':'muted'}>{v.inventory?v.inventory+' in stock':'Out of stock'}</p>
        <div className="purchase-row"><Field label="Quantity"><input type="number" min="1" max={Math.max(remaining,1)} value={quantity} onChange={e=>setQuantity(Number(e.target.value))}/></Field><button className="btn" disabled={quantity<1||quantity>remaining||!Number.isInteger(quantity)} onClick={()=>purchase()}>Add to bag</button><button className="btn secondary" disabled={quantity<1||quantity>remaining||!Number.isInteger(quantity)} onClick={()=>purchase(true)}>Buy now</button></div>
        <div className="detail-actions"><button className="btn secondary" aria-pressed={wishlist.includes(p.id)} onClick={()=>toggle('wishlist',p.id)}><Heart size={17}/> {wishlist.includes(p.id)?'Saved to wishlist':'Save to wishlist'}</button><button className="btn secondary" aria-pressed={compare.includes(p.id)} onClick={()=>toggle('compare',p.id)}><GitCompareArrows size={17}/> {compare.includes(p.id)?'Selected to compare':'Compare'}</button></div>
        <div className="delivery-notes"><p><Truck size={18}/> <Link to="/shipping">Standard and express delivery options</Link></p><p><ShieldCheck size={18}/> <Link to="/warranty">{p.warranty}</Link></p></div>
      </div>
    </div>
    <section className="section"><h2>Technical specifications</h2><dl className="specs">{Object.entries(p.specs).map(([k,val])=><div key={k}><dt>{k}</dt><dd>{val}</dd></div>)}</dl></section>
    <section className="section" id="reviews"><h2>Sample customer reviews</h2>{p.reviews.length?p.reviews.map(review=><article className="panel review" key={review.id}><strong>{review.author} · Fictional shopper</strong><p>{review.rating}/5 stars</p><p>{review.body}</p></article>):<p className="muted">No sample reviews yet.</p>}</section>
    <ProductSection title="Related products" products={related}/><ProductSection title="Recently viewed" products={viewed}/>
    {zoom&&<Dialog label={'Image of '+p.name} onClose={()=>setZoom(false)}><img className="zoomed" src={photo} alt={p.name+' enlarged illustration'}/></Dialog>}
  </div>
}
